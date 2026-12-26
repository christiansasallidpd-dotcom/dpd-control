/* DPD Argentina · listados.js · lista de choferes citados y sugerencias */
(window.DPD_FILES = window.DPD_FILES || {})['listados'] = '7.1';

// ===== Listados: choferes citados (desde la planilla central) y sugerencias =====
const LISTS_CACHE_KEY = 'dpd_lists_cache_v3';
const EXTRAS_KEY = 'dpd_extras_v2';
let operatorsServer = [];
let listsCache = { fechaLocal: '', citados: {} };
let citadosData = { filas: [], actualizado: '', hoy: '', fetchedAt: 0 };
let extras = { date: '', drivers: [] };
let listsStatus = { ok: null, msg: 'Sin actualizar todavía', at: '' };
let listsFetching = false;
let listsFetchingDepo = '';

function emptyCitados() {
    return { filas: [], actualizado: '', hoy: '', fetchedAt: 0 };
}

function cleanName(name) {
    return String(name || '').replace(/\s+/g, ' ').trim();
}

function normalizeNameKey(name) {
    return String(name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

function loadPersistedLists() {
    const today = getTodayKey();
    try {
        const rawEx = localStorage.getItem(EXTRAS_KEY);
        if (rawEx) {
            const parsed = JSON.parse(rawEx);
            if (parsed && parsed.date === today) extras = parsed;
        }
    } catch (_) {}
    if (!extras || extras.date !== today) extras = { date: today, drivers: [] };
    if (!Array.isArray(extras.drivers)) extras.drivers = [];

    try {
        const rawC = localStorage.getItem(LISTS_CACHE_KEY);
        if (rawC) {
            const c = JSON.parse(rawC);
            if (c && c.fechaLocal === today) {
                listsCache = c;
            }
        }
    } catch (_) {}
    if (!listsCache.citados) listsCache.citados = {};
}

function persistExtras() {
    try { localStorage.setItem(EXTRAS_KEY, JSON.stringify(extras)); } catch (_) {}
}

function persistListsCache() {
    try { localStorage.setItem(LISTS_CACHE_KEY, JSON.stringify(listsCache)); } catch (_) {}
}

function recomposeLists() {
    const key = selectedDepot || '_';
    citadosData = (listsCache.citados && listsCache.citados[key]) || emptyCitados();

    const ops = new Map();
    const drs = new Map();
    const add = (map, n) => {
        const clean = cleanName(n);
        if (clean.length < 2) return;
        const k = normalizeNameKey(clean);
        if (!map.has(k)) map.set(k, clean);
    };
    operatorsServer.forEach(n => add(ops, n));
    citadosData.filas.forEach(f => add(drs, f.chofer));
    extras.drivers.forEach(n => add(drs, n));

    const sortFn = (a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' });
    operatorsList = Array.from(ops.values()).sort(sortFn);
    driversList = Array.from(drs.values()).sort(sortFn);

    renderListsUI();
    updateIngresosMenuSub();
    if (currentView === 'ingresos') renderIngresos();
}

function addExtra(kind, rawName) {
    const clean = cleanName(rawName);
    if (clean.length < 2) return false;
    if (kind !== 'drivers') return false;
    const k = normalizeNameKey(clean);
    if (driversList.some(n => normalizeNameKey(n) === k)) return false;
    extras.date = getTodayKey();
    extras.drivers.push(clean);
    persistExtras();
    recomposeLists();
    return true;
}

function renderListsUI() {
    const opDatalist = document.getElementById('operatorsDatalist');
    const drDatalist = document.getElementById('driversDatalist');
    if (opDatalist) {
        opDatalist.innerHTML = operatorsList.map(op => `<option value="${escapeHtml(op)}"></option>`).join('');
    }
    if (drDatalist) {
        drDatalist.innerHTML = driversList.map(dr => `<option value="${escapeHtml(dr)}"></option>`).join('');
    }
    updateListsStatusUI();
}

function updateListsStatusUI() {
    const el = document.getElementById('lists-status-text');
    if (!el) return;
    el.textContent = listsStatus.msg;
    el.className = listsStatus.ok === false
        ? 'text-[11px] text-amber-400'
        : listsStatus.ok === true
            ? 'text-[11px] text-emerald-400'
            : 'text-[11px] text-neutral-500';
}

async function autoRegisterDriver(driverName) {
    addExtra('drivers', driverName);
}

async function fetchListas(manual) {
    const depo = selectedDepot || '';
    if (!session || sessionExpired) return;
    if (listsFetching && listsFetchingDepo === depo) return;
    if (!navigator.onLine) {
        listsStatus = { ok: false, msg: 'Sin conexión: se usa el último listado guardado', at: '' };
        updateListsStatusUI();
        return;
    }
    listsFetching = true;
    listsFetchingDepo = depo;
    try {
        const url = `${SYNC_URL}?accion=listas&token=${encodeURIComponent(SYNC_TOKEN)}&sesion=${encodeURIComponent(session.sesion)}&depo=${encodeURIComponent(depo)}`;
        const r = await fetch(url);
        const j = await r.json();
        if (j && j.version) { serverVersion = String(j.version); renderVersionText(); }
        if (j && !j.ok && j.error === 'sesion') { onSessionRejected(); return; }
        if (!j || !j.ok) throw new Error((j && j.error) || 'respuesta inválida');

        const cit = {
            filas: ((j.citados && j.citados.filas) || []).map(f => ({
                k: String(f.k || ''),
                ruta: String(f.ruta || ''), dk: String(f.dk || ''), chofer: String(f.chofer || ''),
                presente: !!f.presente, hora: String(f.hora || '').slice(0, 5),
                operador: f.operador || '', obs: f.obs || ''
            })),
            actualizado: (j.citados && j.citados.actualizado) || '',
            hoy: j.hoy || '',
            fetchedAt: Date.now()
        };
        await applyPendingPresence(cit, depo);

        const today = getTodayKey();
        if (listsCache.fechaLocal !== today) listsCache = { fechaLocal: today, citados: {} };
        listsCache.citados[depo || '_'] = cit;
        persistListsCache();

        const now = getFormattedNow().split(' ')[1].slice(0, 5);
        listsStatus = { ok: true, msg: `Actualizado a las ${now}`, at: now };
        recomposeLists();
    } catch (err) {
        listsStatus = { ok: false, msg: 'No se pudo actualizar: se usa el último listado guardado', at: '' };
    } finally {
        listsFetching = false;
        updateListsStatusUI();
        if (currentView === 'ingresos') renderIngresos();
    }
}

async function refreshListsManual() {
    listsStatus = { ok: null, msg: 'Actualizando...', at: '' };
    updateListsStatusUI();
    await fetchListas(true);
    await flushSyncQueue();
    updateSyncStatus();
}
// ===== Fin listados =====
