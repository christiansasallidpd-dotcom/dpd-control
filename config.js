/* DPD Argentina · config.js · Configuración general guardada en el servidor (la cambian Líder y Admin) */
(window.DPD_FILES = window.DPD_FILES || {})['config'] = '1.0';

const CFG_KEY = 'dpd_config_v1';
const CFG_DEFECTO = { meli_foto_obligatoria: 'si' };
let appConfig = (() => { try { return Object.assign({}, CFG_DEFECTO, JSON.parse(localStorage.getItem(CFG_KEY) || '{}').config || {}); } catch (_) { return Object.assign({}, CFG_DEFECTO); } })();
let cfgPuede = (() => { try { return !!JSON.parse(localStorage.getItem(CFG_KEY) || '{}').puede; } catch (_) { return false; } })();

function appConfigGet(k) { return appConfig[k] != null ? appConfig[k] : CFG_DEFECTO[k]; }
function puedeConfigurar() { return !!session && (cfgPuede || ['Admin', 'Lider', 'Líder'].includes(session.tipo) || (typeof can === 'function' && can('configurar'))); }

async function appConfigRefrescar() {
    if (!session || !navigator.onLine) { renderConfigCard(); return; }
    try {
        const r = await fetch(`${SYNC_URL}?accion=config&token=${encodeURIComponent(SYNC_TOKEN)}&sesion=${encodeURIComponent(session.sesion)}`);
        const j = await r.json();
        if (j && j.ok && j.config) {
            appConfig = Object.assign({}, CFG_DEFECTO, j.config); cfgPuede = !!j.puedeConfigurar;
            try { localStorage.setItem(CFG_KEY, JSON.stringify({ config: appConfig, puede: cfgPuede })); } catch (_) {}
        }
    } catch (_) {}
    renderConfigCard();
}
async function appConfigGuardar(clave, valor) {
    if (!session) return false;
    if (!navigator.onLine) { toast('Sin conexión: este cambio necesita señal.'); renderConfigCard(); return false; }
    try {
        const r = await fetch(SYNC_URL, { method: 'POST', body: JSON.stringify({ token: SYNC_TOKEN, sesion: session.sesion, tipo: 'config', clave, valor }) });
        const j = JSON.parse(await r.text());
        if (j && j.ok) {
            appConfig = Object.assign({}, CFG_DEFECTO, j.config);
            try { localStorage.setItem(CFG_KEY, JSON.stringify({ config: appConfig, puede: true })); } catch (_) {}
            toast('Configuración guardada para todos.');
            renderConfigCard();
            return true;
        }
        toast(j && j.error === 'permiso' ? 'Tu usuario no puede cambiar la configuración.' : 'No se pudo guardar. Probá de nuevo.');
    } catch (_) { toast('No se pudo guardar. Revisá la señal.'); }
    renderConfigCard();
    return false;
}
function renderConfigCard() {
    const box = document.getElementById('cfg-card'); if (!box) return;
    box.classList.toggle('hidden', !puedeConfigurar());
    const sw = document.getElementById('cfg-meli-foto'); if (sw) sw.checked = appConfigGet('meli_foto_obligatoria') !== 'no';
}
