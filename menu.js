/* DPD Argentina · menu.js · depósito, menú y Registros del día */
(window.DPD_FILES = window.DPD_FILES || {})['menu'] = '8.3';

function loadPersistedDepot() {
    try {
        const saved = localStorage.getItem(DEPOT_STORAGE_KEY);
        if (saved && VALID_DEPOTS.includes(saved)) {
            selectedDepot = saved;
        }
    } catch (_) {}
    renderDepotUI();
}
function selectDepot(depotName) {
    if (!VALID_DEPOTS.includes(depotName)) return;
    if (session && !session.depositos.includes(depotName)) return;
    selectedDepot = depotName;
    try {
        localStorage.setItem(DEPOT_STORAGE_KEY, depotName);
    } catch (_) {}
    renderDepotUI();
    recomposeLists();
    fetchListas(false);
}
function setActiveOperator(name) {
    const clean = String(name || '').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    activeOperator = clean;
    try {
        localStorage.setItem(OPERATOR_STORAGE_KEY, activeOperator);
    } catch (_) {}
    applyOperatorPrefill();
}
function applyOperatorPrefill() {
    if (!activeOperator) return;
    const dCtrl = document.getElementById('controllerName');
    const rCtrl = document.getElementById('retControllerName');
    const cCtrl = document.getElementById('colControllerName');
    if (dCtrl && !dCtrl.value.trim()) dCtrl.value = activeOperator;
    if (rCtrl && !rCtrl.value.trim()) rCtrl.value = activeOperator;
    if (cCtrl && !cCtrl.value.trim()) cCtrl.value = activeOperator;
    validateDispatchForm();
    validateReturnsForm();
    validateCollectionsForm();
}
function renderDepotUI() {
    const btnFdl = document.getElementById('btn-depo-fdl');
    const btnLomas = document.getElementById('btn-depo-lomas');
    const modButtons = [];

    const activeCls = 'py-2.5 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center space-x-1.5 bg-red-600 border-red-500 text-white shadow-md shadow-red-950/50';
    const inactiveCls = 'py-2.5 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center space-x-1.5 bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-red-600/50';

    if (btnFdl) btnFdl.className = selectedDepot === 'DPD FDL' ? activeCls : inactiveCls;
    if (btnLomas) btnLomas.className = selectedDepot === 'DEPO LOMAS' ? activeCls : inactiveCls;

    const hasDepot = VALID_DEPOTS.includes(selectedDepot);
    modButtons.forEach(btn => {
        if (!btn) return;
        if (hasDepot) {
            btn.classList.remove('opacity-50', 'cursor-not-allowed');
        } else {
            btn.classList.add('opacity-50', 'cursor-not-allowed');
        }
    });

    if (currentView === 'menu') {
        const sub = document.getElementById('header-subtitle');
        if (sub) sub.textContent = VIEW_SUBTITLES['menu'];
    }
}
function handleModuleClick(targetView) {
    if (!requirePermiso(PERMISO_DE_VISTA[targetView])) return;
    if (!VALID_DEPOTS.includes(selectedDepot)) {
        alert('Tu usuario no tiene un depósito asignado. Consultá con el administrador.');
        return;
    }
    if (targetView === 'dispatch-mode') return abrirControl('dispatch', true);     // un solo control de despacho (con paquetes escaneados)
    if (targetView === 'returns-mode') return abrirControl('returns', true);
    if (targetView === 'remito-form') return abrirControl('remito', true);
    if (targetView === 'valor-form') return abrirControl('valor', true);
    navTo(targetView);
}
function openOptionsView() {
    if (!requireSession()) return;
    renderSessionUI();
    renderListsUI();
    updateSyncStatus();
    if (typeof renderConfigCard === 'function') { renderConfigCard(); appConfigRefrescar(); }
    navTo('options');
}
function openRecordsView() {
    if (!requirePermiso(['registros', 'guardia'])) return;
    if (!VALID_DEPOTS.includes(selectedDepot)) {
        alert('Tu usuario no tiene un depósito asignado. Consultá con el administrador.');
        return;
    }
    const today = getTodayKey();
    const bucket = ensureDateBucket(today);
    const firstWithData = ['dispatch', 'returns', 'collections'].find(k => (bucket[k] || []).length > 0);
    activeRecordsModule = firstWithData || 'dispatch';
    recordsPanel = 'registros';
    resolverModulo();
    renderRecordsView();
    navTo('records');
    if (moduloActual === 'guardia' && typeof guaRefrescar === 'function') {
        if (!gua.cargado || gua.depo !== selectedDepot) guaCargarCache();
        renderRecordsSummary();
        if (navigator.onLine) guaRefrescar(true);
    }
    if (can('registros')) loadRecordsPanel(false);
}
function selectRecordsModule(modKey) {
    activeRecordsModule = modKey;
    renderRecordsView();
    loadRecordsPanel(false);
}
function renderRecordsView() {
    // La lista de controles con PDF (y su edición) es de Operaciones; el resumen cambia según el módulo
    const verLista = can('registros') && (moduloActual === 'operaciones' || !moduloActual);
    const rc = document.getElementById('records-controls');
    if (rc) rc.classList.toggle('hidden', !verLista);
    if (typeof renderRecordsSummary === 'function') renderRecordsSummary();
    const dl = document.getElementById('records-date-label');
    if (dl) dl.textContent = `Fecha: ${getTodayKey()}`;
    if (!verLista) return;
    renderDraftsBox();
    renderRecordsExtras();
    const today = getTodayKey();
    const bucket = ensureDateBucket(today);
    const dateLabel = document.getElementById('records-date-label');
    if (dateLabel) {
        dateLabel.textContent = `Fecha: ${today}`;
    }

    const counts = {
        dispatch: (bucket.dispatch || []).length,
        returns: (bucket.returns || []).length,
        collections: (bucket.collections || []).length
    };

    ['dispatch', 'returns', 'collections'].forEach(k => {
        const cntEl = document.getElementById(`rec-cnt-${k}`);
        if (cntEl) cntEl.textContent = `${counts[k]} hoy`;

        const tabEl = document.getElementById(`rec-tab-${k}`);
        if (tabEl) {
            const isSelected = activeRecordsModule === k;
            const hasItems = counts[k] > 0;
            tabEl.className = isSelected
                ? 'py-2.5 px-2 rounded-xl border text-xs font-bold transition text-center bg-red-600 border-red-500 text-white'
                : hasItems
                    ? 'py-2.5 px-2 rounded-xl border text-xs font-bold transition text-center bg-neutral-900 border-red-600/40 text-white hover:bg-neutral-800'
                    : 'py-2.5 px-2 rounded-xl border text-xs font-bold transition text-center bg-neutral-950 border-neutral-800 text-neutral-500';
        }
    });

    const container = document.getElementById('records-list-container');
    if (!container) return;

    const rows = bucket[activeRecordsModule] || [];
    if (rows.length === 0) {
        container.innerHTML = `
            <div class="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center text-xs text-neutral-400">
                No hay registros de hoy (${today}) en <strong class="text-white">${escapeHtml(MODULE_CONFIG[activeRecordsModule].label)}</strong>.
            </div>
        `;
        return;
    }

    const flow = activeRecordsModule;
    container.innerHTML = rows.map((r, idx) => {
        const obsCol = flow === 'dispatch' ? 9 : flow === 'returns' ? 7 : 9;
        const edited = String(r[obsCol] || '').includes('[EDITADO]');
        let stats = '';
        if (flow === 'dispatch') {
            stats = `
                <span>Paquetes: <strong class="text-red-400">${escapeHtml(r[8] || '0')}</strong></span>
                <span>Paradas: <strong class="text-red-400">${escapeHtml(r[7] || '0')}</strong></span>
                <span>Tour: <strong class="text-white">${escapeHtml(r[5] || '')}</strong></span>
                <span>Dock: <strong class="text-white">${escapeHtml(String(r[6] || '').replace(/^dock\s*/i, '') || '—')}</strong></span>`;
        } else if (flow === 'returns') {
            stats = `
                <span>Paquetes: <strong class="text-red-400">${escapeHtml(r[5] || '0')}</strong></span>
                <span>Retiros: <strong class="text-red-400">${escapeHtml(r[6] || '0')}</strong></span>
                <span>Tour: <strong class="text-white">#${escapeHtml(r[4] || '')}</strong></span>`;
        } else {
            stats = `
                <span>Sellers: <strong class="text-white">${escapeHtml(r[4] || '0')}</strong></span>
                <span>Esc: <strong class="text-neutral-200">${escapeHtml(r[5] || '0')}</strong></span>
                <span>Ctrl: <strong class="text-red-400">${escapeHtml(r[6] || '0')}</strong></span>
                <span>Dif: <strong class="text-white">${escapeHtml(r[7] || '0')}</strong></span>`;
        }
        return `
            <div class="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 text-xs space-y-1">
                <div class="flex items-center justify-between">
                    <span class="font-bold text-white text-sm">#${idx + 1} · ${escapeHtml(r[3] || '')}${edited ? ' <span class="ml-1 text-[10px] font-bold text-amber-400 border border-amber-500/40 rounded px-1.5 py-0.5">EDITADO</span>' : ''}</span>
                    <span class="text-[11px] font-mono text-neutral-400">${escapeHtml((r[0] || '').split(' ')[1] || '')}</span>
                </div>
                <div class="flex flex-wrap gap-3 text-neutral-300 pt-0.5">${stats}</div>
                ${flow === 'dispatch' ? syncRowHtml(r, idx) : ''}
                <div class="flex gap-2 pt-2">
                    <button type="button" onclick="previewRecordPdf('${flow}', ${idx})" class="flex-1 py-2 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-white text-xs font-semibold rounded-lg transition flex items-center justify-center space-x-1.5">
                        <i class="fa-solid fa-file-pdf text-red-500"></i><span>Ver PDF</span>
                    </button>
                    <button type="button" onclick="startEditRecord('${flow}', ${idx})" class="flex-1 py-2 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-white text-xs font-semibold rounded-lg transition flex items-center justify-center space-x-1.5">
                        <i class="fa-solid fa-pen text-red-500"></i><span>Editar</span>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}
function updateSummaryCounters() {
    const today = getTodayKey();
    const bucket = ensureDateBucket(today);
    const dCnt = (bucket.dispatch || []).length;
    const rCnt = (bucket.returns || []).length;
    const cCnt = (bucket.collections || []).length;

    const pend = typeof visibleDrafts === 'function' ? visibleDrafts().length : 0;
    const badge = document.getElementById('nav-reg-badge');
    if (badge) { badge.textContent = pend; badge.title = `${pend} pendiente${pend === 1 ? '' : 's'} de firma`; badge.classList.toggle('hidden', !pend); }
    if (typeof renderMenuStats === 'function') renderMenuStats();
}

// ===== v8: módulos generales (Operaciones, Guardia, Supervisores), inicio por módulo y barra inferior =====
const MODULO_KEY = 'dpd_modulo_v1';
const OPS_PERMISOS = ['despacho', 'devoluciones', 'colectas', 'ingresos', 'meli', 'reacondicionados', 'roturas', 'inventario', 'busqueda', 'busqueda_info'];
const MODULOS = {
    operaciones: { label: 'Operaciones', icon: 'fa-gauge' },
    guardia: { label: 'Guardia', icon: 'fa-shield-halved' },
    supervisores: { label: 'Supervisores', icon: 'fa-user-tie' }
};
let moduloActual = '';
let guaInicioTs = 0;

// Cada usuario ve solo los módulos que sus permisos habilitan; el selector aparece si tiene más de uno
function modulosDisponibles() {
    const r = [];
    if (!session) return r;
    if (can(OPS_PERMISOS)) r.push('operaciones');
    if (can('guardia')) r.push('guardia');
    if (session.tipo === 'Admin' || can('auditoria')) r.push('supervisores');
    return r;
}
function resolverModulo() {
    const disp = modulosDisponibles();
    if (!disp.length) { moduloActual = ''; return ''; }
    if (!disp.includes(moduloActual)) {
        let guardado = '';
        try { guardado = localStorage.getItem(MODULO_KEY) || ''; } catch (_) {}
        moduloActual = disp.includes(guardado) ? guardado : disp[0];
    }
    return moduloActual;
}
function setModulo(m) {
    if (!modulosDisponibles().includes(m)) return;
    moduloActual = m;
    try { localStorage.setItem(MODULO_KEY, m); } catch (_) {}
    cerrarModuloSheet();
    renderModuloHome();
}
function cerrarModuloSheet() {
    const sh = document.getElementById('menu-mod-sheet');
    if (sh) sh.classList.add('hidden');
}
function toggleModuloSheet() {
    if (modulosDisponibles().length < 2) return;
    const sh = document.getElementById('menu-mod-sheet');
    if (sh) sh.classList.toggle('hidden');
}
function renderModuloHome() {
    if (!session) return;
    const m = resolverModulo();
    const disp = modulosDisponibles();
    const hero = document.getElementById('menu-hero-depot');
    if (hero) hero.textContent = selectedDepot || '';
    const nm = document.getElementById('menu-mod-name');
    if (nm) nm.textContent = m ? MODULOS[m].label : 'Sin módulos';
    const chip = document.getElementById('menu-mod-chip');
    const caret = document.getElementById('menu-mod-caret');
    const multi = disp.length > 1;
    if (chip) chip.classList.toggle('solo', !multi);
    if (caret) caret.classList.toggle('hidden', !multi);
    const sh = document.getElementById('menu-mod-sheet');
    if (sh) {
        sh.innerHTML = '<b>Cambiar de módulo</b>' + disp.map(k =>
            `<button type="button" class="${k === m ? 'on' : ''}" onclick="setModulo('${k}')"><i class="fa-solid ${MODULOS[k].icon}"></i>${MODULOS[k].label}</button>`).join('');
        if (!multi) sh.classList.add('hidden');
    }
    ['operaciones', 'guardia', 'supervisores'].forEach(k => {
        const c = document.getElementById('mh-' + k);
        if (c) c.classList.toggle('hidden', k !== m);
    });
    if (m === 'guardia' && (!gua.cargado || gua.depo !== selectedDepot) && typeof guaCargarCache === 'function') guaCargarCache();
    // al entrar a Guardia se trae la lista para mostrar el resumen (como mucho una vez por minuto)
    if (m === 'guardia' && currentView === 'menu' && navigator.onLine && Date.now() - guaInicioTs > 60000 && typeof guaRefrescar === 'function') {
        guaInicioTs = Date.now();
        try { guaRefrescar(true); } catch (_) {}
    }
    renderMenuStats();
}
function renderMenuStats() {
    const box = document.getElementById('menu-stats');
    if (!box || !session) return;
    const m = moduloActual;
    box.classList.toggle('hidden', m === 'supervisores' || !m);
    const hr = document.getElementById('menu-hero'); if (hr) hr.classList.toggle('corto', m === 'supervisores' || !m);
    const set = (i, n, l, warn) => {
        const b = document.getElementById('st-' + i), t = document.getElementById('st-' + i + 'l'), bx = document.getElementById('st-' + i + 'box');
        if (b) b.textContent = n; if (t) t.textContent = l;
        if (bx) bx.classList.toggle('warn', !!warn);
    };
    const pend = typeof syncPendingCount === 'number' ? syncPendingCount : 0;
    const drafts = typeof visibleDrafts === 'function' ? visibleDrafts().length : 0;
    // Controles en espera de firma: solo aplican a Operaciones (despacho, devoluciones, colectas)
    const b1 = document.getElementById('st-1box');
    if (b1) b1.classList.toggle('hidden', !(m === 'operaciones' && can('registros')));
    set(1, drafts, drafts === 1 ? 'Control en espera' : 'Controles en espera', drafts > 0);
    set(2, pend, pend === 1 ? 'Envío pendiente' : 'Envíos pendientes', pend > 0);
}

// Barra inferior: solo en las pantallas de inicio (no tapa los formularios con botones fijos)
const NAV_VIEWS = ['menu', 'dispatch-mode', 'returns-mode', 'records', 'options'];
function renderBottomNav() {
    const on = !!session && NAV_VIEWS.includes(currentView);
    document.body.classList.toggle('con-nav', on);
    const act = currentView === 'records' ? 'nav-registros' : currentView === 'options' ? 'nav-opciones' : 'nav-inicio';
    ['nav-inicio', 'nav-registros', 'nav-opciones'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('on', id === act);
    });
}
