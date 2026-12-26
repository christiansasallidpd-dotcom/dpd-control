/* DPD Argentina · menu.js · depósito, menú y Registros del día */
(window.DPD_FILES = window.DPD_FILES || {})['menu'] = '7.1';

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
    const warnEl = document.getElementById('depot-warning');
    const modButtons = [];

    const activeCls = 'py-2.5 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center space-x-1.5 bg-red-600 border-red-500 text-white shadow-md shadow-red-950/50';
    const inactiveCls = 'py-2.5 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center space-x-1.5 bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-red-600/50';

    if (btnFdl) btnFdl.className = selectedDepot === 'DPD FDL' ? activeCls : inactiveCls;
    if (btnLomas) btnLomas.className = selectedDepot === 'DEPO LOMAS' ? activeCls : inactiveCls;

    const hasDepot = VALID_DEPOTS.includes(selectedDepot);
    if (warnEl) {
        warnEl.textContent = hasDepot
            ? `Depósito activo: ${selectedDepot}`
            : 'Debe seleccionar DPD FDL o DEPO LOMAS para habilitar los módulos.';
        warnEl.className = hasDepot
            ? 'text-[11px] text-emerald-400 font-semibold mt-1.5'
            : 'text-[11px] text-red-400 mt-1.5';
    }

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
        if (sub) sub.textContent = hasDepot ? `${VIEW_SUBTITLES['menu']} · ${selectedDepot}` : VIEW_SUBTITLES['menu'];
    }
}
function handleModuleClick(targetView) {
    if (!requirePermiso(PERMISO_DE_VISTA[targetView])) return;
    if (!VALID_DEPOTS.includes(selectedDepot)) {
        alert('Seleccione primero en qué depósito está operando: DPD FDL o DEPO LOMAS.');
        return;
    }
    navTo(targetView);
}
function openOptionsView() {
    if (!requireSession()) return;
    renderSessionUI();
    renderListsUI();
    updateSyncStatus();
    navTo('options');
}
function openRecordsView() {
    if (!requirePermiso('registros')) return;
    if (!VALID_DEPOTS.includes(selectedDepot)) {
        alert('Seleccione primero en qué depósito está operando: DPD FDL o DEPO LOMAS.');
        return;
    }
    const today = getTodayKey();
    const bucket = ensureDateBucket(today);
    const firstWithData = ['dispatch', 'returns', 'collections'].find(k => (bucket[k] || []).length > 0);
    activeRecordsModule = firstWithData || 'dispatch';
    renderRecordsView();
    navTo('records');
}
function selectRecordsModule(modKey) {
    activeRecordsModule = modKey;
    renderRecordsView();
}
function renderRecordsView() {
    renderDraftsBox();
    const today = getTodayKey();
    const bucket = ensureDateBucket(today);
    const dateLabel = document.getElementById('records-date-label');
    if (dateLabel) {
        dateLabel.textContent = `Fecha: ${today} · Depósito: ${selectedDepot || 'Sin definir'}`;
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
                <span>Dock: <strong class="text-white">${escapeHtml(String(r[6] || '').replace(/^dock\s*/i, '') || '—')}</strong></span>
                <span>Depo: <strong class="text-neutral-200">${escapeHtml(r[1] || '')}</strong></span>`;
        } else if (flow === 'returns') {
            stats = `
                <span>Paquetes: <strong class="text-red-400">${escapeHtml(r[5] || '0')}</strong></span>
                <span>Retiros: <strong class="text-red-400">${escapeHtml(r[6] || '0')}</strong></span>
                <span>Tour: <strong class="text-white">#${escapeHtml(r[4] || '')}</strong></span>
                <span>Depo: <strong class="text-neutral-200">${escapeHtml(r[1] || '')}</strong></span>`;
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

    const menuRecSub = document.getElementById('menu-records-sub');
    if (menuRecSub) {
        const totalToday = dCnt + rCnt + cCnt;
        const pend = typeof visibleDrafts === 'function' ? visibleDrafts().length : 0;
        menuRecSub.textContent = (totalToday > 0
            ? `Hoy (${today}): ${totalToday} registro${totalToday === 1 ? '' : 's'}`
            : 'Conteos del día por módulo') + (pend ? ` · ${pend} pendiente${pend === 1 ? '' : 's'} de firma` : '');
    }
}
