/* DPD Argentina · navegacion.js · navegación entre pantallas y utilidades */
(window.DPD_FILES = window.DPD_FILES || {})['navegacion'] = '8.7';

function sanitizeSlug(str) {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '')
        .trim() || 'SinDato';
}
function getDateTimeCompact(dateTimeStr) {
    const parts = String(dateTimeStr || '').trim().split(/\s+/);
    const d = (parts[0] || '').replace(/[^0-9]/g, '');
    const t = (parts[1] || '').replace(/[^0-9]/g, '');
    return `${d || '00000000'}_${t || '000000'}`;
}
// Nombre del PDF: AAAAMMDD_HHMMSS-modulo-DEPOSITO-T###-Chofer-Controlador[-Avanzado].pdf
// (el módulo va tercero porque el servidor lo usa para elegir la carpeta)
function buildPdfFileName(dateTimeStr, moduleSlug, controllerName, tourCode, driverName, depo, avanzado) {
    const dt = getDateTimeCompact(dateTimeStr);
    const partes = [dt, moduleSlug];
    if (depo) partes.push(sanitizeSlug(depo));
    const tour = String(tourCode || '').trim();
    if (/^\d{3}$/.test(tour)) partes.push('T' + tour);
    partes.push(sanitizeSlug(driverName), sanitizeSlug(controllerName));
    if (avanzado) partes.push('Avanzado');
    return partes.join('-') + '.pdf';
}
function navTo(viewId) {
    if (viewId === 'menu') viewId = menuTargetView();
    if (!confirmLeaveForm(viewId)) return;
    if (editCtx && editCtx.remote && /-mode$/.test(viewId)) { openRecordsView(); return; }   // "Volver" desde la edición de un registro ajeno
    if (editCtx && !EDIT_VIEWS.includes(viewId)) cancelEdit();
    if (viewId !== 'ingresos') stopIngresosPoll();
    if (viewId !== 'guardia') stopGuardiaPoll();
    currentView = viewId;
    const views = [
        'view-home',
        'view-login-error',
        'view-guardia',
        'view-motivos',
        'view-meli',
        'view-reac',
        'view-inventario',
        'view-busqueda',
        'view-info',
        'view-resumen',
        'view-remito-form',
        'view-valor-form',
        'view-sync-ask',
        'view-menu',
        'view-records',
        'view-options',
        'view-ingresos',
        'view-dispatch-mode',
        'view-dispatch-advanced',
        'view-dispatch-form',
        'view-returns-mode',
        'view-returns-advanced',
        'view-returns-form',
        'view-collections-form',
        'view-signature'
    ];
    views.forEach(id => document.getElementById(id).classList.add('hidden'));

    const target = document.getElementById('view-' + viewId);
    if (target) target.classList.remove('hidden');

    const btnHome = document.getElementById('btn-home');
    const subtitle = document.getElementById('header-subtitle');

    if (['home', 'login-error', 'menu', 'guardia', 'sync-ask'].includes(viewId)) {
        if (viewId === 'guardia') btnHome.classList.remove('hidden'); else btnHome.classList.add('hidden');
        subtitle.textContent = (selectedDepot && viewId !== 'home' && viewId !== 'login-error') ? `${VIEW_SUBTITLES[viewId]} · ${selectedDepot}` : VIEW_SUBTITLES[viewId];
        if (viewId === 'home') { renderHomeUI(); prepareLoginScreen(); }
        if (viewId === 'sync-ask') renderSyncAsk();
        renderSessionUI();
    } else if (viewId === 'signature') {
        btnHome.classList.remove('hidden');
        subtitle.textContent = `Firma · ${selectedDepot}`;
        resizeCanvas();
        applyEditSignature();
    } else {
        btnHome.classList.remove('hidden');
        const baseSub = VIEW_SUBTITLES[viewId] || 'Operaciones';
        subtitle.textContent = selectedDepot ? `${baseSub} · ${selectedDepot}` : baseSub;
        updateAllDateTimes();
        applyOperatorPrefill();
    }
    updateHeaderSession();
    renderBottomNav();
    if (viewId === 'menu') { cerrarModuloSheet(); renderModuloHome(); }
    if (viewId === 'ingresos') onEnterIngresos();
    if (viewId === 'guardia') onEnterGuardia();
    if (viewId === 'motivos') onEnterMotivos();
    if (viewId === 'meli') onEnterMeli();
    if (viewId === 'reac') onEnterReac();
    if (viewId === 'inventario') onEnterInventario();
    if (viewId === 'busqueda') onEnterBusqueda();
    if (viewId === 'info') onEnterInfo();
    if (viewId === 'resumen') onEnterResumen();
}
function resetAllFormsAndReturnMenu(dest) {
    editCtx = null;
    if (typeof applyRemoteEditUI === 'function') applyRemoteEditUI(false);
    editSigKeep = false;
    setEditBanners('');
    const df = document.getElementById('dispatchForm');
    const rf = document.getElementById('returnsForm');
    const cf = document.getElementById('collectionsForm');
    ['remitoForm', 'valorForm'].forEach(id => { const f = document.getElementById(id); if (f) f.reset(); });
    if (df) df.reset();
    if (rf) rf.reset();
    if (cf) cf.reset();

    collectionItems = [];
    renderCollectionsList();
    applyOperatorPrefill();
    validateDispatchForm();
    validateReturnsForm();
    validateCollectionsForm();
    if (typeof advResetTodo === 'function') advResetTodo();
    if (typeof validateRemitoForm === 'function') { validateRemitoForm(); validateValorForm(); }
    updateAllDateTimes();
    clearSignature();
    activeFlow = 'dispatch';
    navTo(dest || 'menu');
}
function getFormattedNow() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}
function updateAllDateTimes() {
    const formatted = editCtx ? editCtx.dateTime : getFormattedNow();
    const d1 = document.getElementById('controlDateTime');
    const d2 = document.getElementById('retDateTime');
    const d3 = document.getElementById('colDateTime');
    ['remitoDateTime', 'valorDateTime'].forEach(id => { const e = document.getElementById(id); if (e) e.value = formatted; });
    if (d1) d1.value = formatted;
    if (d2) d2.value = formatted;
    if (d3) d3.value = formatted;
}
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
