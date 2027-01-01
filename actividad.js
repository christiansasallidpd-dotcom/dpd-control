/* DPD Argentina · actividad.js · resumen de lo hecho hoy con la app (solo en este celular) */
(window.DPD_FILES = window.DPD_FILES || {})['actividad'] = '8.7';

const ACT_KEY = 'dpd_actividad_v1';
// Filas del resumen de Operaciones, en el orden pedido; cada una se muestra si el usuario tiene el permiso
const ACT_FILAS = [
    { k: 'despacho', perm: 'despacho', label: 'Conteos de despacho', ico: 'fa-truck-ramp-box', col: 'c-red' },
    { k: 'devoluciones', perm: 'devoluciones', label: 'Devoluciones recibidas', ico: 'fa-rotate-left', col: 'c-red' },
    { k: 'reac', perm: 'reacondicionados', label: 'Paquetes reacondicionados', ico: 'fa-recycle', col: 'c-green' },
    { k: 'motivos', perm: 'roturas', label: 'Paquetes pasados a devolución', ico: 'fa-triangle-exclamation', col: 'c-purple' },
    { k: 'colectas', perm: 'colectas', label: 'Colectas recibidas', ico: 'fa-boxes-stacked', col: 'c-blue' },
    { k: 'remito', perm: 'despacho', label: 'Remitos de despacho', ico: 'fa-file-export', col: 'c-blue' },
    { k: 'valor', perm: 'despacho', label: 'Paquetes de valor', ico: 'fa-gem', col: 'c-red' },
    { k: 'inventario', perm: 'inventario', label: 'Inventarios', ico: 'fa-boxes-packing', col: 'c-green' },
    { k: 'busqueda', perm: 'busqueda', label: 'Búsquedas', ico: 'fa-magnifying-glass', col: 'c-amber' },
    { k: 'meli', perm: 'meli', label: 'Devoluciones MELI', ico: 'fa-box-open', col: 'c-amber' }
];

function actLeer() {
    try {
        const o = JSON.parse(localStorage.getItem(ACT_KEY) || 'null');
        if (o && typeof o === 'object') return o;
    } catch (_) {}
    return {};
}
function actClave() { return session ? `${session.operador}|${selectedDepot}` : ''; }

// Se suma una sola vez, cuando el registro se crea (no al editarlo ni al reenviarlo)
function actSumar(modulo, n) {
    if (!session || !(n > 0)) return;
    try {
        const log = actLeer(), hoy = getTodayKey(), k = actClave();
        Object.keys(log).forEach(d => { if (d !== hoy) { if (d < hoy && Object.keys(log).filter(x => x < hoy).length > 3) delete log[d]; } });
        log[hoy] = log[hoy] || {};
        log[hoy][k] = log[hoy][k] || {};
        log[hoy][k][modulo] = (log[hoy][k][modulo] || 0) + n;
        localStorage.setItem(ACT_KEY, JSON.stringify(log));
    } catch (_) {}
    if (typeof renderRecordsSummary === 'function' && currentView === 'records') renderRecordsSummary();
}
function actDeHoy() {
    const log = actLeer();
    return ((log[getTodayKey()] || {})[actClave()]) || {};
}
function clearActividadState() { /* el conteo es del operador y queda en el celular; no se borra al cerrar sesión */ }

function actFilaHtml(label, n, ico, col) {
    return `<div class="flex items-center gap-3 py-2 border-b border-neutral-800 last:border-0">
        <span class="tile-ico ${col}" style="width:36px;height:36px;font-size:15px"><i class="fa-solid ${ico}"></i></span>
        <span class="flex-grow text-sm font-semibold text-white">${escapeHtml(label)}</span>
        <b class="text-xl text-white">${escapeHtml(String(n))}</b></div>`;
}

let actResumenAbierto = false;
function renderRecordsSummary() {
    const box = document.getElementById('records-summary');
    if (!box || !session) return;
    const m = typeof moduloActual === 'string' ? moduloActual : 'operaciones';
    let titulo = 'Tu resumen de hoy', filas = '';
    if (m === 'guardia') {
        titulo = 'Resumen de la guardia · hoy';
        const ok = typeof gua !== 'undefined' && gua.cargado && gua.depo === selectedDepot;
        let ing = '—', egr = '—', playa = '—';
        if (ok) {
            const vis = guaEfectivo().vis;
            ing = vis.length; egr = vis.filter(v => v.egreso).length; playa = vis.filter(v => v.estado === 'En playa').length;
        }
        filas = actFilaHtml('Ingresos de choferes', ing, 'fa-right-to-bracket', 'c-green') + actFilaHtml('Egresos', egr, 'fa-right-from-bracket', 'c-blue') + actFilaHtml('En playa ahora', playa, 'fa-truck', 'c-red');
    } else if (m === 'supervisores') {
        filas = '<p class="text-xs text-neutral-400 py-1">Todavía no hay resumen para este módulo.</p>';
    } else {
        const hoy = actDeHoy();
        filas = ACT_FILAS.filter(f => can(f.perm)).map(f => actFilaHtml(f.label, hoy[f.k] || 0, f.ico, f.col)).join('');
        if (!filas) filas = '<p class="text-xs text-neutral-400 py-1">No tenés módulos de Operaciones habilitados.</p>';
    }
    if (m === 'operaciones') {
        // plegado por defecto: el resumen general de todos los dispositivos está en "Resumen del día"
        box.innerHTML = `<details id="records-summary-det" ${actResumenAbierto ? 'open' : ''} ontoggle="actResumenAbierto = this.open"><summary class="list-none cursor-pointer flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-red-500">${escapeHtml(titulo)} · este celular<i class="fa-solid fa-chevron-down text-[10px]"></i></summary><div class="pt-1">${filas}<p class="text-[10px] text-neutral-500 pt-2">Cuenta lo que cargaste desde este celular.</p></div></details>`;
        return;
    }
    box.innerHTML = `<div class="text-[11px] font-bold uppercase tracking-wider text-red-500 mb-1">${escapeHtml(titulo)}</div>` + filas;
}
