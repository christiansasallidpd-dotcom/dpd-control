/* DPD Argentina · borradores.js · controles en espera, botón atrás, pregunta de sincronización de carga */
(window.DPD_FILES = window.DPD_FILES || {})['borradores'] = '8.3';

// ===== Controles en espera (borradores), botón atrás y pregunta de sincronización =====
const DRAFTS_KEY = 'dpd_drafts_v1';
const DRAFT_TTL_MS = 48 * 3600 * 1000;
const DRAFT_FLOWS = {
    dispatch:    { form: 'dispatchForm',    view: 'dispatch-form',    label: 'Control de despacho',       driver: 'driverName',    tour: 'tourCode' },
    returns:     { form: 'returnsForm',     view: 'returns-form',     label: 'Recepción de devoluciones', driver: 'retDriverName', tour: 'retTourCode' },
    remito:      { form: 'remitoForm',      view: 'remito-form',      label: 'Remito de despacho',        driver: 'remitoDriverName', tour: '' },
    valor:       { form: 'valorForm',       view: 'valor-form',       label: 'Paquetes de valor',         driver: 'valorDriverName', tour: '' },
    collections: { form: 'collectionsForm', view: 'collections-form', label: 'Recepción de colectas',     driver: 'colDriverName', tour: '' }
};
const DRAFT_SKIP_FIELDS = ['controlDateTime', 'retDateTime', 'colDateTime', 'remitoDateTime', 'valorDateTime'];
let drafts = [];
let currentDraftId = null;
let draftTimer = null;
let draftSuppress = false;
let syncAskPdf = '';
let lastDispatchPdf = '';

function loadDrafts() {
    try {
        const arr = JSON.parse(localStorage.getItem(DRAFTS_KEY) || '[]');
        drafts = Array.isArray(arr) ? arr.filter(d => d && d.id && DRAFT_FLOWS[d.flow] && d.fields && (Date.now() - Number(d.updatedAt || 0)) < DRAFT_TTL_MS) : [];
    } catch (_) { drafts = []; }
    persistDrafts();
}

function persistDrafts() {
    try { localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts)); } catch (_) {}
}

function formFlowOfView(v) {
    return v === 'remito-form' ? 'remito' : v === 'valor-form' ? 'valor' : v === 'dispatch-form' ? 'dispatch' : v === 'returns-form' ? 'returns' : v === 'collections-form' ? 'collections' : null;
}

function activeFormFlow() {
    return currentView === 'signature' ? activeFlow : formFlowOfView(currentView);
}

function collectDraftFields(flow) {
    const fields = {};
    const form = document.getElementById(DRAFT_FLOWS[flow].form);
    if (!form) return fields;
    form.querySelectorAll('input,select,textarea').forEach(el => {
        if (!el.id || DRAFT_SKIP_FIELDS.includes(el.id)) return;
        fields[el.id] = (el.type === 'checkbox' || el.type === 'radio') ? el.checked : el.value;
    });
    return fields;
}

// "Hay datos" = algo escrito además del operador que se completa solo
function draftHasData(flow) {
    if (!flow || !DRAFT_FLOWS[flow]) return false;
    const f = collectDraftFields(flow);
    const typed = Object.keys(f).some(id => !CONTROLLER_FIELDS.includes(id) && !ADV_FLAGS.includes(id) && (typeof f[id] === 'string' ? f[id].trim() !== '' : f[id] === true));
    return typed || (flow === 'collections' && collectionItems.length > 0);
}

function saveDraftNow() {
    clearTimeout(draftTimer); draftTimer = null;
    if (draftSuppress || editCtx || !session) return null;
    const flow = activeFormFlow();
    if (!flow) return null;
    if (!draftHasData(flow)) {
        if (currentDraftId) removeDraft(currentDraftId);
        return null;
    }
    let d = drafts.find(x => x.id === currentDraftId);
    if (!d) {
        d = { id: 'd' + Date.now() + Math.random().toString(36).slice(2, 6), createdAt: Date.now(), depo: selectedDepot, operador: session.operador };
        drafts.push(d);
        currentDraftId = d.id;
    }
    d.flow = flow;
    d.updatedAt = Date.now();
    d.fields = collectDraftFields(flow);
    d.items = flow === 'collections' ? collectionItems.map(i => ({ seller: i.seller, scanned: i.scanned, controlled: i.controlled })) : null;
    persistDrafts();
    updateSummaryCounters();
    return d;
}

function scheduleDraftSave() {
    if (draftSuppress || editCtx) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraftNow, 500);
}
document.addEventListener('input', e => {
    if (e.target && e.target.closest && e.target.closest('#dispatchForm,#returnsForm,#collectionsForm,#remitoForm,#valorForm')) scheduleDraftSave();
});
document.addEventListener('change', e => {
    if (e.target && e.target.closest && e.target.closest('#dispatchForm,#returnsForm,#collectionsForm,#remitoForm,#valorForm')) scheduleDraftSave();
});

function removeDraft(id) {
    drafts = drafts.filter(d => d.id !== id);
    if (currentDraftId === id) currentDraftId = null;
    persistDrafts();
    updateSummaryCounters();
}

// El control se firmó: el borrador ya no hace falta
function discardCurrentDraft() {
    clearTimeout(draftTimer); draftTimer = null;
    if (currentDraftId) removeDraft(currentDraftId);
    currentDraftId = null;
}

// Deja el formulario vacío (el borrador ya quedó guardado)
function parkForm() {
    if (editCtx) return;
    draftSuppress = true;
    try {
        resetFormsOnly();
        applyOperatorPrefill();
        updateAllDateTimes();
        clearSignature();
    } finally { draftSuppress = false; }
    currentDraftId = null;
}

function holdCurrentForm() {
    const flow = activeFormFlow();
    if (!flow || editCtx) return;
    if (!draftHasData(flow)) { toast('No hay datos para dejar en espera.'); return; }
    saveDraftNow();
    parkForm();
    navTo('menu');
    toast('Control en espera. Lo retomás desde Registros del día.');
}

function visibleDrafts() {
    if (!session) return [];
    return drafts.filter(d => d.depo === selectedDepot && (d.operador === session.operador || can('ver_todos')))
        .sort((a, b) => b.updatedAt - a.updatedAt);
}

function resumeDraft(id) {
    const d = drafts.find(x => x.id === id);
    if (!d) return;
    if (!requireSession()) return;
    draftSuppress = true;
    try {
        resetFormsOnly();
        Object.keys(d.fields).forEach(k => {
            const el = document.getElementById(k);
            if (!el) return;
            if (el.type === 'checkbox' || el.type === 'radio') el.checked = !!d.fields[k];
            else el.value = d.fields[k];
        });
        if (d.flow === 'collections') {
            collectionItems = (d.items || []).map(i => ({ seller: i.seller, scanned: i.scanned, controlled: i.controlled }));
            renderCollectionsList();
        } else {
            advDesdeCampos(d.flow);
        }
    } finally { draftSuppress = false; }
    currentDraftId = d.id;
    activeFlow = d.flow;
    validateDispatchForm(); validateReturnsForm(); validateCollectionsForm();
    if (typeof validateRemitoForm === 'function') { validateRemitoForm(); validateValorForm(); }
    navTo(DRAFT_FLOWS[d.flow].view);
}

function discardDraft(id) {
    if (!confirm('¿Descartar este control pendiente? Se pierden los datos cargados.')) return;
    removeDraft(id);
    renderDraftsBox();
}

function renderDraftsBox() {
    const box = document.getElementById('records-drafts-box');
    if (!box) return;
    const list = visibleDrafts();
    if (!list.length) { box.innerHTML = ''; return; }
    const today = getTodayKey();
    box.innerHTML = `
        <div class="text-[11px] font-bold uppercase tracking-wider text-amber-400"><i class="fa-solid fa-pause mr-1"></i> Pendientes de firma (${list.length})</div>` +
        list.map(d => {
            const cfg = DRAFT_FLOWS[d.flow];
            const dt = new Date(d.updatedAt);
            const hh = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
            const old = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}` !== today;
            const driver = String(d.fields[cfg.driver] || '').trim() || '—';
            const tour = cfg.tour ? String(d.fields[cfg.tour] || '').trim() : '';
            return `
            <div class="bg-amber-600/10 border border-amber-500/40 rounded-2xl p-3.5 text-xs space-y-1">
                <div class="flex items-center justify-between">
                    <span class="font-bold text-white text-sm">${escapeHtml(cfg.label)}</span>
                    <span class="text-[11px] font-mono ${old ? 'text-red-400' : 'text-amber-300'}">${old ? 'de ayer · ' : ''}${hh}</span>
                </div>
                <div class="text-neutral-300">Chófer: <strong class="text-white">${escapeHtml(driver)}</strong>${tour ? ` · Tour: <strong class="text-white">${escapeHtml(tour)}</strong>` : ''} · ${escapeHtml(d.operador || '')}</div>
                <div class="flex gap-2 pt-2">
                    <button type="button" onclick="resumeDraft('${d.id}')" class="flex-1 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg transition"><i class="fa-solid fa-play mr-1"></i> Retomar</button>
                    <button type="button" onclick="discardDraft('${d.id}')" class="px-3 py-2 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 text-xs font-semibold rounded-lg transition"><i class="fa-solid fa-trash text-red-500"></i></button>
                </div>
            </div>`;
        }).join('');
}

// Pregunta al salir de un control con datos: se guarda como pendiente y el formulario queda limpio
function confirmLeaveForm(targetView) {
    if (currentView === 'reac' && targetView !== 'reac' && typeof reacHayDatos === 'function' && reacHayDatos()) {
        if (!confirm('Hay paquetes cargados que todavía no se guardaron. Si salís, se pierden.\n\n¿Salir?')) return false;
        reacReset();
    }
    if (currentView === 'meli' && targetView !== 'meli' && typeof meliHayDatos === 'function' && meliHayDatos()) {
        if (!confirm('Hay paquetes cargados que todavía no se guardaron. Si salís, se pierden.\n\n¿Salir?')) return false;
        meliReset();
    }
    if (currentView === 'motivos' && targetView !== 'motivos' && typeof motHayDatos === 'function' && motHayDatos()) {
        if (!confirm('Hay paquetes cargados que todavía no se guardaron. Si salís, se pierden.\n\n¿Salir?')) return false;
        motReset();
    }
    if (editCtx) return true;
    const leaving = currentView === 'signature' ? activeFlow : formFlowOfView(currentView);
    if (!leaving) return true;
    if (targetView === 'signature' || formFlowOfView(targetView)) return true;
    if (draftHasData(leaving)) {
        if (!confirm('Hay datos cargados en este control. Se guardan como "pendiente de firma" para retomarlos desde Registros del día.\n\n¿Salir?')) return false;
    }
    saveDraftNow();
    parkForm();
    return true;
}

// ---- Botón atrás del celular: nunca saca de la app ni pierde datos ----
function initBackGuard() {
    try {
        history.replaceState({ dpd: 0 }, '');
        history.pushState({ dpd: 1 }, '');
    } catch (_) { return; }
    window.addEventListener('popstate', () => {
        try { history.pushState({ dpd: 1 }, ''); } catch (_) {}
        backAction();
    });
}

function backAction() {
    if (currentView === 'signature') return backFromSignature();
    if (currentView === 'login-error') return retryLogin();
    if (['home', 'menu', 'sync-ask'].includes(currentView)) return;   // ahí no se retrocede
    if (['dispatch-form', 'dispatch-advanced', 'returns-form', 'returns-advanced', 'remito-form', 'valor-form'].includes(currentView)) return navTo('menu');
    navTo('menu');
}

function toast(msg) {
    let t = document.getElementById('app-toast');
    if (!t) {
        t = document.createElement('div');
        t.id = 'app-toast';
        t.className = 'hidden fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] bg-neutral-800 border border-neutral-600 text-white text-xs font-semibold rounded-xl px-4 py-2.5 shadow-lg text-center';
        document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.add('hidden'), 3500);
}

// ---- ¿El chófer sincronizó la carga? (Control de despacho) ----
function findDispatchByPdf(pdfName) {
    for (const k of Object.keys(recordsByDate)) {
        const b = recordsByDate[k];
        const i = (b.dispatch || []).findIndex(r => r[r.length - 1] === pdfName);
        if (i >= 0) return { bucket: b, idx: i, row: b.dispatch[i] };
    }
    return null;
}

function syncAnswerOf(pdfName) {
    const f = findDispatchByPdf(pdfName);
    return f && f.bucket.sync ? String(f.bucket.sync[pdfName] || '') : '';
}

async function saveSyncAnswer(pdfName, value) {
    const f = findDispatchByPdf(pdfName);
    if (!f) return false;
    f.bucket.sync = f.bucket.sync || {};
    f.bucket.sync[pdfName] = value;
    persistRecords();
    const cfg = MODULE_CONFIG.dispatch;
    await syncEnqueue('row:' + cfg.slug + ':' + pdfName,
        { tipo: 'row', modulo: cfg.slug, headers: cfg.headers, row: f.row.concat([value]).concat(advColumnas('dispatch', f.bucket, pdfName)) });
    return true;
}

function renderSyncAsk() {
    const el = document.getElementById('sync-ask-driver');
    const f = syncAskPdf ? findDispatchByPdf(syncAskPdf) : null;
    if (el) el.textContent = f ? `${f.row[3]} · Tour ${f.row[5]} · ${f.row[1]}` : '';
}

async function answerSync(value) {
    const pdf = syncAskPdf;
    syncAskPdf = '';
    if (pdf) await saveSyncAnswer(pdf, value);
    navTo('menu');
    toast('Control guardado.');
}

async function setRecordSync(idx, value) {
    const row = (ensureDateBucket(getTodayKey()).dispatch || [])[idx];
    if (!row) return;
    await saveSyncAnswer(row[row.length - 1], value);
    renderRecordsView();
}

function syncRowHtml(r, idx) {
    const ans = syncAnswerOf(r[r.length - 1]);
    if (ans) return `<div class="text-neutral-300 pt-0.5">Sincronizó la carga: <strong class="${ans === 'Sí' ? 'text-emerald-400' : 'text-amber-400'}">${escapeHtml(ans)}</strong></div>`;
    return `<div class="bg-amber-600/10 border border-amber-500/40 rounded-xl p-2.5 mt-1 space-y-1.5">
        <div class="text-amber-300 font-semibold">Falta indicar: ¿el chófer sincronizó la carga?</div>
        <div class="flex gap-2">
            <button type="button" onclick="setRecordSync(${idx}, 'Sí')" class="flex-1 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold rounded-lg">Sí</button>
            <button type="button" onclick="setRecordSync(${idx}, 'No')" class="flex-1 py-1.5 bg-neutral-700 hover:bg-neutral-600 text-white text-xs font-bold rounded-lg">No</button>
        </div></div>`;
}
// ===== Fin controles en espera =====
