/* DPD Argentina · sesion.js · ingreso con operador y clave, sesión, permisos y depósito */
(window.DPD_FILES = window.DPD_FILES || {})['sesion'] = '8.7';

// ===== Acceso: operador y clave; el Tipo define depósito y permisos =====
const SESSION_KEY = 'dpd_session_v3';
const USO_KEY = 'dpd_ultima_act_v1';            // última vez que se usó la app (para cerrar sesión por inactividad)
const INACTIVIDAD_MS = 15 * 60 * 1000;
let ultimaAct = Date.now();
const LOGIN_OPS_KEY = 'dpd_login_ops_v2';
const LOGIN_TIMEOUT_MS = 20000;
const FORM_VIEWS = ['remito-form', 'valor-form', 'dispatch-form', 'dispatch-advanced', 'returns-form', 'returns-advanced', 'collections-form', 'signature', 'sync-ask'];
const CONTROLLER_FIELDS = ['controllerName', 'retControllerName', 'colControllerName', 'remitoControllerName', 'valorControllerName'];
// qué permiso pide cada pantalla de entrada del menú
const PERMISO_DE_VISTA = { 'dispatch-mode': 'despacho', 'returns-mode': 'devoluciones', 'collections-form': 'colectas', 'ingresos': 'ingresos', 'records': 'registros', 'meli': 'meli', 'motivos': 'roturas', 'reac': 'reacondicionados', 'remito-form': 'despacho', 'valor-form': 'despacho', 'inventario': 'inventario', 'busqueda': 'busqueda', 'info': 'busqueda_info', 'resumen': 'resumen' };
const MENU_PERMISOS = {
    'btn-mod-dispatch': 'despacho', 'btn-mod-ingresos': 'ingresos', 'btn-mod-returns': 'devoluciones', 'btn-mod-meli': 'meli',
    'btn-mod-remito': 'despacho', 'btn-mod-valor': 'despacho', 'btn-mod-inventario': 'inventario', 'btn-mod-busqueda': 'busqueda', 'btn-mod-info': 'busqueda_info', 'btn-mod-resumen': 'resumen',
    'btn-mod-reac': 'reacondicionados', 'btn-mod-motivos': 'roturas', 'btn-mod-collections': 'colectas', 'btn-mod-guardia': 'guardia',
    'btn-sub-dispatch-simple': 'despacho', 'btn-sub-dispatch-adv': 'despacho', 'btn-sub-returns-simple': 'devoluciones', 'btn-sub-returns-adv': 'devoluciones',
    'nav-registros': ['registros', 'guardia']
};
let session = null;            // { sesion, operador, tipo, depositos, permisos, vence }
let sessionExpired = false;    // el servidor rechazó la sesión: hay que volver a ingresar
let loginOpsList = [];         // nombres sugeridos en la pantalla de ingreso (nunca claves)
let loginBusy = false;
let homeNotice = '';

function can(permiso) {
    if (Array.isArray(permiso)) return permiso.some(can);      // basta con tener uno de la lista
    return !!(session && Array.isArray(session.permisos) && session.permisos.includes(permiso));
}

function loadSession() {
    try {
        const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
        if (s && s.sesion && s.operador && s.vence && Array.isArray(s.depositos) && s.depositos.length && Array.isArray(s.permisos)) session = s;
    } catch (_) {}
    if (session && !session.mantener) {
        let ult = 0; try { ult = Number(localStorage.getItem(USO_KEY)) || 0; } catch (_) {}
        if (ult && Date.now() - ult > INACTIVIDAD_MS) {
            session = null; homeNotice = 'Tu sesión se cerró por inactividad (15 minutos). Volvé a ingresar.';
            try { localStorage.removeItem(SESSION_KEY); localStorage.removeItem(OPERATOR_STORAGE_KEY); localStorage.removeItem(CFG_KEY); } catch (_) {}
        }
    }
    if (session) {
        try {
            const o = JSON.parse(localStorage.getItem(LOGIN_OPS_KEY) || 'null');
            if (Array.isArray(o)) loginOpsList = o;
        } catch (_) {}
        enforceDepot(); setActiveOperator(session.operador);
        setTimeout(() => { loadOperadoresSesion(); if (typeof appConfigRefrescar === 'function') appConfigRefrescar(); }, 600);
    } else {
        try { localStorage.removeItem(LOGIN_OPS_KEY); } catch (_) {}   // sin sesión no queda ningún nombre guardado
    }
    syncOperatorSuggestions();
}

function saveSession() {
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch (_) {}
}

// El depósito de trabajo sale del usuario: uno solo, o uno de los suyos si tiene varios
function enforceDepot() {
    if (!session) return;
    if (!session.depositos.includes(selectedDepot)) {
        selectedDepot = session.depositos[0];
        try { localStorage.setItem(DEPOT_STORAGE_KEY, selectedDepot); } catch (_) {}
    }
}

// Vigente: sin señal se sigue trabajando aunque haya pasado la hora; con señal manda el servidor
function sessionAlive() {
    if (!session || sessionExpired) return false;
    return Number(session.vence) > Date.now() || !navigator.onLine;
}

function menuTargetView() {
    return sessionAlive() ? 'menu' : 'home';
}

function requireSession() {
    if (sessionAlive()) return true;
    navTo('home');
    return false;
}

function requirePermiso(permiso) {
    if (!requireSession()) return false;
    if (permiso && !can(permiso)) {
        alert('Tu usuario no tiene permiso para este módulo. Consultá con el administrador.');
        return false;
    }
    return true;
}

// El servidor no aceptó la sesión (venció, baja del operador, cambio de clave)
function onSessionRejected() {
    if (sessionExpired) return;
    sessionExpired = true;
    homeNotice = 'Tu sesión venció. Volvé a ingresar con tu operador y clave. Los registros pendientes se envían al iniciar sesión.';
    updateSyncStatus();
    if (!FORM_VIEWS.includes(currentView) && currentView !== 'home' && currentView !== 'login-error') {
        navTo('home');
    }
}

function syncOperatorSuggestions() {
    const all = loginOpsList.slice();
    if (session) all.push(session.operador);
    operatorsServer = all;
    recomposeLists();
}

function fmtHora(ms) {
    const d = new Date(Number(ms));
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function applyMenuPermissions() {
    Object.keys(MENU_PERMISOS).forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('hidden', !can(MENU_PERMISOS[id]));
    });
    const admin = !!(session && session.tipo === 'Admin');
    document.querySelectorAll('#view-menu .sec').forEach(sec => {
        if (sec.classList.contains('fut')) { sec.classList.toggle('hidden', !admin); return; }
        if (sec.querySelector('.dis')) return;                       // bloque "Próximamente" de Supervisores: siempre visible
        sec.classList.toggle('hidden', !sec.querySelector('.tile:not(.hidden), .rw:not(.hidden)'));
    });
    const sw = document.getElementById('menu-depot-switch');
    if (sw) sw.classList.toggle('hidden', !(session && session.depositos.length > 1));
}

function renderSessionUI() {
    const o = document.getElementById('options-session-text');
    if (o) {
        o.textContent = session ? (session.mantener ? `Vigente hasta las ${fmtHora(session.vence)}` : 'Se cierra tras 15 minutos sin usar la app') : 'Sin sesión iniciada';
    }
    updateHeaderSession();
    applyMenuPermissions();
    renderDepotUI();
    updateSummaryCounters();
    if (typeof renderModuloHome === 'function') renderModuloHome();
    if (typeof renderBottomNav === 'function') renderBottomNav();
}

// Encabezado: operador y "Cerrar sesión" a la derecha, salvo en las pantallas de ingreso
function updateHeaderSession() {
    const visible = !!session && currentView !== 'home' && currentView !== 'login-error';
    const op = document.getElementById('header-operator');
    const nm = document.getElementById('header-operator-name');
    const lo = document.getElementById('btn-logout');
    if (nm) nm.textContent = session ? session.operador : '';
    if (op) op.classList.toggle('hidden', !visible);
    if (lo) lo.classList.toggle('hidden', !visible);
}

function renderHomeUI() {
    const n = document.getElementById('home-notice');
    if (n) {
        n.textContent = homeNotice;
        n.classList.toggle('hidden', !homeNotice);
    }
}

// ---- Pantalla de ingreso (es la pantalla inicial) ----
function prepareLoginScreen() {
    const cl = document.getElementById('loginClave');
    if (cl) { cl.value = ''; cl.type = 'password'; }
    const eye = document.getElementById('login-eye');
    if (eye) eye.className = 'fa-solid fa-eye';
    setLoginMsg('');
    setLoginBusy(false);
    loadLoginOperators();
}

// La pantalla de ingreso no muestra ni pide nombres: solo averigua la versión del servidor.
// La lista de operadores (sugerencias del campo "controlador" de los formularios) se trae recién con la sesión iniciada.
async function loadLoginOperators() {
    const st = document.getElementById('login-ops-status');
    if (st) st.textContent = '';
    if (!navigator.onLine) {
        if (st) st.textContent = 'Sin conexión: se necesita señal para ingresar.';
        return;
    }
    try {
        const r = await fetch(`${SYNC_URL}?accion=version&token=${encodeURIComponent(SYNC_TOKEN)}`);
        const j = await r.json();
        if (j && j.version) { serverVersion = String(j.version); renderVersionText(); }
    } catch (_) {}
}
async function loadOperadoresSesion() {
    if (!session || !navigator.onLine) return;
    try {
        const r = await fetch(`${SYNC_URL}?accion=operadores&token=${encodeURIComponent(SYNC_TOKEN)}&sesion=${encodeURIComponent(session.sesion)}`);
        const j = await r.json();
        if (!j || !j.ok) return;
        loginOpsList = Array.isArray(j.operadores) ? j.operadores : [];
        try { localStorage.setItem(LOGIN_OPS_KEY, JSON.stringify(loginOpsList)); } catch (_) {}
        syncOperatorSuggestions();
    } catch (_) {}
}

function setLoginMsg(text) {
    const el = document.getElementById('login-msg');
    if (el) el.textContent = text || '';
}

function setLoginBusy(busy) {
    loginBusy = busy;
    const b = document.getElementById('login-btn');
    if (b) {
        b.disabled = busy;
        b.textContent = busy ? 'Verificando...' : 'Ingresar';
        b.classList.toggle('opacity-60', busy);
    }
}

function toggleLoginClave() {
    const cl = document.getElementById('loginClave');
    const eye = document.getElementById('login-eye');
    if (!cl) return;
    const show = cl.type === 'password';
    cl.type = show ? 'text' : 'password';
    if (eye) eye.className = show ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
}

async function doLogin() {
    if (loginBusy) return;
    const opEl = document.getElementById('loginOperador');
    const clEl = document.getElementById('loginClave');
    const operador = String(opEl ? opEl.value : '').replace(/\s+/g, ' ').trim();
    const clave = String(clEl ? clEl.value : '').trim();
    if (!operador || !clave) { setLoginMsg('Ingresá tu operador y tu clave.'); return; }
    if (!navigator.onLine) { showLoginError('red'); return; }
    setLoginMsg('');
    setLoginBusy(true);
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), LOGIN_TIMEOUT_MS) : null;
    try {
        const r = await fetch(SYNC_URL, {
            method: 'POST',
            body: JSON.stringify({ token: SYNC_TOKEN, tipo: 'login', operador, clave }),
            signal: ctl ? ctl.signal : undefined
        });
        let j = null;
        try { j = JSON.parse(await r.text()); } catch (_) {}
        if (!j) { showLoginError('red'); return; }
        if (!j.ok) { showLoginError(j.error || 'error', j); return; }

        const prev = activeOperator;
        session = {
            sesion: String(j.sesion),
            operador: String(j.operador || operador),
            tipo: String(j.tipo || ''),
            depositos: (Array.isArray(j.depositos) ? j.depositos : []).filter(d => VALID_DEPOTS.includes(d)),
            permisos: Array.isArray(j.permisos) ? j.permisos.map(String) : [],
            vence: Number(j.vence) || (Date.now() + 12 * 3600000),
            mantener: !!(document.getElementById('loginMantener') || {}).checked
        };
        if (!session.depositos.length) { session = null; showLoginError('sindepo'); return; }
        sessionExpired = false;
        homeNotice = '';
        if (typeof clearRemoteState === 'function') clearRemoteState();
        marcarActividad(true);
        saveSession();
        if (opEl) opEl.value = '';
        if (clEl) clEl.value = '';
        const mk = document.getElementById('loginMantener'); if (mk) mk.checked = false;
        if (!editCtx && prev && prev !== session.operador) {
            CONTROLLER_FIELDS.forEach(id => {
                const el = document.getElementById(id);
                if (el && el.value.trim() === prev) el.value = '';
            });
        }
        enforceDepot();
        setActiveOperator(session.operador);
        syncOperatorSuggestions();
        loadOperadoresSesion(); if (typeof appConfigRefrescar === 'function') appConfigRefrescar();
        renderDepotUI();
        navTo('menu');
        flushSyncQueue(true);
        fetchListas(false);
    } catch (_) {
        showLoginError('red');
    } finally {
        if (timer) clearTimeout(timer);
        setLoginBusy(false);
    }
}

function showLoginError(code, j) {
    const MSG = {
        credenciales: 'Has introducido un usuario o clave incorrecta. Consulta tu usuario y contraseña asignado con el administrador o intenta nuevamente.',
        bloqueado: `Demasiados intentos fallidos: tu usuario quedó bloqueado por ${(j && j.minutos) || 10} minutos. Consultá con el administrador o intentá más tarde.`,
        sindepo: 'Tu usuario no tiene un depósito asignado. Consultá con el administrador.',
        sinpermisos: 'Tu usuario no tiene permisos asignados. Consultá con el administrador.',
        red: 'No se pudo conectar con el servidor. Revisa la señal e intenta nuevamente.',
        token: 'La aplicación está desactualizada. Cerrá y volvé a abrirla, o consulta con el administrador.'
    };
    const el = document.getElementById('login-error-text');
    if (el) el.textContent = MSG[code] || `No se pudo iniciar sesión (${code}). Intentá nuevamente o consultá con el administrador.`;
    navTo('login-error');
}

// "Reintentar": vuelve a la pantalla de ingreso conservando el operador y vaciando la clave
function retryLogin() {
    navTo('home');
    const cl = document.getElementById('loginClave');
    if (cl) cl.focus();
}

// El Admin con dos depósitos cambia de depósito desde el menú
function switchDepot(depotName) {
    if (!session || !session.depositos.includes(depotName)) return;
    selectDepot(depotName);
    renderSessionUI();
    updateIngresosMenuSub();
}

async function logout() {
    let pend = 0;
    try { pend = (await qAll()).length; } catch (_) {}
    const extra = pend ? `\n\nHay ${pend} envío${pend === 1 ? '' : 's'} pendiente${pend === 1 ? '' : 's'}: se enviarán cuando alguien inicie sesión con conexión.` : '';
    if (!confirm('¿Cerrar sesión?' + extra)) return;
    cerrarSesionLocal('');
}
function cerrarSesionLocal(aviso) {
    if (typeof saveDraftNow === 'function') { saveDraftNow(); parkForm(); }
    session = null;
    sessionExpired = false;
    homeNotice = aviso || '';
    if (typeof clearRemoteState === 'function') clearRemoteState();
    try {
        localStorage.removeItem(SESSION_KEY);
        localStorage.removeItem(OPERATOR_STORAGE_KEY);
        localStorage.removeItem(LOGIN_OPS_KEY);
        localStorage.removeItem(CFG_KEY);
    } catch (_) {}
    loginOpsList = []; cfgPuede = false;
    activeOperator = '';
    if (!editCtx) {
        CONTROLLER_FIELDS.forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
        validateDispatchForm(); validateReturnsForm(); validateCollectionsForm();
    }
    renderSessionUI();
    updateSyncStatus();
    navTo('home');
}

// ----- cierre por inactividad (solo si no se tildó "Mantener sesión iniciada") -----
function marcarActividad(forzar) {
    const ahora = Date.now();
    if (!forzar && ahora - ultimaAct < 10000) return;
    ultimaAct = ahora;
    try { localStorage.setItem(USO_KEY, String(ahora)); } catch (_) {}
}
function revisarInactividad() {
    if (!session || session.mantener) return;
    let ult = ultimaAct; try { ult = Math.max(ult, Number(localStorage.getItem(USO_KEY)) || 0); } catch (_) {}
    if (Date.now() - ult <= INACTIVIDAD_MS) return;
    cerrarSesionLocal('Tu sesión se cerró por inactividad (15 minutos). Volvé a ingresar. Lo que estabas cargando quedó guardado como borrador.');
}
['touchstart', 'click', 'keydown', 'input', 'scroll'].forEach(ev => document.addEventListener(ev, () => marcarActividad(false), { passive: true, capture: true }));
document.addEventListener('visibilitychange', () => { if (!document.hidden) revisarInactividad(); });
setInterval(revisarInactividad, 30000);
// ===== Fin acceso =====
