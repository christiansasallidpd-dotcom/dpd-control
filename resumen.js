/* DPD Argentina · resumen.js · Resumen del día (general y por operador, todos los dispositivos) */
(window.DPD_FILES = window.DPD_FILES || {})['resumen'] = '1.0';

const RES_DEPOS_KEY = 'dpd_resumen_depos_v1';
let res = { fecha: '', depos: [], datos: null, cargando: false, error: '', abiertos: {} };

function resHoy() {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function resDeposDisponibles() { return (session && session.depositos ? session.depositos : []).filter(d => VALID_DEPOTS.includes(d)); }
function resFila(label, valor, extra) {
    return `<div class="flex items-center justify-between gap-2 py-1.5 border-b border-neutral-800/70 last:border-0"><span class="text-xs text-neutral-300">${label}${extra ? ` <span class="text-[10px] text-neutral-500">${extra}</span>` : ''}</span><strong class="text-sm text-white tabular-nums">${valor}</strong></div>`;
}
function resBloque(titulo, filas) {
    return `<div class="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5"><div class="text-[11px] font-bold uppercase tracking-wider text-red-500 mb-1">${titulo}</div>${filas}</div>`;
}
const resNum = n => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 1 });

async function onEnterResumen() {
    const root = document.getElementById('resumen-root'); if (!root) return;
    const disp = resDeposDisponibles();
    if (!res.fecha) res.fecha = resHoy();
    let guardados = null;
    try { guardados = JSON.parse(localStorage.getItem(RES_DEPOS_KEY) || 'null'); } catch (_) {}
    const base = (res.depos.length ? res.depos : (Array.isArray(guardados) ? guardados : disp)).filter(d => disp.includes(d));
    res.depos = base.length ? base : disp.slice();
    res.datos = null; res.error = '';
    resPintarBase();
    resCargar();
}
function resPintarBase() {
    const root = document.getElementById('resumen-root'); if (!root) return;
    const disp = resDeposDisponibles();
    const checks = disp.map((d, i) => `<label class="flex items-center gap-2 text-xs text-neutral-200 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2"><input type="checkbox" class="res-depo accent-red-600" value="${escQ(d)}" ${res.depos.includes(d) ? 'checked' : ''} onchange="resCambioDepos()"> ${escapeHtml(d)}</label>`).join('');
    root.innerHTML = escCabecera('Resumen del día', 'Todo lo cargado desde cualquier celular o terminal') + `
    <div class="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5">
        <div class="flex items-center gap-2">
            <label class="text-xs text-neutral-400 shrink-0">Fecha</label>
            <input type="date" id="res-fecha" value="${escQ(res.fecha)}" max="${resHoy()}" onchange="resCambioFecha()" class="flex-grow min-w-0 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm text-white">
            <button type="button" onclick="resCargar()" class="shrink-0 px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-bold active:bg-red-700"><i class="fa-solid fa-rotate mr-1"></i>Actualizar</button>
        </div>
        <div><div class="text-[11px] text-neutral-400 mb-1">Depósitos a incluir</div><div class="grid grid-cols-2 gap-2" id="res-depos">${checks}</div></div>
    </div>
    <div id="res-estado" class="text-[11px] text-neutral-500"></div>
    <div id="res-general" class="space-y-3"></div>
    <div id="res-operadores" class="space-y-2"></div>`;
    resPintarDatos();
}
function resCambioFecha() {
    const el = document.getElementById('res-fecha');
    if (el && /^\d{4}-\d{2}-\d{2}$/.test(el.value)) { res.fecha = el.value; resCargar(); }
}
function resCambioDepos() {
    res.depos = Array.from(document.querySelectorAll('.res-depo')).filter(c => c.checked).map(c => c.value);
    try { localStorage.setItem(RES_DEPOS_KEY, JSON.stringify(res.depos)); } catch (_) {}
    resCargar();
}
async function resCargar() {
    const est = document.getElementById('res-estado');
    if (!res.depos.length) { res.datos = null; if (est) est.textContent = 'Elegí al menos un depósito.'; resPintarDatos(); return; }
    if (res.cargando) { res.pendiente = true; return; }
    res.cargando = true; res.error = '';
    if (est) est.textContent = 'Calculando el resumen…';
    const pedidos = res.fecha + '|' + res.depos.join('|');
    const j = await apiGet({ accion: 'resumen', fecha: res.fecha, depos: res.depos.join('|') });
    res.cargando = false;
    if (res.pendiente) { res.pendiente = false; return resCargar(); }
    if (!j || !j.ok) {
        res.datos = null;
        res.error = j && j.error === 'red' ? 'Sin conexión: el resumen necesita internet.' : j && j.error === 'permiso' ? 'Tu usuario no tiene permiso para ver el resumen.' : j && j.error === 'depo' ? 'No tenés acceso a alguno de esos depósitos.' : j && j.error === 'sesion' ? 'Tu sesión venció. Volvé a ingresar.' : 'No se pudo calcular el resumen. Intentá de nuevo.';
    } else { res.datos = j; }
    resPintarDatos();
}
function resPintarDatos() {
    const est = document.getElementById('res-estado'), g = document.getElementById('res-general'), o = document.getElementById('res-operadores');
    if (!g || !o) return;
    if (res.error) { if (est) est.textContent = res.error; est && (est.className = 'text-xs text-red-400'); g.innerHTML = ''; o.innerHTML = ''; return; }
    if (!res.datos) { g.innerHTML = ''; o.innerHTML = ''; return; }
    const d = res.datos, x = d.general;
    if (est) { est.className = 'text-[11px] text-neutral-500'; est.textContent = `${d.depos.join(' + ')} · ${d.fecha} · actualizado ${d.ahora || ''}`; }
    const rutasNota = x.rutas.parcial ? 'solo las marcadas ese día' : '';
    g.innerHTML =
        resBloque('Despacho', resFila('Paquetes contados', resNum(x.despacho.paquetes)) + resFila('Paradas', resNum(x.despacho.paradas)) + resFila('Choferes contados', resNum(x.despacho.choferes)) +
            resFila('Promedio de paquetes por chofer', resNum(x.despacho.promPaquetes)) + resFila('Promedio de paradas por chofer', resNum(x.despacho.promParadas))) +
        resBloque('Rutas', resFila('Rutas cubiertas', resNum(x.rutas.cubiertas)) + resFila('Rutas sin cubrir', resNum(x.rutas.sinCubrir), rutasNota)) +
        resBloque('Recepción e informes', resFila('Devoluciones recibidas', resNum(x.devoluciones.paquetes), `${x.devoluciones.controles} control${x.devoluciones.controles === 1 ? '' : 'es'}`) +
            resFila('Colectas recibidas', resNum(x.colectas.paquetes), `${x.colectas.controles} control${x.colectas.controles === 1 ? '' : 'es'}`) +
            resFila('Paquetes reacondicionados', resNum(x.reac)) + resFila('Paquetes para 06', resNum(x.motivos), 'motivos de retornos') + resFila('Devoluciones MELI', resNum(x.meli))) +
        resBloque('Otros', resFila('Remitos de despacho', resNum(x.remito.paquetes), `${x.remito.controles} remito${x.remito.controles === 1 ? '' : 's'}`) +
            resFila('Paquetes de valor', resNum(x.valor.paquetes), `${x.valor.controles} control${x.valor.controles === 1 ? '' : 'es'}`) +
            resFila('Inventarios', resNum(x.inventarios.paquetes), `${x.inventarios.n} inventario${x.inventarios.n === 1 ? '' : 's'}`));
    const lineas = (p) => [
        ['Despacho', p.despacho.n, p.despacho.paq, 'paq.'], ['Devoluciones', p.devoluciones.n, p.devoluciones.paq, 'paq.'], ['Colectas', p.colectas.n, p.colectas.paq, 'paq.'],
        ['Remitos', p.remito.n, p.remito.paq, 'paq.'], ['Paquetes de valor', p.valor.n, p.valor.paq, 'paq.'], ['Inventarios', p.inventarios.n, p.inventarios.paq, 'paq.'],
        ['Reacondicionados', p.reac, null], ['Motivos de retornos', p.motivos, null], ['Devoluciones MELI', p.meli, null], ['Ingresos de choferes marcados', p.ingresos, null]
    ].filter(l => l[1] > 0);
    if (!d.operadores.length) { o.innerHTML = '<div class="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 text-center text-xs text-neutral-400">Todavía no hay actividad de operadores en esta fecha.</div>'; return; }
    o.innerHTML = '<div class="text-[11px] font-bold uppercase tracking-wider text-red-500 pt-1">Por operador</div>' + d.operadores.map((p, i) => {
        const ls = lineas(p);
        const total = ls.reduce((a, l) => a + l[1], 0);
        const paq = p.despacho.paq + p.devoluciones.paq + p.colectas.paq;
        const key = 'op' + i + '|' + p.operador;
        return `<details class="bg-neutral-900 border border-neutral-800 rounded-2xl" ${res.abiertos[key] ? 'open' : ''} ontoggle="resToggle(this, '${escQ(key.replace(/'/g, ''))}')">
            <summary class="list-none cursor-pointer p-3.5 flex items-center justify-between gap-2"><span class="text-sm font-bold text-white">${escapeHtml(p.operador)}</span><span class="text-[11px] text-neutral-400 text-right">${total} registro${total === 1 ? '' : 's'}${paq ? ' · ' + resNum(paq) + ' paq.' : ''} <i class="fa-solid fa-chevron-down ml-1 text-[10px]"></i></span></summary>
            <div class="px-3.5 pb-3">${ls.map(l => resFila(l[0], l[2] != null ? resNum(l[2]) : resNum(l[1]), l[2] != null ? `${l[1]} registro${l[1] === 1 ? '' : 's'}` : '')).join('') || '<p class="text-xs text-neutral-500">Sin actividad.</p>'}</div>
        </details>`;
    }).join('');
}
function resToggle(el, key) { res.abiertos[key] = el.open; }
function resReset() { res = { fecha: '', depos: [], datos: null, cargando: false, error: '', abiertos: {} }; }
