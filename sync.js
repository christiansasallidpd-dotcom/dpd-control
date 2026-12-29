/* DPD Argentina · sync.js · cola de envío a Google (planillas y PDF) */
(window.DPD_FILES = window.DPD_FILES || {})['sync'] = '8.2';

// ===== Sincronización automática con Google Drive (Apps Script) =====
const SYNC_URL   = 'https://script.google.com/macros/s/AKfycbxXzIJIz-47bLdPRukZzLK4RSLuSp5JBzi8nShjHr7PHk14kTYZYMR7aFSLKHGj-dzu/exec';
const SYNC_TOKEN = 'DH9bVxVTzKqSPlovoCd5sM1oMEn1Mn0p';

function qdb() {
    return new Promise((res, rej) => {
        const r = indexedDB.open('dpd_sync_queue', 2);
        r.onupgradeneeded = () => {
            const db = r.result;
            if (!db.objectStoreNames.contains('q')) db.createObjectStore('q', { keyPath: 'id' });
            if (!db.objectStoreNames.contains('recs')) db.createObjectStore('recs', { keyPath: 'id' });
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
    });
}
async function idbPut(store, item) {
    const db = await qdb();
    return new Promise((res, rej) => {
        const tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).put(item);
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
    });
}
async function idbDel(store, id) {
    const db = await qdb();
    return new Promise((res, rej) => {
        const tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).delete(id);
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
    });
}
async function idbGet(store, id) {
    const db = await qdb();
    return new Promise((res, rej) => {
        const rq = db.transaction(store).objectStore(store).get(id);
        rq.onsuccess = () => res(rq.result || null);
        rq.onerror = () => rej(rq.error);
    });
}
async function idbAll(store) {
    const db = await qdb();
    return new Promise((res, rej) => {
        const rq = db.transaction(store).objectStore(store).getAll();
        rq.onsuccess = () => res(rq.result || []);
        rq.onerror = () => rej(rq.error);
    });
}
// Actualiza un ítem de la cola dentro de una sola transacción.
// fn(actual) devuelve: 'delete' para borrarlo, un objeto para guardarlo, o null para no tocar nada.
async function qUpdate(id, fn) {
    const db = await qdb();
    return new Promise((res, rej) => {
        const tx = db.transaction('q', 'readwrite');
        const st = tx.objectStore('q');
        const g = st.get(id);
        g.onsuccess = () => {
            const out = fn(g.result || null);
            if (out === 'delete') st.delete(id);
            else if (out) st.put(out);
        };
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
    });
}
const qPut = item => idbPut('q', item);
const qDel = id => idbDel('q', id);
const qAll = () => idbAll('q');

function blobToBase64(blob) {
    return new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result.split(',')[1]);
        fr.onerror = rej;
        fr.readAsDataURL(blob);
    });
}

let lastSyncOk = '';
async function syncEnqueue(id, payload) {
    try { await qPut({ id, payload, fails: 0, nextTry: 0, ver: Date.now() + '-' + Math.random().toString(36).slice(2) }); } catch (_) {}
    updateSyncStatus();
    flushSyncQueue();
}

let syncFlushing = false;
let syncAgain = false;
let syncForce = false;
let SYNC_TIMEOUT_MS = 45000;

// Espera entre reintentos de un ítem con error: 30 s, 1 min, 2 min... hasta 30 min
function syncBackoff(fails) {
    return Math.min(30 * 60000, 30000 * Math.pow(2, Math.max(0, fails - 1)));
}

async function flushSyncQueue(force) {
    if (!navigator.onLine) return;
    if (!session || sessionExpired) { updateSyncStatus(); return; }   // los envíos esperan a que alguien inicie sesión
    if (syncFlushing) { syncAgain = true; if (force === true) syncForce = true; return; }
    syncFlushing = true;
    if (force === true) syncForce = true;
    try {
        do {
            syncAgain = false;
            await flushPass();
        } while (syncAgain);
    } finally {
        syncFlushing = false;
        syncForce = false;
        updateSyncStatus();
        if (typeof onSyncQueueChanged === 'function') onSyncQueueChanged();
    }
}

// Registra un fallo sin pisar una versión más nueva del mismo registro
async function syncFail(it, msg) {
    try {
        await qUpdate(it.id, cur => {
            if (!cur) return null;
            if (cur.ver !== it.ver) { syncAgain = true; return null; }
            cur.fails = (cur.fails || 0) + 1;
            cur.lastError = String(msg).slice(0, 200);
            cur.nextTry = Date.now() + syncBackoff(cur.fails);
            return cur;
        });
    } catch (_) {}
}

async function flushPass() {
    for (const it of await qAll()) {
        if (!syncForce && it.nextTry && it.nextTry > Date.now()) continue;
        let ctl = null, timer = null;
        try {
            ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            if (ctl) timer = setTimeout(() => ctl.abort(), SYNC_TIMEOUT_MS);
            const r = await fetch(SYNC_URL, {
                method: 'POST',
                body: JSON.stringify({ token: SYNC_TOKEN, sesion: session ? session.sesion : '', ...it.payload }),
                signal: ctl ? ctl.signal : undefined
            });
            const txt = await r.text();
            let j = null;
            try { j = JSON.parse(txt); } catch (_) {}
            if (!j) { await syncFail(it, `Respuesta inválida del servidor (HTTP ${r.status})`); continue; }
            if (!j.ok && j.error === 'sesion') { onSessionRejected(); return; }   // se reanuda al volver a ingresar
            if (!j.ok) { await syncFail(it, String(j.error || 'error')); continue; }
            // Si el registro se volvió a editar mientras se enviaba, se conserva la versión nueva
            await qUpdate(it.id, cur => {
                if (cur && cur.ver !== it.ver) { syncAgain = true; return null; }
                return 'delete';
            });
            lastSyncOk = getFormattedNow().split(' ')[1].slice(0, 5);
        } catch (err) {
            if (err && err.name === 'AbortError') {
                // Un registro que no responde no frena a los demás
                await syncFail(it, 'El servidor tardó más de 45 s en responder');
                continue;
            }
            return;   // sin conexión: se reintenta cuando vuelva
        } finally {
            if (timer) clearTimeout(timer);
        }
    }
}
window.addEventListener('online', () => { flushSyncQueue(); fetchListas(false); });
window.addEventListener('load', () => flushSyncQueue());
setInterval(() => flushSyncQueue(), 60000);

const APP_VERSION = 'v8.2 · 28/12/2026';
let serverVersion = '';
function renderVersionText() {
    const el = document.getElementById('version-text');
    if (el) el.textContent = `App ${APP_VERSION} · Script ${serverVersion || 'sin verificar (se muestra al conectarse)'}`;
}

function syncItemLabel(it) {
    const pl = it.payload || {};
    if (pl.tipo === 'pdf') return 'PDF · ' + String(pl.nombre || '').replace(/^\d{8}_\d{6}-/, '').replace(/\.pdf$/i, '');
    if (pl.tipo === 'row') return 'Registro · ' + String((pl.row && pl.row[3]) || '') + ' (' + String(pl.modulo || '') + ')';
    if (pl.tipo === 'ingreso') return (typeof pl.presente === 'boolean' ? (pl.presente ? 'Presente' : 'Ausente') : 'Observación') + ' · ' + String(pl.chofer || pl.ruta || '');
    if (pl.tipo === 'reg') return `Registro · ${String(pl.codigo || pl.paquete || '')} (${pl.modulo === 'motivos' ? 'motivos de retorno' : (pl.modulo === 'meli' ? 'devoluciones MELI' : (pl.modulo === 'reac' ? 'reacondicionados' : String(pl.modulo || '')))})`;
    if (pl.tipo === 'foto') return `Foto ${pl.n || ''} · ${String(pl.codigo || '')}`;
    if (pl.tipo === 'guardia') {
        const nom = { ingreso: 'Ingreso', egreso: 'Egreso', datos: 'Datos', anular: 'Anular visita', reabrir: 'Deshacer egreso', agregar: 'Agregar chofer' }[pl.op] || 'Guardia';
        return `Guardia · ${nom} · ${String(pl.chofer || '')}`;
    }
    return String(it.id);
}

function syncErrorText(e) {
    const m = String(e || '');
    if (m === 'ocupado') return 'Servidor ocupado, reintenta solo';
    if (m === 'token') return 'La app está desactualizada (token)';
    if (m === 'sesion') return 'Sesión vencida: volvé a iniciar sesión';
    if (m === 'permiso') return 'Tu usuario no tiene permiso para guardar este registro';
    if (m === 'depo') return 'Tu usuario no puede guardar en ese depósito';
    if (m === 'abierta') return 'Ese chofer ya figuraba en playa: descartá este envío';
    if (m === 'anulada') return 'La visita ya estaba anulada: descartá este envío';
    if (m === 'nofila') return 'No se encontró la visita en la planilla (reintenta)';
    return m;
}

function renderSyncPending(pending) {
    const box = document.getElementById('sync-pending-list');
    if (!box) return;
    if (!pending.length) { box.innerHTML = ''; return; }
    box.innerHTML = pending.map(it => {
        const err = it.lastError ? `<div class="text-[10px] text-amber-400 break-words">Error: ${escapeHtml(syncErrorText(it.lastError))} · intentos: ${it.fails || 0}</div>` : '<div class="text-[10px] text-neutral-500">Esperando para enviar</div>';
        const id = `decodeURIComponent('${encodeURIComponent(String(it.id)).replace(/'/g, '%27')}')`;
        return `<div class="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-1.5">
            <div class="text-[11px] text-white font-semibold break-words">${escapeHtml(syncItemLabel(it))}</div>
            ${err}
            <div class="flex gap-2">
                <button type="button" onclick="syncRetryItem(${id})" class="flex-1 py-1.5 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-[11px] font-semibold text-white rounded-lg">Reintentar</button>
                <button type="button" onclick="syncDiscardItem(${id})" class="flex-1 py-1.5 bg-neutral-900 hover:bg-neutral-800 border border-red-900/60 text-[11px] font-semibold text-red-400 rounded-lg">Descartar</button>
            </div>
        </div>`;
    }).join('');
}

async function syncRetryItem(id) {
    try { await qUpdate(id, cur => cur ? Object.assign(cur, { nextTry: 0 }) : null); } catch (_) {}
    flushSyncQueue(true);
}

async function syncDiscardItem(id) {
    if (!confirm('¿Descartar este envío? El registro queda guardado en este celular, pero no se subirá a Drive ni a la planilla.')) return;
    try { await qDel(id); } catch (_) {}
    updateSyncStatus();
}

let syncPendingCount = 0;
async function updateSyncStatus() {
    let pending = [];
    try { pending = await qAll(); } catch (_) {}
    syncPendingCount = pending.length;
    if (typeof renderMenuStats === 'function') renderMenuStats();
    const pill = document.getElementById('sync-pill');
    if (pill) {
        if (pending.length > 0) {
            pill.textContent = `⟳ ${pending.length}`;
            pill.title = `${pending.length} envío${pending.length === 1 ? '' : 's'} pendiente${pending.length === 1 ? '' : 's'} de subir a la nube`;
            pill.classList.remove('hidden');
        } else {
            pill.classList.add('hidden');
        }
    }
    const el = document.getElementById('sync-status-text');
    if (el) {
        if (pending.length === 0) {
            el.textContent = lastSyncOk ? `Todo enviado (último envío ${lastSyncOk})` : 'Todo enviado';
            el.className = 'text-[11px] text-emerald-400';
        } else {
            const failed = pending.filter(p => (p.fails || 0) > 0).length;
            const needLogin = !session || sessionExpired;
            el.textContent = `${pending.length} registro${pending.length === 1 ? '' : 's'} pendiente${pending.length === 1 ? '' : 's'} de envío` + (needLogin ? ' · iniciá sesión para enviarlos' : (failed ? ` (${failed} con error)` : ''));
            el.className = 'text-[11px] text-amber-400';
        }
    }
    renderSyncPending(pending);
    renderVersionText();
}
// ===== Fin sincronización =====
