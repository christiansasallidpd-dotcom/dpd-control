/* DPD Argentina · meli.js · Devoluciones MELI: paquetes de un chofer, agrupados por motivo, con etiqueta DPD y foto */
(window.DPD_FILES = window.DPD_FILES || {})['meli'] = '8.3';

const MELI_RECIENTES_KEY = 'dpd_meli_motivos_v1';
const MELI_MAX_PAQUETES = 200;
let meliGrupos = [];     // [{ id, motivo, filas: [{ id, etiqueta, ref, foto: {base64,url}|null, error }] }]
let meliSeq = 0;
let meliGuardando = false;

function openMeliView() {
    if (!requirePermiso('meli')) return;
    if (!VALID_DEPOTS.includes(selectedDepot)) { alert('Tu usuario no tiene un depósito asignado. Consultá con el administrador.'); return; }
    navTo('meli');
}

const meliQ = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const meliEtiquetaOk = t => /^\d{14}$/.test(String(t).trim());
const meliVacia = f => !f.etiqueta.trim() && !f.ref.trim() && !f.foto;   // fila sin nada: no frena el guardado ni se envía
const meliLista = () => { const out = []; meliGrupos.forEach(g => g.filas.forEach(f => out.push({ g, f }))); return out; };
function meliGrupo(id) { return meliGrupos.find(g => g.id === id) || null; }
function meliFila(gid, fid) { const g = meliGrupo(gid); return g ? (g.filas.find(f => f.id === fid) || null) : null; }

function meliRecientes() {
    try { const a = JSON.parse(localStorage.getItem(MELI_RECIENTES_KEY) || '[]'); return Array.isArray(a) ? a.filter(x => typeof x === 'string') : []; } catch (_) { return []; }
}
function meliRecordar(txt) {
    const t = String(txt || '').replace(/\s+/g, ' ').trim();
    if (!t) return;
    const a = [t].concat(meliRecientes().filter(x => x.toLowerCase() !== t.toLowerCase())).slice(0, 30);
    try { localStorage.setItem(MELI_RECIENTES_KEY, JSON.stringify(a)); } catch (_) {}
}
function meliPintarSugerencias() {
    const dl = document.getElementById('meli-motivos-list');
    if (dl) dl.innerHTML = meliRecientes().map(m => `<option value="${meliQ(m)}"></option>`).join('');
}

function meliHayDatos() {
    const v = id => (document.getElementById(id) || {}).value || '';
    return !!(v('meli-chofer').trim() || v('meli-patente').trim() || meliLista().some(({ f }) => !meliVacia(f)));
}
function meliReset() {
    meliLista().forEach(({ f }) => { if (f.foto) { try { URL.revokeObjectURL(f.foto.url); } catch (_) {} } });
    meliGrupos = [];
    const box = document.getElementById('meli-grupos');
    if (box) box.innerHTML = '';
    ['meli-chofer', 'meli-patente'].forEach(id => { const e = document.getElementById(id); if (e) e.value = ''; });
    const d = document.getElementById('meli-fecha'); if (d) d.value = getTodayKey();
    const m = document.getElementById('meli-msg'); if (m) m.textContent = '';
    meliGuardando = false;
}
function onEnterMeli() {
    if (typeof appConfigRefrescar === 'function') appConfigRefrescar().then(() => meliGrupos.forEach(g => g.filas.forEach(f => meliPintarFila(g, f))));
    meliPintarSugerencias();
    const d = document.getElementById('meli-fecha');
    if (d && !d.value) d.value = getTodayKey();
    if (!meliGrupos.length) meliAgregarGrupo(false);
    meliResumen();
}

// ---------- grupos (motivos) y paquetes ----------
function meliAgregarGrupo(enfocar) {
    const g = { id: 'g' + (++meliSeq), motivo: '', filas: [] };
    meliGrupos.push(g);
    const el = document.createElement('div');
    el.id = 'meli-grupo-' + g.id;
    document.getElementById('meli-grupos').appendChild(el);
    meliPintarGrupo(g);
    meliAgregarFila(g.id, false);
    if (enfocar) { const i = document.getElementById('meli-motivo-' + g.id); if (i) i.focus(); }
    return g;
}
function meliPintarGrupo(g) {
    const el = document.getElementById('meli-grupo-' + g.id);
    const n = meliGrupos.indexOf(g) + 1;
    el.className = 'bg-neutral-900/60 border border-neutral-800 rounded-2xl p-3 space-y-2';
    el.innerHTML = `
        <div class="flex items-center gap-2">
            <span class="shrink-0 text-[11px] font-bold uppercase tracking-wider text-red-400">Motivo ${n}</span>
            <input type="text" id="meli-motivo-${g.id}" value="${meliQ(g.motivo)}" maxlength="80" autocomplete="off" list="meli-motivos-list" enterkeyhint="next" placeholder="Ej. Arrepentimiento, producto dañado" oninput="meliSetMotivo('${g.id}',this.value)" onkeydown="meliTeclaMotivo(event,'${g.id}')" class="flex-grow min-w-0 bg-neutral-950 border border-neutral-800 focus:border-red-600 rounded-xl py-2 px-3 text-white text-sm placeholder-neutral-600 outline-none">
            <button type="button" onclick="meliQuitarGrupo('${g.id}')" class="shrink-0 text-neutral-500 hover:text-red-400 text-xs px-2 py-1" title="Quitar este motivo"><i class="fa-solid fa-trash-can"></i></button>
        </div>
        <p id="meli-motivo-err-${g.id}" class="text-[11px] text-red-400 hidden"></p>
        <div id="meli-filas-${g.id}" class="space-y-2"></div>
        <button type="button" onclick="meliAgregarFila('${g.id}', true)" class="w-full py-2 bg-neutral-900 border border-dashed border-neutral-700 text-neutral-300 text-xs font-semibold rounded-xl active:bg-neutral-800"><i class="fa-solid fa-plus mr-1"></i>Agregar paquete a este motivo</button>`;
    g.filas.forEach(f => meliAgregarElemento(g, f));
}
function meliSetMotivo(gid, v) {
    const g = meliGrupo(gid); if (!g) return;
    g.motivo = v;
    const e = document.getElementById('meli-motivo-err-' + gid); if (e) e.classList.add('hidden');
    meliResumen();
}
function meliTeclaMotivo(e, gid) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const g = meliGrupo(gid); if (!g || !g.filas.length) return;
    const i = document.getElementById('meli-ref-' + g.filas[0].id); if (i) i.focus();
}
function meliQuitarGrupo(gid) {
    const g = meliGrupo(gid); if (!g) return;
    if (g.filas.some(f => !meliVacia(f)) && !confirm('¿Quitar este motivo y sus paquetes de la carga?')) return;
    g.filas.forEach(f => { if (f.foto) { try { URL.revokeObjectURL(f.foto.url); } catch (_) {} } });
    meliGrupos.splice(meliGrupos.indexOf(g), 1);
    const el = document.getElementById('meli-grupo-' + gid); if (el) el.remove();
    if (!meliGrupos.length) meliAgregarGrupo(false);
    meliGrupos.forEach((x, i) => { const t = document.querySelector(`#meli-grupo-${x.id} span`); if (t) t.textContent = 'Motivo ' + (i + 1); });
    meliResumen();
}

function meliAgregarFila(gid, enfocar) {
    const g = meliGrupo(gid); if (!g) return null;
    if (meliLista().length >= MELI_MAX_PAQUETES) { toast(`Máximo ${MELI_MAX_PAQUETES} paquetes por carga: guardá y seguí con otra.`); return null; }
    const f = { id: 'f' + (++meliSeq), etiqueta: '', ref: '', foto: null, error: '' };
    g.filas.push(f);
    meliAgregarElemento(g, f);
    if (enfocar) { const i = document.getElementById('meli-etiqueta-' + f.id); if (i) i.focus(); }
    meliResumen();
    return f;
}
function meliAgregarElemento(g, f) {
    const box = document.getElementById('meli-filas-' + g.id);
    if (!box) return;
    const el = document.createElement('div');
    el.id = 'meli-fila-' + f.id;
    box.appendChild(el);
    meliPintarFila(g, f);
}
function meliPintarFila(g, f) {
    const el = document.getElementById('meli-fila-' + f.id);
    if (!el) return;
    const n = g.filas.indexOf(f) + 1;
    el.className = 'bg-neutral-900 border ' + (f.error ? 'border-red-600' : 'border-neutral-800') + ' rounded-xl p-2.5 space-y-1.5';
    const foto = f.foto
        ? `<div class="relative shrink-0"><img src="${f.foto.url}" alt="Foto" class="w-14 h-14 object-cover rounded-lg border border-neutral-700"><button type="button" onclick="meliQuitarFoto('${g.id}','${f.id}')" class="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white text-[10px] leading-5 text-center"><i class="fa-solid fa-xmark"></i></button></div>`
        : `<label class="shrink-0 w-14 h-14 flex flex-col items-center justify-center rounded-lg border border-dashed ${meliFotoObl() ? 'border-red-700/70' : 'border-neutral-600'} text-neutral-300 text-[10px] font-semibold cursor-pointer active:bg-neutral-800"><i class="fa-solid fa-camera text-base mb-0.5"></i>Foto<input type="file" accept="image/*" capture="environment" class="hidden" onchange="meliFoto('${g.id}','${f.id}',this)"></label>`;
    el.innerHTML = `
        <div class="flex items-center justify-between">
            <span class="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Paquete ${n}</span>
            <button type="button" onclick="meliQuitarFila('${g.id}','${f.id}')" class="text-neutral-600 hover:text-red-400 text-[11px] px-1.5" title="Quitar paquete"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="flex items-center gap-2">
            <div class="flex-grow min-w-0 space-y-1.5">
                <div class="flex gap-1.5">
                <input type="text" id="meli-ref-${f.id}" value="${meliQ(f.ref)}" maxlength="60" autocomplete="off" enterkeyhint="next" placeholder="1º · Shipment / MLA / referencia" oninput="meliSetRef('${g.id}','${f.id}',this.value)" onkeydown="meliTecla(event,'${g.id}','${f.id}','ref')" class="flex-grow min-w-0 w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 rounded-lg py-2 px-2.5 text-white text-sm placeholder-neutral-600 outline-none">
                    <button type="button" tabindex="-1" onclick="meliCamara('${g.id}','${f.id}','ref')" class="shrink-0 w-9 rounded-lg bg-neutral-800 border border-neutral-700 text-neutral-300 active:bg-neutral-700" title="Cámara"><i class="fa-solid fa-camera text-xs"></i></button>
                </div>
                <div class="flex gap-1.5">
                <input type="text" id="meli-etiqueta-${f.id}" value="${meliQ(f.etiqueta)}" inputmode="text" autocomplete="off" autocapitalize="off" enterkeyhint="next" placeholder="2º · Etiqueta DPD" onkeydown="meliTecla(event,'${g.id}','${f.id}','etiqueta')" class="flex-grow min-w-0 w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 rounded-lg py-2 px-2.5 text-white text-sm tracking-wide placeholder-neutral-600 outline-none">
                    <button type="button" tabindex="-1" onclick="meliCamara('${g.id}','${f.id}','etiqueta')" class="shrink-0 w-9 rounded-lg bg-neutral-800 border border-neutral-700 text-neutral-300 active:bg-neutral-700" title="Cámara"><i class="fa-solid fa-camera text-xs"></i></button>
                </div>
            </div>
            ${foto}
        </div>
        <p class="text-[11px] text-red-400 ${f.error ? '' : 'hidden'}">${escapeHtml(f.error || '')}</p>`;
    const inp = document.getElementById('meli-etiqueta-' + f.id);
    if (inp && typeof dpdAtarCampo === 'function') {
        dpdAtarCampo(inp, {
            onCodigo: c => meliAceptarCodigo(g.id, f.id, c),
            onEdit: d => { f.etiqueta = d; meliResumen(); },
            onError: msg => { f.etiqueta = ''; f.error = msg; meliPintarFila(g, f); const i = document.getElementById('meli-etiqueta-' + f.id); if (i) i.focus(); meliResumen(); }
        });
    }
}

// Llega un código válido (escaneado o escrito): se guarda, se avisa si ya estaba cargado y se abre el paquete siguiente
function meliAceptarCodigo(gid, fid, codigo) {
    const g = meliGrupo(gid), f = meliFila(gid, fid); if (!g || !f) return;
    const repetido = meliLista().some(x => x.f !== f && x.f.etiqueta === codigo);
    if (repetido) {
        f.etiqueta = ''; f.error = 'Este paquete ya está cargado (' + codigo + ').';
        if (typeof dpdBip === 'function') dpdBip(false);
        meliPintarFila(g, f); const i = document.getElementById('meli-etiqueta-' + f.id); if (i) i.focus(); meliResumen();
        return;
    }
    f.etiqueta = codigo; f.error = '';
    if (typeof dpdBip === 'function') dpdBip(true);
    let sig = null;
    if (g.filas[g.filas.length - 1] === f) sig = meliAgregarFila(gid, false);
    else sig = g.filas[g.filas.indexOf(f) + 1];
    meliPintarFila(g, f);
    if (sig) { const i = document.getElementById('meli-ref-' + sig.id); if (i && !sig.etiqueta && !sig.ref) i.focus(); }
    meliResumen();
}
// El Shipment llega del lector como una ráfaga de teclas: cuando termina, el foco pasa solo a la etiqueta DPD
let meliRefMarcas = [], meliRefTimer = null;
function meliSetRef(gid, fid, v) {
    const f = meliFila(gid, fid); if (!f) return;
    f.ref = v;
    clearTimeout(meliRefTimer);
    meliRefMarcas.push(Date.now()); if (meliRefMarcas.length > 80) meliRefMarcas.shift();
    meliRefTimer = setTimeout(() => {
        const m = meliRefMarcas; meliRefMarcas = [];
        const el = document.getElementById('meli-ref-' + fid);
        if (!el || document.activeElement !== el || el.value.trim().length < 6) return;
        if (m.length >= 5 && (m[m.length - 1] - m[0]) / (m.length - 1) < 45) { const d = document.getElementById('meli-etiqueta-' + fid); if (d) d.focus(); }
    }, 260);
}
function meliCamara(gid, fid, campo) {
    const f = meliFila(gid, fid), g = meliGrupo(gid); if (!f || !g) return;
    if (campo === 'ref') {
        camAbrir({ titulo: 'Escanear Shipment', crudo: true, continuo: false, onCodigo: txt => {
            f.ref = txt.substring(0, 60); const el = document.getElementById('meli-ref-' + fid); if (el) el.value = f.ref;
            setTimeout(() => { const d = document.getElementById('meli-etiqueta-' + fid); if (d) d.focus(); }, 300);
        } });
    } else {
        camAbrir({ titulo: 'Escanear etiqueta DPD', continuo: false, onCodigo: cod => { meliAceptarCodigo(gid, fid, cod); return !meliFila(gid, fid).error; } });
    }
}
function meliTecla(e, gid, fid, campo) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const g = meliGrupo(gid), f = meliFila(gid, fid); if (!g || !f) return;
    if (campo === 'ref') { const r = document.getElementById('meli-etiqueta-' + fid); if (r) r.focus(); return; }
    const i = g.filas.indexOf(f);
    const sig = i < g.filas.length - 1 ? g.filas[i + 1] : (meliEtiquetaOk(f.etiqueta) ? meliAgregarFila(gid, false) : null);
    if (sig) { const el = document.getElementById('meli-ref-' + sig.id); if (el) el.focus(); }
}
function meliQuitarFila(gid, fid) {
    const g = meliGrupo(gid), f = meliFila(gid, fid); if (!g || !f) return;
    if (!meliVacia(f) && !confirm('¿Quitar este paquete de la carga?')) return;
    if (f.foto) { try { URL.revokeObjectURL(f.foto.url); } catch (_) {} }
    g.filas.splice(g.filas.indexOf(f), 1);
    const el = document.getElementById('meli-fila-' + fid); if (el) el.remove();
    if (!g.filas.length) meliAgregarFila(gid, false);
    g.filas.forEach(x => meliPintarFila(g, x));
    meliResumen();
}
async function meliFoto(gid, fid, input) {
    const g = meliGrupo(gid), f = meliFila(gid, fid);
    const file = input.files && input.files[0];
    input.value = '';
    if (!g || !f || !file) return;
    try { f.foto = await fotoComprimir(file); f.error = ''; }
    catch (_) { f.error = 'No se pudo leer la foto. Probá sacarla de nuevo.'; }
    meliPintarFila(g, f);
    meliResumen();
}
function meliQuitarFoto(gid, fid) {
    const g = meliGrupo(gid), f = meliFila(gid, fid); if (!g || !f || !f.foto) return;
    try { URL.revokeObjectURL(f.foto.url); } catch (_) {}
    f.foto = null;
    meliPintarFila(g, f);
    meliResumen();
}

const meliFotoObl = () => (typeof appConfigGet === 'function' ? appConfigGet('meli_foto_obligatoria') : 'si') !== 'no';
const meliCompleta = (g, f) => meliEtiquetaOk(f.etiqueta) && (!!f.foto || !meliFotoObl()) && !!g.motivo.trim();
function meliResumen() {
    const listos = meliLista().filter(({ g, f }) => meliCompleta(g, f)).length;
    const usados = meliLista().filter(({ f }) => !meliVacia(f)).length;
    const el = document.getElementById('meli-resumen');
    if (el) el.textContent = usados ? `${listos} de ${usados} ${usados === 1 ? 'paquete listo' : 'paquetes listos'}` : 'Sin paquetes cargados';
    const b = document.getElementById('meli-guardar');
    if (b) { const off = !usados || meliGuardando; b.disabled = off; b.classList.toggle('opacity-50', off); }
}

// ---------- guardar ----------
function meliMarcar(msg) { const m = document.getElementById('meli-msg'); if (m) m.textContent = msg || ''; }
async function meliGuardar() {
    if (meliGuardando) return;
    const usados = meliLista().filter(({ f }) => !meliVacia(f));
    if (!usados.length) return;
    const chofer = document.getElementById('meli-chofer').value.replace(/\s+/g, ' ').trim();
    const patente = document.getElementById('meli-patente').value.replace(/\s+/g, '').toUpperCase();
    let fecha = document.getElementById('meli-fecha').value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) fecha = getTodayKey();
    meliMarcar('');
    let primero = null;
    const fallo = (el, f, g, msg) => { if (f) { f.error = msg; meliPintarFila(g, f); } if (!primero) primero = el; };
    if (!chofer) { meliMarcar('Escribí el nombre del chofer.'); primero = document.getElementById('meli-chofer'); }
    const vistos = {};
    usados.forEach(({ g, f }) => {
        f.error = '';
        if (!g.motivo.trim()) { const e = document.getElementById('meli-motivo-err-' + g.id); e.textContent = 'Falta el motivo de estos paquetes.'; e.classList.remove('hidden'); if (!primero) primero = document.getElementById('meli-motivo-' + g.id); }
        if (!meliEtiquetaOk(f.etiqueta)) fallo(document.getElementById('meli-fila-' + f.id), f, g, 'La etiqueta DPD debe tener 14 números' + (f.etiqueta ? ` (tiene ${f.etiqueta.length}).` : '.'));
        else if (vistos[f.etiqueta]) fallo(document.getElementById('meli-fila-' + f.id), f, g, 'Esta etiqueta está repetida en la carga.');
        else if (!f.foto && meliFotoObl()) fallo(document.getElementById('meli-fila-' + f.id), f, g, 'Falta la foto del paquete.');
        vistos[f.etiqueta] = true;
    });
    if (primero) {
        if (primero.scrollIntoView) primero.scrollIntoView({ block: 'center' });
        if (!chofer) meliMarcar('Escribí el nombre del chofer.');
        else meliMarcar('Revisá los paquetes marcados en rojo.');
        return;
    }
    meliGuardando = true; meliResumen();
    const depo = selectedDepot;
    let ts = Date.now();
    for (const { g, f } of usados) {
        const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const hora = getFormattedNow();
        const pre = () => String(++ts).padStart(13, '0');
        const motivo = g.motivo.replace(/\s+/g, ' ').trim();
        await syncEnqueue(`q-${pre()}-reg-meli-${id}`, { tipo: 'reg', modulo: 'meli', depo, id, hora, fecha, chofer, patente, motivo, codigo: f.etiqueta, ref: f.ref.replace(/\s+/g, ' ').trim(), fotos: f.foto ? 1 : 0 });
        if (f.foto) await syncEnqueue(`q-${pre()}-foto-meli-${id}-1`, { tipo: 'foto', modulo: 'meli', depo, id, hora, codigo: f.etiqueta, ref: f.ref.replace(/\s+/g, ' ').trim(), n: 1, base64: f.foto.base64 });
        meliRecordar(motivo);
        if (typeof actSumar === 'function') actSumar('meli', 1);
    }
    const n = usados.length;
    meliReset();
    meliAgregarGrupo(false);
    meliPintarSugerencias();
    meliResumen();
    toast(`${n} ${n === 1 ? 'paquete guardado' : 'paquetes guardados'}. Se envían solos (las fotos pueden tardar con poca señal).`);
    document.documentElement.scrollTop = 0; document.body.scrollTop = 0;
}
