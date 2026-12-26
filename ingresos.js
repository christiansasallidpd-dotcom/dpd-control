/* DPD Argentina · ingresos.js · Control de ingresos por ruta */
(window.DPD_FILES = window.DPD_FILES || {})['ingresos'] = '7.1';

// ===== Control de ingresos (por ruta) =====
let ingresosTimer = null;
let obsEditKey = null;
let lastIngresosSig = '';
const OBS_MAX = 50;
const INGRESOS_SORT_KEY = 'dpd_ingresos_sort_v3';
const INGRESOS_GRID = 'grid-template-columns: 4.6rem 2.4rem 1fr 2.7rem 2rem;';
let ingresosSort = { key: 'ruta', dir: 1 };
try {
    const sv = JSON.parse(localStorage.getItem(INGRESOS_SORT_KEY) || 'null');
    if (sv && ['ruta', 'dk', 'chofer'].includes(sv.key)) ingresosSort = { key: sv.key, dir: sv.dir === -1 ? -1 : 1 };
} catch (_) {}

function fmtFechaCorta(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}` : '';
}

function plainKey(s) {
    return String(s || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

// "sur-09", "sur09", "sur 9" => zona "sur", número 9
function routeParts(r) {
    const m = plainKey(r).replace(/\s+/g, '').match(/^([a-z]*)0*(\d*)(.*)$/);
    return { z: m[1], n: m[2] === '' ? 0 : parseInt(m[2], 10), rest: m[3] };
}

function cmpText(a, b) {
    return a.localeCompare(b, 'es', { sensitivity: 'base', numeric: true });
}

function cmpRuta(a, b) {
    const pa = routeParts(a.ruta), pb = routeParts(b.ruta);
    return cmpText(pa.z, pb.z) || (pa.n - pb.n) || cmpText(pa.rest, pb.rest);
}

function cmpDk(a, b) {
    return cmpText(plainKey(a.dk), plainKey(b.dk));
}

function cmpChofer(a, b) {
    return cmpText(plainKey(a.chofer), plainKey(b.chofer));
}

// Los vacíos (sin ruta / sin dock / sin chófer) van siempre al final
function sortedRows(filas) {
    const key = ingresosSort.key;
    const dir = ingresosSort.dir;
    const field = key;
    const main = key === 'ruta' ? cmpRuta : key === 'dk' ? cmpDk : cmpChofer;
    const rows = filas.map((f, idx) => ({ f, idx }));
    rows.sort((x, y) => {
        const ex = !String(x.f[field] || '').trim();
        const ey = !String(y.f[field] || '').trim();
        if (ex !== ey) return ex ? 1 : -1;
        const r = ex ? 0 : main(x.f, y.f) * dir;
        return r || cmpRuta(x.f, y.f) || cmpChofer(x.f, y.f) || (x.idx - y.idx);
    });
    return rows;
}

function setIngresosSort(key) {
    if (ingresosSort.key === key) ingresosSort.dir = -ingresosSort.dir;
    else ingresosSort = { key, dir: 1 };
    try { localStorage.setItem(INGRESOS_SORT_KEY, JSON.stringify(ingresosSort)); } catch (_) {}
    renderIngresos(true);
}

function updateIngresosMenuSub() {
    const el = document.getElementById('menu-ingresos-sub');
    if (!el) return;
    const total = citadosData.filas.length;
    if (total === 0) {
        el.textContent = 'Lista del día y presentes';
    } else {
        const pres = citadosData.filas.filter(f => f.presente).length;
        el.textContent = `Hoy: ${pres} presentes de ${total}`;
    }
}

function onEnterIngresos() {
    renderIngresos(true);
    fetchListas(true);
    stopIngresosPoll();
    ingresosTimer = setInterval(() => fetchListas(false), 30000);
}

function stopIngresosPoll() {
    if (ingresosTimer) {
        clearInterval(ingresosTimer);
        ingresosTimer = null;
    }
}

async function applyPendingPresence(cit, depo) {
    try {
        const today = getTodayKey();
        const pend = (await qAll()).filter(i =>
            String(i.id).startsWith('ing-') && i.payload && i.payload.depo === depo && i.payload.fecha === today);
        pend.forEach(p => {
            const f = cit.filas.find(x => x.k === p.payload.k);
            if (!f) return;
            if (typeof p.payload.presente === 'boolean') {
                f.presente = p.payload.presente;
                f.hora = f.presente ? String(p.payload.hora || '').slice(0, 5) : '';
                f.operador = p.payload.operador || '';
            }
            if (typeof p.payload.obs === 'string') f.obs = p.payload.obs;
        });
    } catch (_) {}
}

function ingresoPayload(f, extra) {
    const [fecha, hora] = getFormattedNow().split(' ');
    return Object.assign({
        tipo: 'ingreso', depo: selectedDepot, fecha, hora,
        k: f.k, ruta: f.ruta, dk: f.dk, chofer: f.chofer,
        operador: activeOperator || ''
    }, extra);
}

async function togglePresente(idx) {
    const f = citadosData.filas[idx];
    if (!f) return;
    const nuevo = !f.presente;
    if (!nuevo && !confirm(`¿Quitar la presencia de ${f.chofer || f.ruta}?`)) {
        renderIngresos(true);
        return;
    }
    const payload = ingresoPayload(f, { presente: nuevo });
    f.presente = nuevo;
    f.hora = nuevo ? payload.hora.slice(0, 5) : '';
    f.operador = activeOperator || '';
    persistListsCache();
    renderIngresos(true);
    updateIngresosMenuSub();
    await syncEnqueue(`ing-p:${selectedDepot}:${payload.fecha}:${f.k}`, payload);
}

// ----- Observación (lápiz) -----
function openObs(idx) {
    const f = citadosData.filas[idx];
    if (!f) return;
    obsEditKey = f.k;
    const t = document.getElementById('obs-modal-title');
    if (t) t.textContent = `${f.ruta || 'Sin ruta'} · ${f.chofer || 'Sin chófer'}`;
    const inp = document.getElementById('obsInput');
    inp.value = f.obs || '';
    updateObsCounter();
    document.getElementById('obs-modal').classList.remove('hidden');
    setTimeout(() => { try { inp.focus(); } catch (_) {} }, 50);
}

function updateObsCounter() {
    const inp = document.getElementById('obsInput');
    const c = document.getElementById('obs-counter');
    if (inp && c) c.textContent = `${inp.value.length}/${OBS_MAX}`;
}

function closeObs() {
    obsEditKey = null;
    const m = document.getElementById('obs-modal');
    if (m) m.classList.add('hidden');
}

async function saveObs(clear) {
    const f = citadosData.filas.find(x => x.k === obsEditKey);
    const inp = document.getElementById('obsInput');
    const txt = clear ? '' : String(inp.value || '').replace(/\s+/g, ' ').trim().slice(0, OBS_MAX);
    closeObs();
    if (!f || txt === (f.obs || '')) return;
    const payload = ingresoPayload(f, { obs: txt });
    f.obs = txt;
    persistListsCache();
    renderIngresos(true);
    await syncEnqueue(`ing-o:${selectedDepot}:${payload.fecha}:${f.k}`, payload);
}

function renderIngresos(force) {
    const body = document.getElementById('ingresos-body');
    if (!body) return;

    const filas = citadosData.filas;
    const q = plainKey((document.getElementById('ingresosSearch') || {}).value || '');
    const sig = JSON.stringify([filas, ingresosSort, q, listsStatus.ok, listsStatus.msg, selectedDepot, citadosData.actualizado]);
    if (!force && sig === lastIngresosSig) return;
    lastIngresosSig = sig;

    const pres = filas.filter(f => f.presente).length;
    const counter = document.getElementById('ingresos-counter');
    if (counter) counter.textContent = `${pres} / ${filas.length}`;

    const sub = document.getElementById('ingresos-sub');
    if (sub) sub.textContent = `${selectedDepot || 'Sin depósito'} · ${listsStatus.msg}`;

    ['ruta', 'dk', 'chofer'].forEach(k => {
        const b = document.getElementById('sort-' + k);
        if (!b) return;
        const on = ingresosSort.key === k;
        b.className = 'flex-1 py-2 rounded-lg border text-xs font-bold transition ' +
            (on ? 'bg-red-600 border-red-500 text-white' : 'bg-neutral-900 border-neutral-800 text-neutral-300');
        const label = k === 'ruta' ? 'Ruta' : k === 'dk' ? 'DK' : 'Chófer';
        b.textContent = on ? `${label} ${ingresosSort.dir === 1 ? '▲' : '▼'}` : label;
    });

    const warn = document.getElementById('ingresos-warning');
    if (warn) {
        let msg = '';
        const hoy = citadosData.hoy || getTodayKey();
        const act = String(citadosData.actualizado || '').substring(0, 10);
        if (filas.length === 0) {
            msg = 'No hay lista cargada para este depósito. Pedile al administrativo que cargue la lista de hoy en la planilla.';
        } else if (act && act !== hoy) {
            msg = `La lista fue cargada el ${fmtFechaCorta(act)}: puede estar desactualizada. Confirmá con el administrativo.`;
        } else if (listsStatus.ok === false) {
            msg = 'Sin conexión con la planilla: los cambios se guardan y se envían al reconectar.';
        }
        warn.textContent = msg;
        warn.classList.toggle('hidden', !msg);
    }

    const rows = [];
    sortedRows(filas).forEach(({ f, idx }) => {
        if (q && !plainKey(`${f.ruta} ${f.dk} ${f.chofer} ${f.obs}`).includes(q)) return;
        rows.push(`
            <div class="grid items-center gap-1.5 px-2.5 py-2 border-t border-neutral-800 text-xs ${f.presente ? 'bg-emerald-900/20' : ''}" style="${INGRESOS_GRID}">
                <span class="font-bold text-white truncate">${f.ruta ? escapeHtml(f.ruta) : '<span class="text-neutral-600 font-normal">—</span>'}</span>
                <span class="text-neutral-300 truncate">${f.dk ? escapeHtml(f.dk) : '<span class="text-neutral-600">—</span>'}</span>
                <div class="min-w-0">
                    <span class="block text-neutral-100 leading-tight break-words">${f.chofer ? escapeHtml(f.chofer) : '<span class="text-neutral-600">Sin chófer</span>'}</span>
                    ${f.obs ? `<span class="block text-[10px] text-amber-300 leading-tight break-words mt-0.5">${escapeHtml(f.obs)}</span>` : ''}
                </div>
                <label class="flex flex-col items-center justify-center cursor-pointer">
                    <input type="checkbox" class="w-6 h-6 accent-red-600" ${f.presente ? 'checked' : ''} onchange="togglePresente(${idx})">
                    ${f.presente && f.hora ? `<span class="text-[9px] text-emerald-400 leading-none mt-0.5">${escapeHtml(f.hora)}</span>` : ''}
                </label>
                <button type="button" onclick="openObs(${idx})" title="Observación" class="p-1.5 ${f.obs ? 'text-amber-400' : 'text-neutral-500'} hover:text-white">
                    <i class="fa-solid fa-pen"></i>
                </button>
            </div>
        `);
    });
    body.innerHTML = rows.length
        ? rows.join('')
        : `<p class="text-xs text-neutral-500 text-center py-6">${filas.length ? 'Sin coincidencias.' : 'Sin datos.'}</p>`;
}
// ===== Fin control de ingresos =====
