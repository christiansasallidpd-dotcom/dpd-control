/* DPD Argentina · guardia.js · módulo de Guardia */
(window.DPD_FILES = window.DPD_FILES || {})['guardia'] = '7.1';

function openGuardiaView() {
    if (!requirePermiso('guardia')) return;
    navTo('guardia');
}
