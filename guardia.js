/* DPD Argentina · guardia.js · módulo Guardia: citados del día, ingresos y egresos de choferes */
(window.DPD_FILES = window.DPD_FILES || {})['guardia'] = '8.2';

const GUA_CACHE_KEY = 'dpd_guardia_cache_v1';
let gua = { depo: '', fecha: '', lista: [], citados: [], agregados: [], visitas: [], listaVieja: false, listaDesde: '', cargado: false, cargando: false, error: '', filtro: 'todos' };
let guaPend = [];            // operaciones de Guardia que todavía están en la cola de envío
let guaTimer = null, guaUndoTimer = null, guaBloqueo = {}, guaTsUlt = 0;
let guaModal = { k: '', vid: '' };

function openGuardiaView() {
    if (!requirePermiso('guardia')) return;
    if (!VALID_DEPOTS.includes(selectedDepot)) { alert('Tu usuario no tiene un depósito asignado. Consultá con el administrador.'); return; }
    navTo('guardia');
}

const guaNorm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const guaEnc = k => encodeURIComponent(k);
const guaHM = t => String(t || '').slice(11, 16);
const guaSoloNum = t => String(t == null ? '' : t).trim();
function guaTs() { guaTsUlt = Math.max(Date.now(), guaTsUlt + 1); return guaTsUlt; }
function guaNuevoId() { return 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

// ---------- carga de datos ----------
function guaCargarCache() {
    try {
        const c = JSON.parse(localStorage.getItem(GUA_CACHE_KEY) || 'null');
        if (c && c.depo === selectedDepot && c.fecha === getTodayKey()) { Object.assign(gua, c, { cargando: false, error: '', cargado: true }); return; }
    } catch (_) {}
    gua = Object.assign(gua, { depo: selectedDepot, fecha: getTodayKey(), lista: [], citados: [], agregados: [], visitas: [], listaVieja: false, listaDesde: '', cargado: false, error: '' });
}
function guaGuardarCache() {
    try {
        localStorage.setItem(GUA_CACHE_KEY, JSON.stringify({ depo: gua.depo, fecha: gua.fecha, lista: gua.lista, citados: gua.citados, agregados: gua.agregados, visitas: gua.visitas, listaVieja: gua.listaVieja, listaDesde: gua.listaDesde }));
    } catch (_) {}
}
function clearGuardiaState() {
    gua = { depo: '', fecha: '', lista: [], citados: [], agregados: [], visitas: [], listaVieja: false, listaDesde: '', cargado: false, cargando: false, error: '', filtro: 'todos' };
    guaPend = [];
    try { localStorage.removeItem(GUA_CACHE_KEY); } catch (_) {}
}

async function guaFetch() {
    if (gua.cargando || !session) return false;
    gua.cargando = true;
    const depo = selectedDepot, fecha = getTodayKey();
    const j = await apiGet({ accion: 'guardia', depo, fecha });
    gua.cargando = false;
    if (depo !== selectedDepot || !session) return false;
    if (!j.ok) {
        gua.error = j.error === 'red' ? 'sin-red' : (j.error === 'sesion' ? '' : remoteErrorText(j.error));
        return false;
    }
    gua = Object.assign(gua, { depo, fecha, lista: j.lista || [], citados: j.citados || [], agregados: j.agregados || [], visitas: j.visitas || [], listaVieja: !!j.listaVieja, listaDesde: j.listaDesde || '', cargado: true, error: '' });
    if (j.version) { serverVersion = j.version; renderVersionText(); }
    guaGuardarCache();
    return true;
}

async function guaLeerCola() {
    let all = [];
    try { all = await qAll(); } catch (_) {}
    return all.filter(i => i.payload && i.payload.tipo === 'guardia' && i.payload.depo === selectedDepot)
        .sort((a, b) => (a.payload.ts || 0) - (b.payload.ts || 0));
}
// Relee la cola. Si algo se acaba de enviar, primero trae lo del servidor para que no haya parpadeos
async function guaRefrescar(traer) {
    const nueva = await guaLeerCola();
    const idsNuevos = new Set(nueva.map(i => i.id));
    const salieron = guaPend.some(i => !idsNuevos.has(i.id));
    if ((traer || salieron) && navigator.onLine) await guaFetch();
    guaPend = nueva;
    if (currentView === 'guardia') guaRender();
    else {
        if (typeof renderMenuStats === 'function') renderMenuStats();
        if (currentView === 'records' && typeof renderRecordsSummary === 'function') renderRecordsSummary();
    }
}
// Cada vez que la cola de envío cambia
function onSyncQueueChanged() {
    if (currentView === 'guardia' || (currentView === 'menu' && typeof moduloActual !== 'undefined' && moduloActual === 'guardia')) guaRefrescar(false);
}

function onEnterGuardia() {
    guaCargarCache();
    gua.filtro = 'todos';
    const s = document.getElementById('gua-search'); if (s) s.value = '';
    guaPend = [];
    guaRender();
    guaRefrescar(true);
    stopGuardiaPoll();
    guaTimer = setInterval(() => { if (currentView === 'guardia') guaRefrescar(true); }, 30000);
}
function stopGuardiaPoll() {
    if (guaTimer) { clearInterval(guaTimer); guaTimer = null; }
}
function guaManual() { guaRefrescar(true); toast('Lista actualizada'); }

// ---------- lista combinada: citados + agregados + los que ya tienen visitas ----------
function guaEfectivo() {
    const vis = gua.visitas.map(v => Object.assign({}, v));
    const agr = gua.agregados.map(a => Object.assign({}, a));
    guaPend.forEach(it => {
        const p = it.payload;
        if (p.op === 'agregar') {
            if (!agr.some(a => a.id === p.id)) agr.push({ id: p.id, chofer: p.chofer, patente: p.patente || '', transporte: p.transporte || '', tipoVeh: p.tipoVeh || '', obs: p.obs || '', pendiente: true });
            return;
        }
        if (p.op === 'ingreso') {
            if (vis.some(v => v.id === p.id)) return;
            const fecha = String(p.hora).slice(0, 10), k = guaNorm(p.chofer);
            const n = vis.filter(v => guaNorm(v.chofer) === k && v.fecha === fecha).length;
            vis.push({ id: p.id, fecha, chofer: p.chofer, origen: p.origen || 'Citado', visita: n + 1, ingreso: p.hora, egreso: '', dock: p.dock || '', dev: p.dev || '', ret: p.ret || '', col: p.col || '', paq: '', patente: p.patente || '', transporte: p.transporte || '', tipoVeh: p.tipoVeh || '', obs: p.obs || '', hCit: p.hCit || '', estado: 'En playa', pendiente: true });
            return;
        }
        const i = vis.findIndex(v => v.id === p.id);
        if (i < 0) return;
        const v = vis[i];
        v.pendiente = true;
        if (p.op === 'anular') vis.splice(i, 1);
        else if (p.op === 'reabrir') { v.estado = 'En playa'; v.egreso = ''; }
        else if (p.op === 'egreso') { v.estado = 'Salió'; v.egreso = p.hora < v.ingreso ? v.ingreso : p.hora; if (p.dock !== undefined) v.dock = p.dock; if (p.paq !== undefined) v.paq = p.paq; if (p.obs) v.obs = p.obs; }
        else if (p.op === 'datos') ['dock', 'dev', 'ret', 'col', 'paq', 'patente', 'transporte', 'tipoVeh', 'obs'].forEach(c => { if (p[c] !== undefined) v[c] = p[c]; });
    });
    return { vis, agr };
}

function guaFilas() {
    const { vis, agr } = guaEfectivo();
    const mapa = new Map();
    const get = (nombre, origen) => {
        const k = guaNorm(nombre);
        let r = mapa.get(k);
        if (!r) { r = { k, nombre: String(nombre).trim(), origen, visitas: [], datos: {} }; mapa.set(k, r); }
        return r;
    };
    const cit = new Map();
    (gua.citados || []).forEach(c => { if (guaNorm(c.chofer) && !cit.has(guaNorm(c.chofer))) cit.set(guaNorm(c.chofer), c); });
    gua.lista.forEach(n => {
        if (!guaNorm(n)) return;
        const r = get(n, 'Citado'), c = cit.get(guaNorm(n));
        if (c) r.datos = { patente: c.patente || '', transporte: c.transporte || '', tipoVeh: c.tipoVeh || '', hCit: c.hora || '' };
    });
    agr.forEach(a => { if (!guaNorm(a.chofer)) return; const r = get(a.chofer, 'Manual'); r.datos = { patente: a.patente || '', transporte: a.transporte || '', tipoVeh: a.tipoVeh || '', hCit: '' }; });
    vis.forEach(v => { if (guaNorm(v.chofer)) get(v.chofer, v.origen === 'Manual' ? 'Manual' : 'Citado').visitas.push(v); });
    const filas = Array.from(mapa.values());
    filas.forEach(r => {
        r.visitas.sort((a, b) => String(a.ingreso).localeCompare(String(b.ingreso)));
        const u = r.visitas[r.visitas.length - 1];
        r.ult = u || null;
        r.estado = !u ? 'pend' : (u.estado === 'En playa' ? 'playa' : 'salio');
    });
    return filas;
}

// ---------- pantalla ----------
function guaSubtexto(r) {
    const u = r.ult, n = r.visitas.length;
    const sync = u && u.pendiente ? ' · ⟳' : '';
    if (r.estado === 'pend') {
        const d = r.datos || {};
        const extra = [d.transporte, d.patente].filter(Boolean).join(' · ');
        return (r.origen === 'Manual' ? 'Agregado a mano' : (d.hCit ? 'Citado ' + d.hCit : 'Citado')) + (extra ? ' · ' + extra : '');
    }
    if (r.estado === 'playa') {
        return `En playa desde ${u.fecha !== gua.fecha ? 'ayer ' : ''}${guaHM(u.ingreso)}` + (u.dock ? ` · Dock ${u.dock}` : '') + (n > 1 ? ` · visita ${u.visita || n}` : '') + sync;
    }
    return `Salió ${guaHM(u.egreso)}` + (u.dock ? ` · Dock ${u.dock}` : '') + ` · ${n} ${n === 1 ? 'visita' : 'visitas'}` + sync;
}

function guaRender() {
    const body = document.getElementById('guardia-body');
    if (!body) return;
    const filas = guaFilas();
    const cnt = { pend: 0, playa: 0, salio: 0 };
    filas.forEach(r => cnt[r.estado]++);
    const sub = document.getElementById('guardia-sub');
    if (sub) sub.textContent = `${cnt.playa} en playa · ${cnt.pend} pendientes · ${cnt.salio} salieron`;

    const chips = [['todos', 'Todos', filas.length], ['pend', 'Pendientes', cnt.pend], ['playa', 'En playa', cnt.playa], ['salio', 'Salieron', cnt.salio]];
    document.getElementById('gua-chips').innerHTML = chips.map(([k, t, n]) =>
        `<button type="button" onclick="guaFiltro('${k}')" class="shrink-0 px-3 py-1.5 rounded-full border text-[11px] font-bold ${gua.filtro === k ? 'bg-red-600 border-red-500 text-white' : 'bg-neutral-900 border-neutral-700 text-neutral-300'}">${t} <span class="opacity-80">${n}</span></button>`).join('');

    // avisos
    const w = document.getElementById('guardia-warning');
    const av = [];
    if (gua.error === 'sin-red') av.push(gua.cargado ? 'Sin conexión: se muestran los últimos datos. Lo que toques se envía solo cuando vuelva la señal.' : 'Sin conexión y sin lista guardada en este celular. Podés agregar choferes a mano; se envían cuando vuelva la señal.');
    else if (gua.error) av.push(gua.error);
    if (gua.listaVieja) av.push(`La lista de citados no cambió desde el ${gua.listaDesde.split('-').reverse().join('/')}. Si hoy hay choferes nuevos, pedile a Tráfico la lista y pegala en la hoja Citacion.`);
    if (gua.cargado && !gua.lista.length && !filas.length) av.push('No hay choferes citados cargados. Pegá la lista en la hoja Citacion o agregá choferes a mano con el botón Agregar.');
    w.innerHTML = av.map(t => `<div>${escapeHtml(t)}</div>`).join('');
    w.classList.toggle('hidden', !av.length);

    // lista filtrada y agrupada
    const q = guaNorm(document.getElementById('gua-search').value);
    let vis = filas.filter(r => (gua.filtro === 'todos' || r.estado === gua.filtro) && (!q || r.k.includes(q) || guaNorm((r.datos && r.datos.patente) || (r.ult && r.ult.patente) || '').includes(q) || guaNorm((r.datos && r.datos.transporte) || (r.ult && r.ult.transporte) || '').includes(q)));
    const orden = { playa: 0, pend: 1, salio: 2 };
    vis.sort((a, b) => (orden[a.estado] - orden[b.estado]) || (a.estado === 'playa' ? String(a.ult.ingreso).localeCompare(String(b.ult.ingreso)) : a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })));
    if (!vis.length) {
        body.innerHTML = `<div class="p-6 text-center text-xs text-neutral-500">${gua.cargado || filas.length ? 'No hay choferes con ese filtro.' : (gua.cargando ? 'Cargando…' : 'Sin datos todavía.')}</div>`;
        return;
    }
    const tit = { playa: 'En playa', pend: 'Pendientes', salio: 'Salieron' };
    let ult = '', html = '';
    vis.forEach(r => {
        if (gua.filtro === 'todos' && r.estado !== ult) { ult = r.estado; html += `<div class="px-3 py-1.5 bg-neutral-950 text-[10px] font-bold uppercase tracking-wider text-neutral-400">${tit[r.estado]}</div>`; }
        const k = guaEnc(r.k);
        const btn = r.estado === 'pend'
            ? `<button type="button" onclick="guaToque('${k}')" class="shrink-0 w-24 py-3 rounded-xl bg-green-600 active:bg-green-700 text-white text-sm font-bold">Ingreso</button>`
            : r.estado === 'playa'
                ? `<button type="button" onclick="guaToque('${k}')" class="shrink-0 w-24 py-3 rounded-xl bg-amber-600 active:bg-amber-700 text-white text-sm font-bold">Egreso</button>`
                : `<button type="button" onclick="guaToque('${k}')" class="shrink-0 w-24 py-3 rounded-xl bg-neutral-800 border border-neutral-700 active:bg-neutral-700 text-neutral-200 text-[11px] font-semibold leading-tight">Nuevo<br>ingreso</button>`;
        const cuerpo = `<span class="block text-sm font-semibold text-white truncate">${escapeHtml(r.nombre)}</span><span class="block text-[11px] ${r.estado === 'playa' ? 'text-amber-300' : 'text-neutral-400'} truncate">${escapeHtml(guaSubtexto(r))}</span>`;
        html += `<div class="flex items-center gap-2 px-3 py-2 border-b border-neutral-800 ${r.estado === 'salio' ? 'opacity-70' : ''}">` +
            (r.visitas.length
                ? `<button type="button" onclick="guaAbrirDatos('${k}')" class="min-w-0 flex-grow text-left">${cuerpo}</button>`
                : `<div class="min-w-0 flex-grow">${cuerpo}</div>`) + btn + '</div>';
    });
    body.innerHTML = html;
}
function guaFiltro(f) { gua.filtro = f; guaRender(); }

// ---------- operaciones ----------
async function guaEnviar(op, id, chofer, extra) {
    const payload = Object.assign({ tipo: 'guardia', op, id, depo: selectedDepot, chofer, ts: guaTs() }, extra || {});
    await syncEnqueue(`gua-${String(payload.ts).padStart(13, '0')}-${op}-${id}`, payload);
    await guaRefrescar(false);
}
function guaFila(kEnc) { const k = decodeURIComponent(kEnc); return guaFilas().find(r => r.k === k) || null; }
function guaDatosBase(r) {
    const u = r.ult || {}, d = r.datos || {};
    return { patente: d.patente || u.patente || '', transporte: d.transporte || u.transporte || '', tipoVeh: d.tipoVeh || u.tipoVeh || '', hCit: d.hCit || u.hCit || '' };
}

// Ingreso / Egreso: siempre se abre un formulario corto con los datos que la guardia tiene que registrar
function guaToque(kEnc) {
    const r = guaFila(kEnc);
    if (!r || guaBloqueo[r.k]) return;
    guaBloqueo[r.k] = true;
    setTimeout(() => { delete guaBloqueo[r.k]; }, 700);
    if (r.estado === 'playa') guaAbrirEgreso(r); else guaAbrirIngreso(r);
}

const GUA_NUM = /^\d{1,5}$/;
const guaVal = id => document.getElementById(id).value.replace(/\s+/g, ' ').trim();

// ----- ingreso: colectas, retiros, devoluciones u observación (al menos uno; 0 vale) -----
let guaIng = null;   // { k, nombre, origen, hora, hCit }
function guaAbrirIngreso(r, extraDatos) {
    const base = Object.assign(guaDatosBase(r), extraDatos || {});
    guaIng = { k: r.k, nombre: r.nombre, origen: r.origen === 'Manual' ? 'Manual' : 'Citado', hora: getFormattedNow(), hCit: base.hCit || '' };
    document.getElementById('gi-titulo').textContent = r.nombre;
    document.getElementById('gi-sub').textContent = `Ingreso ${guaHM(guaIng.hora)}` + (guaIng.hCit ? ` · citado ${guaIng.hCit}` : '');
    ['gi-dev', 'gi-ret', 'gi-col', 'gi-obs'].forEach(id => { document.getElementById(id).value = (extraDatos && extraDatos.obs && id === 'gi-obs') ? extraDatos.obs : ''; });
    document.getElementById('gi-transporte').value = base.transporte || '';
    document.getElementById('gi-patente').value = base.patente || '';
    document.getElementById('gi-tipo').value = base.tipoVeh || '';
    document.getElementById('gi-msg').textContent = '';
    document.getElementById('gua-ingreso-modal').classList.remove('hidden');
    setTimeout(() => { try { document.getElementById('gi-dev').focus(); } catch (_) {} }, 50);
}
function guaCerrarIngreso() { document.getElementById('gua-ingreso-modal').classList.add('hidden'); guaIng = null; }
async function guaConfirmarIngreso() {
    if (!guaIng) return;
    const dev = guaVal('gi-dev'), ret = guaVal('gi-ret'), col = guaVal('gi-col'), obs = guaVal('gi-obs');
    const msg = t => { document.getElementById('gi-msg').textContent = t; };
    for (const v of [dev, ret, col]) if (v !== '' && !GUA_NUM.test(v)) { msg('Colectas, retiros y devoluciones llevan solo números (0 si no trae).'); return; }
    if (dev === '' && ret === '' && col === '' && obs === '') { msg('Completá colectas, retiros o devoluciones (poné 0 si no trae), o escribí una observación.'); return; }
    const c = guaIng;
    const datos = { patente: guaVal('gi-patente').replace(/\s+/g, '').toUpperCase(), transporte: guaVal('gi-transporte'), tipoVeh: guaVal('gi-tipo') };
    guaCerrarIngreso();
    const id = guaNuevoId();
    await guaEnviar('ingreso', id, c.nombre, Object.assign({ hora: c.hora, origen: c.origen, hCit: c.hCit, dev, ret, col, obs }, datos));
    guaMostrarUndo(`Ingreso ${guaHM(c.hora)} · ${c.nombre}`, 'anular', id, c.nombre, c.k);
}

// ----- egreso: dock y paquetes cargados (obligatorios) -----
let guaEgr = null;   // { k, nombre, id, hora }
function guaAbrirEgreso(r) {
    guaEgr = { k: r.k, nombre: r.nombre, id: r.ult.id, hora: getFormattedNow() };
    document.getElementById('ge-titulo').textContent = r.nombre;
    document.getElementById('ge-sub').textContent = `Egreso ${guaHM(guaEgr.hora)} · entró ${guaHM(r.ult.ingreso)}`;
    document.getElementById('ge-dock').value = r.ult.dock || '';
    document.getElementById('ge-paq').value = r.ult.paq || '';
    document.getElementById('ge-obs').value = '';
    document.getElementById('ge-msg').textContent = '';
    document.getElementById('gua-egreso-modal').classList.remove('hidden');
    setTimeout(() => { try { document.getElementById(r.ult.dock ? 'ge-paq' : 'ge-dock').focus(); } catch (_) {} }, 50);
}
function guaCerrarEgreso() { document.getElementById('gua-egreso-modal').classList.add('hidden'); guaEgr = null; }
async function guaConfirmarEgreso() {
    if (!guaEgr) return;
    const dock = guaVal('ge-dock'), paq = guaVal('ge-paq'), obs = guaVal('ge-obs');
    const msg = t => { document.getElementById('ge-msg').textContent = t; };
    if (!dock) { msg('Indicá el dock donde cargó.'); return; }
    if (!GUA_NUM.test(paq)) { msg('Indicá cuántos paquetes se cargó (solo números, 0 si no cargó).'); return; }
    const c = guaEgr;
    guaCerrarEgreso();
    await guaEnviar('egreso', c.id, c.nombre, { hora: c.hora, dock, paq, obs });
    guaMostrarUndo(`Egreso ${guaHM(c.hora)} · ${c.nombre}`, 'reabrir', c.id, c.nombre, c.k);
}

function guaMostrarUndo(texto, opDeshacer, id, nombre, k) {
    const bar = document.getElementById('gua-undo');
    document.getElementById('gua-undo-text').textContent = texto;
    bar._ctx = { opDeshacer, id, nombre, k };
    bar.classList.remove('hidden');
    clearTimeout(guaUndoTimer);
    guaUndoTimer = setTimeout(guaCerrarUndo, 9000);
}
function guaCerrarUndo() { const b = document.getElementById('gua-undo'); if (b) b.classList.add('hidden'); }
async function guaDeshacer() {
    const c = document.getElementById('gua-undo')._ctx;
    guaCerrarUndo();
    if (!c) return;
    await guaEnviar(c.opDeshacer, c.id, c.nombre, {});
    toast(c.opDeshacer === 'anular' ? 'Ingreso anulado' : 'Egreso deshecho');
}
function guaUndoDatos() {
    const c = document.getElementById('gua-undo')._ctx;
    guaCerrarUndo();
    if (c) guaAbrirDatos(guaEnc(c.k), c.id);
}

// ---------- completar datos de una visita (todo opcional) ----------
const GUA_CAMPOS = [['dock', 'gd-dock'], ['dev', 'gd-dev'], ['ret', 'gd-ret'], ['col', 'gd-col'], ['paq', 'gd-paq'], ['patente', 'gd-patente'], ['transporte', 'gd-transporte'], ['tipoVeh', 'gd-tipo'], ['obs', 'gd-obs']];

function guaAbrirDatos(kEnc, vid) {
    const r = guaFila(kEnc);
    if (!r || !r.visitas.length) return;
    guaModal = { k: r.k, vid: vid || r.ult.id };
    guaPintarDatos();
    document.getElementById('gua-datos-modal').classList.remove('hidden');
}
function guaPintarDatos() {
    const r = guaFilas().find(x => x.k === guaModal.k);
    if (!r) { guaCerrarDatos(); return; }
    const v = r.visitas.find(x => x.id === guaModal.vid) || r.ult;
    guaModal.vid = v.id;
    document.getElementById('gd-titulo').textContent = r.nombre;
    document.getElementById('gd-estado').textContent = (v.estado === 'En playa' ? `En playa desde ${guaHM(v.ingreso)}` : `Ingreso ${guaHM(v.ingreso)} · Egreso ${guaHM(v.egreso)}`) + (v.pendiente ? ' · envío pendiente' : '');
    const tabs = document.getElementById('gd-tabs');
    tabs.innerHTML = r.visitas.length > 1 ? r.visitas.map((x, i) =>
        `<button type="button" onclick="guaVerVisita('${guaEnc(x.id)}')" class="px-3 py-1.5 rounded-lg border text-[11px] font-bold ${x.id === v.id ? 'bg-red-600 border-red-500 text-white' : 'bg-neutral-950 border-neutral-700 text-neutral-300'}">Visita ${i + 1} · ${guaHM(x.ingreso)}</button>`).join('') : '';
    tabs.classList.toggle('hidden', r.visitas.length < 2);
    GUA_CAMPOS.forEach(([c, id]) => { document.getElementById(id).value = v[c] || ''; });
    document.getElementById('gd-reabrir').classList.toggle('hidden', v.estado !== 'Salió');
    document.getElementById('gd-msg').textContent = '';
}
function guaVerVisita(vEnc) { guaModal.vid = decodeURIComponent(vEnc); guaPintarDatos(); }
function guaCerrarDatos() { document.getElementById('gua-datos-modal').classList.add('hidden'); }

async function guaGuardarDatos() {
    const r = guaFilas().find(x => x.k === guaModal.k);
    const v = r && r.visitas.find(x => x.id === guaModal.vid);
    if (!v) { guaCerrarDatos(); return; }
    const cambios = {};
    for (const [c, id] of GUA_CAMPOS) {
        let val = document.getElementById(id).value.replace(/\s+/g, ' ').trim();
        if (['dev', 'ret', 'col', 'paq'].includes(c) && val !== '' && !/^\d{1,5}$/.test(val)) {
            document.getElementById('gd-msg').textContent = 'Devoluciones, retiros, colectas y paquetes llevan solo números.';
            return;
        }
        if (val !== String(v[c] || '')) cambios[c] = val;
    }
    guaCerrarDatos();
    if (!Object.keys(cambios).length) return;
    await guaEnviar('datos', v.id, r.nombre, cambios);
    toast('Datos guardados');
}
async function guaReabrirDesdeModal() {
    const r = guaFilas().find(x => x.k === guaModal.k);
    if (!r) return;
    if (r.estado !== 'salio' || r.ult.id !== guaModal.vid) { document.getElementById('gd-msg').textContent = 'Solo se puede deshacer el último egreso.'; return; }
    guaCerrarDatos();
    await guaEnviar('reabrir', guaModal.vid, r.nombre, {});
    toast('Egreso deshecho: vuelve a figurar en playa');
}
async function guaAnularDesdeModal() {
    const r = guaFilas().find(x => x.k === guaModal.k);
    if (!r) return;
    if (!confirm(`¿Anular esta visita de ${r.nombre}? Queda registrada como anulada y deja de contarse.`)) return;
    guaCerrarDatos();
    await guaEnviar('anular', guaModal.vid, r.nombre, {});
    toast('Visita anulada');
}

// ---------- agregar un chofer a mano ----------
function guaAbrirAgregar() {
    ['ga-nombre', 'ga-patente', 'ga-transporte', 'ga-tipo', 'ga-obs'].forEach(id => { document.getElementById(id).value = ''; });
    document.getElementById('ga-ingreso').checked = true;
    document.getElementById('ga-msg').textContent = '';
    const q = document.getElementById('gua-search').value.trim();
    if (q) document.getElementById('ga-nombre').value = q;
    document.getElementById('gua-add-modal').classList.remove('hidden');
    setTimeout(() => { try { document.getElementById('ga-nombre').focus(); } catch (_) {} }, 50);
}
function guaCerrarAgregar() { document.getElementById('gua-add-modal').classList.add('hidden'); }

async function guaAgregar() {
    const val = id => document.getElementById(id).value.replace(/\s+/g, ' ').trim();
    const nombre = val('ga-nombre');
    if (nombre.length < 3) { document.getElementById('ga-msg').textContent = 'Escribí nombre y apellido del chofer.'; return; }
    const k = guaNorm(nombre);
    const ya = guaFilas().find(r => r.k === k);
    if (ya) {
        guaCerrarAgregar();
        document.getElementById('gua-search').value = ya.nombre;
        gua.filtro = 'todos';
        guaRender();
        toast('Ya estaba en la lista: tocá Ingreso en su fila');
        return;
    }
    const datos = { patente: val('ga-patente'), transporte: val('ga-transporte'), tipoVeh: val('ga-tipo'), obs: val('ga-obs') };
    const ingreso = document.getElementById('ga-ingreso').checked;
    const hora = getFormattedNow();
    guaCerrarAgregar();
    await guaEnviar('agregar', guaNuevoId(), nombre, Object.assign({ fecha: getTodayKey() }, datos));
    document.getElementById('gua-search').value = '';
    guaRender();
    if (ingreso) {
        const fila = guaFilas().find(x => x.k === k);
        if (fila) guaAbrirIngreso(fila, { obs: datos.obs });
    } else {
        toast('Chofer agregado a la lista de hoy');
    }
}
