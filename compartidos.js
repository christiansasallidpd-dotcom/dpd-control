/* DPD Argentina · compartidos.js · registros de otros operarios: ver, editar, historial de ediciones y PDF */
(window.DPD_FILES = window.DPD_FILES || {})['compartidos'] = '8.7';

// ===== Registros compartidos (etapa 5) =====
// Quien tiene "ver_todos" ve, debajo de sus propios registros, los que cargaron otros operarios (o él mismo desde otro
// celular). Quien además tiene "editar" puede corregirlos: se guarda directo en la planilla, sin nueva firma, el PDF
// firmado queda como está y cada cambio queda anotado en el historial de ediciones.

let recordsPanel = 'registros';                           // 'registros' | 'historial'
const remoteState = { dispatch: null, returns: null, collections: null };   // { filas, loading, error, depo, at }
let remoteHistory = { filas: null, loading: false, error: '', key: '' };

const REMOTE_ERRORS = {
    red: 'Sin conexión. Probá de nuevo cuando tengas internet.',
    sesion: 'Tu sesión venció. Volvé a ingresar.',
    permiso: 'Tu usuario no tiene permiso para esto.',
    depo: 'Ese registro es de otro depósito.',
    nofila: 'No se encontró el registro en la planilla.',
    nopdf: 'Este registro no tiene su PDF guardado en Drive.',
    datos: 'Los datos no son válidos. Actualizá la app e intentá de nuevo.',
    ocupado: 'El servidor está ocupado. Probá de nuevo en unos segundos.',
    token: 'La app está desactualizada. Cerrá y volvé a abrirla.'
};
function remoteErrorText(e) { return REMOTE_ERRORS[e] || `No se pudo completar la operación (${e || 'error'}).`; }

async function apiFetch(url, opts) {
    let ctl = null, timer = null;
    try {
        ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        if (ctl) timer = setTimeout(() => ctl.abort(), 25000);
        const r = await fetch(url, Object.assign({}, opts || {}, { signal: ctl ? ctl.signal : undefined }));
        const j = JSON.parse(await r.text());
        if (j && !j.ok && j.error === 'sesion') onSessionRejected();
        return j || { ok: false, error: 'red' };
    } catch (_) {
        return { ok: false, error: 'red' };
    } finally {
        if (timer) clearTimeout(timer);
    }
}
async function apiGet(params) {
    if (!session || sessionExpired) return { ok: false, error: 'sesion' };
    if (!navigator.onLine) return { ok: false, error: 'red' };
    const q = new URLSearchParams(Object.assign({ token: SYNC_TOKEN, sesion: session.sesion }, params));
    return apiFetch(SYNC_URL + '?' + q.toString());
}
async function apiPost(payload) {
    if (!session || sessionExpired) return { ok: false, error: 'sesion' };
    if (!navigator.onLine) return { ok: false, error: 'red' };
    return apiFetch(SYNC_URL, { method: 'POST', body: JSON.stringify(Object.assign({ token: SYNC_TOKEN, sesion: session.sesion }, payload)) });
}

// Al cerrar sesión o entrar otra persona, no queda en memoria lo que vio la anterior
function clearRemoteState() {
    remoteState.dispatch = remoteState.returns = remoteState.collections = null;
    remoteHistory = { filas: null, loading: false, error: '', key: '' };
    recordsPanel = 'registros';
    if (typeof clearGuardiaState === 'function') clearGuardiaState();
    if (typeof motReset === 'function') motReset();
    if (typeof meliReset === 'function') meliReset();
    if (typeof resReset === 'function') resReset();
    if (typeof reacReset === 'function') reacReset();
}

function archivoIdx(flow) { return MODULE_CONFIG[flow].headers.indexOf('ArchivoPDF'); }
// El registro del servidor (dispatch tiene una columna más) con la forma de los registros locales
function localShape(flow, row) { return row.slice(0, MODULE_CONFIG[flow].headers.indexOf('ArchivoPDF') + 1); }
const hhmm = t => (String(t || '').split(' ')[1] || '').slice(0, 5);

// ---------- Panel de Registros: alternador, otros registros e historial ----------
function setRecordsPanel(p) {
    recordsPanel = p === 'historial' ? 'historial' : 'registros';
    renderRecordsView();
    loadRecordsPanel(true);
}
function loadRecordsPanel(force) {
    if (!session || !can('ver_todos')) return;
    if (recordsPanel === 'historial') fetchRemoteHistory(); else fetchRemoteRecords(activeRecordsModule, force);
}

function renderRecordsExtras() {
    const $ = id => document.getElementById(id);
    const ver = !!session && can('ver_todos');
    if (!ver) recordsPanel = 'registros';
    const hp = ver && recordsPanel === 'historial';
    const tg = $('records-panel-toggle');
    if (tg) tg.classList.toggle('hidden', !ver);
    const on = 'py-2 px-2 rounded-xl border text-xs font-bold transition text-center bg-neutral-100 border-neutral-100 text-neutral-900';
    const off = 'py-2 px-2 rounded-xl border text-xs font-bold transition text-center bg-neutral-900 border-neutral-800 text-neutral-300';
    if ($('recp-registros')) $('recp-registros').className = hp ? off : on;
    if ($('recp-historial')) $('recp-historial').className = hp ? on : off;
    ['records-drafts-box', 'records-list-container', 'records-others-box'].forEach(id => { const el = $(id); if (el) el.classList.toggle('hidden', hp); });
    const hb = $('records-history-box');
    if (hb) hb.classList.toggle('hidden', !hp);
    if (!ver) { const o = $('records-others-box'); if (o) o.innerHTML = ''; return; }
    if (hp) renderHistoryBox(); else renderOthersBox();
}

// ---------- Registros de otros operarios ----------
async function fetchRemoteRecords(flow, force) {
    if (!session || !can('ver_todos') || !VALID_DEPOTS.includes(selectedDepot)) return;
    const st = remoteState[flow] || (remoteState[flow] = { filas: null, loading: false, error: '', depo: '', at: '' });
    if (st.loading) return;
    if (!force && st.filas && st.depo === selectedDepot && st.dia === getTodayKey() && Date.now() - (st.t || 0) < 20000) { renderOthersBox(); return; }
    const depo = selectedDepot;
    st.loading = true; st.error = '';
    renderOthersBox();
    const j = await apiGet({ accion: 'registros', modulo: MODULE_CONFIG[flow].slug, depo, fecha: getTodayKey() });
    st.loading = false;
    if (depo !== selectedDepot) { st.filas = null; renderOthersBox(); return; }   // cambió de depósito mientras cargaba
    if (j.ok) { st.filas = j.filas || []; st.depo = depo; st.dia = getTodayKey(); st.t = Date.now(); st.at = hhmm(j.ahora) || ''; st.error = ''; }
    else { st.error = remoteErrorText(j.error); }
    if (currentView === 'records') renderOthersBox();
}

function remoteCardHtml(flow, f) {
    const r = f.row, iA = archivoIdx(flow);
    const edited = String(r[flow === 'returns' ? 7 : 9] || '').includes('[EDITADO]');
    const a = `decodeURIComponent('${encodeURIComponent(String(r[iA])).replace(/'/g, '%27')}')`;
    let stats;
    if (flow === 'dispatch') {
        const sync = String(r[11] || '');
        stats = `<span>Paquetes: <strong class="text-red-400">${escapeHtml(r[8] || '0')}</strong></span>
                 <span>Paradas: <strong class="text-red-400">${escapeHtml(r[7] || '0')}</strong></span>
                 <span>Tour: <strong class="text-white">${escapeHtml(r[5] || '')}</strong></span>
                 <span>Dock: <strong class="text-white">${escapeHtml(String(r[6] || '').replace(/^dock\s*/i, '') || '—')}</strong></span>
                 <span>Sincronizó: <strong class="${sync === 'Sí' ? 'text-emerald-400' : sync === 'No' ? 'text-amber-400' : 'text-neutral-500'}">${escapeHtml(sync || '—')}</strong></span>`;
    } else if (flow === 'returns') {
        stats = `<span>Paquetes: <strong class="text-red-400">${escapeHtml(r[5] || '0')}</strong></span>
                 <span>Retiros: <strong class="text-red-400">${escapeHtml(r[6] || '0')}</strong></span>
                 <span>Tour: <strong class="text-white">#${escapeHtml(r[4] || '')}</strong></span>`;
    } else {
        stats = `<span>Sellers: <strong class="text-white">${escapeHtml(r[4] || '0')}</strong></span>
                 <span>Esc: <strong class="text-neutral-200">${escapeHtml(r[5] || '0')}</strong></span>
                 <span>Ctrl: <strong class="text-red-400">${escapeHtml(r[6] || '0')}</strong></span>
                 <span>Dif: <strong class="text-white">${escapeHtml(r[7] || '0')}</strong></span>`;
    }
    return `<div class="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 text-xs space-y-1" data-remote="${escapeHtml(String(r[iA]))}">
        <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-white text-sm truncate">${escapeHtml(r[3] || '')}${edited ? ' <span class="ml-1 text-[10px] font-bold text-amber-400 border border-amber-500/40 rounded px-1.5 py-0.5">EDITADO</span>' : ''}</span>
            <span class="text-[11px] font-mono text-neutral-400 shrink-0">${escapeHtml(hhmm(r[0]))}</span>
        </div>
        <div class="text-[11px] text-neutral-400">Controló: <span class="text-neutral-200 font-semibold">${escapeHtml(r[2] || '')}</span></div>
        <div class="flex flex-wrap gap-3 text-neutral-300 pt-0.5">${stats}</div>
        <div class="flex gap-2 pt-2">
            <button type="button" onclick="previewRemotePdf('${flow}', ${a})" class="flex-1 py-2 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-white text-xs font-semibold rounded-lg transition flex items-center justify-center space-x-1.5">
                <i class="fa-solid fa-file-pdf text-red-500"></i><span>Ver PDF</span>
            </button>
            ${can('editar') ? `<button type="button" onclick="startEditRemote('${flow}', ${a})" class="flex-1 py-2 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-white text-xs font-semibold rounded-lg transition flex items-center justify-center space-x-1.5">
                <i class="fa-solid fa-pen text-red-500"></i><span>Editar</span>
            </button>` : ''}
        </div>
    </div>`;
}

function renderOthersBox() {
    const box = document.getElementById('records-others-box');
    if (!box) return;
    if (!session || !can('ver_todos')) { box.innerHTML = ''; return; }
    const flow = activeRecordsModule, st = remoteState[flow] || {};
    const iA = archivoIdx(flow);
    const local = new Set((ensureDateBucket(getTodayKey())[flow] || []).map(r => r[r.length - 1]));
    const filas = (st.filas && st.depo === selectedDepot ? st.filas : []).filter(f => !local.has(f.row[iA]));
    const label = escapeHtml(MODULE_CONFIG[flow].label);
    let body;
    if (st.loading && !st.filas) body = '<div class="text-xs text-neutral-400 text-center py-4">Cargando registros de otros operarios...</div>';
    else if (st.error && !filas.length) body = `<div class="text-xs text-amber-300 text-center py-3">${escapeHtml(st.error)}</div>`;
    else if (!filas.length) body = `<div class="text-xs text-neutral-400 text-center py-4">No hay otros registros de hoy en <strong class="text-white">${label}</strong>.</div>`;
    else body = filas.map(f => remoteCardHtml(flow, f)).join('');
    box.innerHTML = `
        <div class="flex items-center justify-between pt-2">
            <div>
                <h3 class="text-sm font-bold text-white">Registros de otros operarios</h3>
                <p class="text-[11px] text-neutral-500">${st.loading ? 'Actualizando...' : st.at ? 'Actualizado a las ' + escapeHtml(st.at) : ''}</p>
            </div>
            <button type="button" onclick="fetchRemoteRecords(activeRecordsModule, true)" class="px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 text-xs font-semibold rounded-lg transition"><i class="fa-solid fa-rotate text-red-500 mr-1"></i>Actualizar</button>
        </div>
        ${st.error && filas.length ? `<div class="text-[11px] text-amber-300">${escapeHtml(st.error)}</div>` : ''}
        ${body}`;
}

function findRemote(flow, archivo) {
    const st = remoteState[flow];
    const iA = archivoIdx(flow);
    return st && st.filas ? st.filas.find(f => f.row[iA] === archivo) : null;
}

// ---------- PDF de un registro ajeno ----------
async function previewRemotePdf(flow, archivo) {
    const f = findRemote(flow, archivo);
    const modal = document.getElementById('pdf-modal');
    const body = document.getElementById('pdf-modal-body');
    const title = document.getElementById('pdf-modal-title');
    title.textContent = f ? `${f.row[3] || ''} · ${hhmm(f.row[0])}` : 'PDF';
    body.innerHTML = '<p class="text-center text-sm text-neutral-300 py-10">Cargando PDF...</p>';
    modal.classList.remove('hidden');
    const j = await apiGet({ accion: 'pdf', modulo: MODULE_CONFIG[flow].slug, archivo });
    if (!j.ok) {
        body.innerHTML = `<p class="text-center text-sm text-amber-300 py-10 px-6">${escapeHtml(remoteErrorText(j.error))}</p>`;
        return;
    }
    let bytes;
    try {
        const bin = atob(j.base64);
        bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } catch (_) {
        body.innerHTML = '<p class="text-center text-sm text-amber-300 py-10 px-6">No se pudo leer el PDF.</p>';
        return;
    }
    const edited = f && String(f.row[flow === 'returns' ? 7 : 9] || '').includes('[EDITADO]');
    await showPdfBytes(bytes, edited ? 'Este es el PDF firmado originalmente. El registro se editó después: los datos corregidos están en la lista y en el historial de ediciones.' : '');
}

// ---------- Edición de un registro ajeno ----------
function applyRemoteEditUI(on) {
    const labels = { dispatch: ['lbl-sign-dispatch', 'Ir a Firmar'], returns: ['lbl-sign-returns', 'Ir a Firmar'], collections: ['lbl-sign-collections', 'Ir a Firmar Planilla'] };
    Object.keys(labels).forEach(k => { const el = document.getElementById(labels[k][0]); if (el) el.textContent = on ? 'Guardar cambios' : labels[k][1]; });
    document.querySelectorAll('[data-hold]').forEach(b => b.classList.toggle('hidden', !!on));
    document.querySelectorAll('[data-paso]').forEach(b => { b.textContent = on ? 'Edición' : 'Paso 1 de 2'; });
    CONTROLLER_FIELDS.forEach(id => {
        const el = document.getElementById(id);
        if (el) { el.readOnly = !!on; el.classList.toggle('opacity-60', !!on); }
    });
}

function startEditRemote(flow, archivo) {
    if (!can('editar')) { alert('Tu usuario no tiene permiso para editar registros de otros.'); return; }
    const f = findRemote(flow, archivo);
    if (!f) return;
    const row = localShape(flow, f.row);
    resetFormsOnly();
    editCtx = { flow, pdfName: archivo, dateTime: row[0], signature: null, remote: true, rev: f.rev, syncAnswer: flow === 'dispatch' ? String(f.row[11] || '') : '', saving: false };
    fillFormFromRow(flow, row, null);
    if (flow !== 'collections') advCargarInfo(flow, advInfoDeFilaServidor(flow, f.row));
    applyRemoteEditUI(true);
    setEditBanners(`Editando el registro de ${row[3] || ''} (controló ${row[2] || ''}). Se guarda directo, sin nueva firma: el PDF firmado queda como está y el cambio queda en el historial.`);
    activeFlow = flow;
    navTo(flow === 'dispatch' ? 'dispatch-form' : flow === 'returns' ? 'returns-form' : 'collections-form');
}

// Arma la fila con la forma que espera el servidor, a partir del formulario
function remoteRowFromForm(flow) {
    const v = id => String((document.getElementById(id) || {}).value || '').trim();
    const obs = id => applyEditedMark(v(id) || DEFAULT_OBS);
    const ctx = editCtx;
    if (flow === 'dispatch') {
        const dock = v('dockNum');
        return [v('controlDateTime'), selectedDepot, v('controllerName'), v('driverName'), v('driverDni') || 'No informado', v('tourCode'),
                dock ? `Dock #${dock.padStart(2, '0')}` : 'No informado', v('stopsCount'), v('packagesCount'), obs('observations'), ctx.pdfName, ctx.syncAnswer || ''].concat(advModoFila('dispatch'));
    }
    if (flow === 'returns') {
        return [v('retDateTime'), selectedDepot, v('retControllerName'), v('retDriverName'), v('retTourCode'), v('retPackagesCount'), v('retPickupsCount'), obs('retObservations'), ctx.pdfName].concat(advModoFila('returns'));
    }
    const totalScanned = collectionItems.reduce((s, i) => s + i.scanned, 0);
    const totalControlled = collectionItems.reduce((s, i) => s + i.controlled, 0);
    const summary = collectionItems.map(i => `${i.seller} [Esc:${i.scanned}/Ctrl:${i.controlled}/Dif:${i.controlled - i.scanned}]`).join(' | ');
    return [v('colDateTime'), selectedDepot, v('colControllerName'), v('colDriverName'), String(collectionItems.length), String(totalScanned), String(totalControlled),
            String(totalControlled - totalScanned), summary, obs('colObservations'), ctx.pdfName];
}

function setRemoteSaveBusy(flow, busy) {
    const ids = { dispatch: ['btnSignDispatch', 'lbl-sign-dispatch'], returns: ['btnSignReturns', 'lbl-sign-returns'], collections: ['btnSignCollections', 'lbl-sign-collections'] }[flow];
    const b = document.getElementById(ids[0]); if (b) b.disabled = !!busy;
    const l = document.getElementById(ids[1]); if (l) l.textContent = busy ? 'Guardando...' : 'Guardar cambios';
}

async function saveRemoteEdit(flow) {
    const ctx = editCtx;
    if (!ctx || !ctx.remote || ctx.saving) return;
    const row = remoteRowFromForm(flow);
    ctx.saving = true;
    setRemoteSaveBusy(flow, true);
    const j = await apiPost({ tipo: 'edit', modulo: MODULE_CONFIG[flow].slug, archivo: ctx.pdfName, rev: ctx.rev, row });
    ctx.saving = false;
    if (editCtx !== ctx) return;                       // salió de la pantalla mientras se guardaba
    setRemoteSaveBusy(flow, false);

    if (j.ok) {
        const f = findRemote(flow, ctx.pdfName);
        if (f && j.row) { f.row = j.row; f.rev = j.rev; }
        toast(j.sinCambios ? 'No había cambios para guardar.' : 'Cambios guardados.');
        resetAllFormsAndReturnMenu('records');
        renderRecordsView();
        fetchRemoteRecords(flow, true);
        return;
    }
    if (j.error === 'conflicto' && j.actual) {
        // Alguien modificó el registro mientras se editaba: se cargan los datos actuales para revisarlos
        const f = findRemote(flow, ctx.pdfName);
        if (f) { f.row = j.actual.row; f.rev = j.actual.rev; }
        ctx.rev = j.actual.rev;
        ctx.syncAnswer = flow === 'dispatch' ? String(j.actual.row[11] || '') : '';
        const sh = localShape(flow, j.actual.row);
        resetFormsOnly();
        fillFormFromRow(flow, sh, null);
        if (flow !== 'collections') advCargarInfo(flow, advInfoDeFilaServidor(flow, j.actual.row));
        setEditBanners('Atención: otra persona modificó este registro mientras lo editabas. Se cargaron los datos actuales: revisalos y guardá de nuevo.');
        document.documentElement.scrollTop = 0; document.body.scrollTop = 0;
        return;
    }
    alert(remoteErrorText(j.error));
}

// ---------- Historial de ediciones ----------
async function fetchRemoteHistory() {
    if (!session || !can('ver_todos') || !VALID_DEPOTS.includes(selectedDepot)) return;
    if (remoteHistory.loading) return;
    const key = activeRecordsModule + '|' + selectedDepot;
    remoteHistory.loading = true; remoteHistory.error = '';
    renderHistoryBox();
    const j = await apiGet({ accion: 'historial', modulo: MODULE_CONFIG[activeRecordsModule].slug, depo: selectedDepot, fecha: getTodayKey() });
    remoteHistory.loading = false;
    if (j.ok) { remoteHistory.filas = j.filas || []; remoteHistory.key = key; remoteHistory.error = ''; }
    else { remoteHistory.error = remoteErrorText(j.error); }
    if (currentView === 'records' && recordsPanel === 'historial') renderHistoryBox();
}

function cut(t, n) { t = String(t == null ? '' : t); return t.length > n ? t.slice(0, n - 1) + '…' : t; }

function renderHistoryBox() {
    const box = document.getElementById('records-history-box');
    if (!box) return;
    const key = activeRecordsModule + '|' + selectedDepot;
    const filas = remoteHistory.key === key ? (remoteHistory.filas || []) : [];
    const label = escapeHtml(MODULE_CONFIG[activeRecordsModule].label);
    let body;
    if (remoteHistory.loading && !filas.length) body = '<div class="text-xs text-neutral-400 text-center py-4">Cargando historial...</div>';
    else if (remoteHistory.error && !filas.length) body = `<div class="text-xs text-amber-300 text-center py-3">${escapeHtml(remoteHistory.error)}</div>`;
    else if (!filas.length) body = `<div class="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center text-xs text-neutral-400">Hoy no se editó ningún registro de <strong class="text-white">${label}</strong>.</div>`;
    else body = filas.map(x => `
        <div class="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 text-xs space-y-1">
            <div class="flex items-center justify-between gap-2">
                <span class="font-bold text-white truncate">${escapeHtml(x.chofer || '')}</span>
                <span class="text-[11px] font-mono text-neutral-400 shrink-0">${escapeHtml(x.hora || '')}</span>
            </div>
            <div class="text-neutral-300"><span class="text-neutral-400">${escapeHtml(x.campo)}:</span> <span class="line-through text-neutral-500" title="${escapeHtml(x.antes)}">${escapeHtml(cut(x.antes, 60) || '(vacío)')}</span> <i class="fa-solid fa-arrow-right text-red-500 mx-1"></i> <strong class="text-white" title="${escapeHtml(x.despues)}">${escapeHtml(cut(x.despues, 60) || '(vacío)')}</strong></div>
            <div class="text-[11px] text-neutral-500">${x.origen === 'propio' ? 'Lo corrigió quien lo cargó' : 'Editado por'}: <span class="text-neutral-300 font-semibold">${escapeHtml(x.por || '')}</span></div>
        </div>`).join('');
    box.innerHTML = `
        <div class="flex items-center justify-between pt-1">
            <div>
                <h3 class="text-sm font-bold text-white">Historial de ediciones de hoy</h3>
                <p class="text-[11px] text-neutral-500">${label}</p>
            </div>
            <button type="button" onclick="fetchRemoteHistory()" class="px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 text-xs font-semibold rounded-lg transition"><i class="fa-solid fa-rotate text-red-500 mr-1"></i>Actualizar</button>
        </div>
        ${body}`;
}
