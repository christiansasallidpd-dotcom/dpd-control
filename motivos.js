/* DPD Argentina · motivos.js · Motivos de retorno: paquetes agrupados por motivo (con fotos opcionales) */
(window.DPD_FILES = window.DPD_FILES || {})['motivos'] = '8.3';

const MOT_MAX_FOTOS = 3;
const MOT_MAX_FILAS = 150;
const MOT_RECIENTES_KEY = 'dpd_motivos_recientes_v1';
let motGrupos = [];      // [{ id, motivo, filas: [{ id, codigo, fotos: [{base64,url}], error }] }]
let motSeq = 0;
let motGuardando = false;

function openMotivosView() {
    if (!requirePermiso('roturas')) return;
    if (!VALID_DEPOTS.includes(selectedDepot)) { alert('Tu usuario no tiene un depósito asignado. Consultá con el administrador.'); return; }
    navTo('motivos');
}

const motQ = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function motRecientes() {
    try { const a = JSON.parse(localStorage.getItem(MOT_RECIENTES_KEY) || '[]'); return Array.isArray(a) ? a.filter(x => typeof x === 'string') : []; } catch (_) { return []; }
}
function motRecordar(txt) {
    const t = String(txt || '').replace(/\s+/g, ' ').trim();
    if (!t) return;
    const a = [t].concat(motRecientes().filter(x => x.toLowerCase() !== t.toLowerCase())).slice(0, 30);
    try { localStorage.setItem(MOT_RECIENTES_KEY, JSON.stringify(a)); } catch (_) {}
}
function motPintarSugerencias() {
    const dl = document.getElementById('mot-motivos-list');
    if (dl) dl.innerHTML = motRecientes().map(m => `<option value="${motQ(m)}"></option>`).join('');
}

const motCodigoOk = c => /^\d{14}$/.test(String(c).trim());
const motVacia = f => !f.codigo.trim() && !f.fotos.length;      // fila sin nada: no frena el guardado ni se envía
const motLista = () => { const out = []; motGrupos.forEach(g => g.filas.forEach(f => out.push({ g, f }))); return out; };
const motGrupo = id => motGrupos.find(g => g.id === id) || null;
const motFila = (gid, fid) => { const g = motGrupo(gid); return g ? (g.filas.find(f => f.id === fid) || null) : null; };
const motCompleta = (g, f) => motCodigoOk(f.codigo) && !!g.motivo.trim();
function motHayDatos() { return motLista().some(({ f }) => !motVacia(f)) || motGrupos.some(g => g.motivo.trim() && motGrupos.length > 1); }

function motReset() {
    motLista().forEach(({ f }) => f.fotos.forEach(x => { try { URL.revokeObjectURL(x.url); } catch (_) {} }));
    motGrupos = [];
    const box = document.getElementById('mot-grupos');
    if (box) box.innerHTML = '';
    motGuardando = false;
}
function onEnterMotivos() {
    motPintarSugerencias();
    if (!motGrupos.length) motAgregarGrupo(false);
    motActualizarResumen();
}

// ---------- motivos (grupos) ----------
function motAgregarGrupo(enfocar) {
    const g = { id: 'g' + (++motSeq), motivo: '', filas: [] };
    motGrupos.push(g);
    const el = document.createElement('div');
    el.id = 'mot-grupo-' + g.id;
    document.getElementById('mot-grupos').appendChild(el);
    motPintarGrupo(g);
    motAgregarFila(g.id, false);
    if (enfocar) { const i = document.getElementById('mot-motivo-' + g.id); if (i) i.focus(); }
    return g;
}
function motPintarGrupo(g) {
    const el = document.getElementById('mot-grupo-' + g.id);
    const n = motGrupos.indexOf(g) + 1;
    el.className = 'bg-neutral-900/60 border border-neutral-800 rounded-2xl p-3 space-y-2';
    el.innerHTML = `
        <div class="flex items-center gap-2">
            <span class="shrink-0 text-[11px] font-bold uppercase tracking-wider text-red-400">Motivo ${n}</span>
            <input type="text" id="mot-motivo-${g.id}" value="${motQ(g.motivo)}" maxlength="80" autocomplete="off" list="mot-motivos-list" enterkeyhint="next" placeholder="Ej. Rotura, faltante, domicilio inexistente" oninput="motSetMotivo('${g.id}',this.value)" onkeydown="motTeclaMotivo(event,'${g.id}')" class="flex-grow min-w-0 bg-neutral-950 border border-neutral-800 focus:border-red-600 rounded-lg py-2 px-2.5 text-white text-sm placeholder-neutral-600 outline-none">
            <button type="button" onclick="motQuitarGrupo('${g.id}')" class="shrink-0 text-neutral-500 hover:text-red-400 text-xs px-2 py-1" title="Quitar este motivo"><i class="fa-solid fa-trash-can"></i></button>
        </div>
        <p id="mot-motivo-err-${g.id}" class="text-[11px] text-red-400 hidden"></p>
        <div id="mot-filas-${g.id}" class="space-y-2"></div>
        <button type="button" onclick="motAgregarFila('${g.id}', true)" class="w-full py-2 bg-neutral-900 border border-dashed border-neutral-700 text-neutral-300 text-xs font-semibold rounded-xl active:bg-neutral-800"><i class="fa-solid fa-plus mr-1"></i>Agregar paquete</button>`;
    g.filas.forEach(f => motAgregarElemento(g, f));
}
function motSetMotivo(gid, v) {
    const g = motGrupo(gid); if (!g) return;
    g.motivo = v;
    const e = document.getElementById('mot-motivo-err-' + gid); if (e) e.classList.add('hidden');
    motActualizarResumen();
}
function motTeclaMotivo(e, gid) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const g = motGrupo(gid); if (!g || !g.filas.length) return;
    const i = document.getElementById('mot-codigo-' + g.filas[0].id); if (i) i.focus();
}
function motQuitarGrupo(gid) {
    const g = motGrupo(gid); if (!g) return;
    if (g.filas.some(f => !motVacia(f)) && !confirm('¿Quitar este motivo y sus paquetes de la carga?')) return;
    g.filas.forEach(f => f.fotos.forEach(x => { try { URL.revokeObjectURL(x.url); } catch (_) {} }));
    motGrupos.splice(motGrupos.indexOf(g), 1);
    const el = document.getElementById('mot-grupo-' + gid); if (el) el.remove();
    if (!motGrupos.length) motAgregarGrupo(false);
    motGrupos.forEach((x, i) => { const t = document.querySelector(`#mot-grupo-${x.id} span`); if (t) t.textContent = 'Motivo ' + (i + 1); });
    motActualizarResumen();
}

// ---------- paquetes ----------
function motAgregarFila(gid, enfocar) {
    const g = motGrupo(gid); if (!g) return null;
    if (motLista().length >= MOT_MAX_FILAS) { toast(`Máximo ${MOT_MAX_FILAS} paquetes por carga: guardá y seguí con otra.`); return null; }
    const f = { id: 'f' + (++motSeq), codigo: '', fotos: [], error: '' };
    g.filas.push(f);
    motAgregarElemento(g, f);
    if (enfocar) motFoco(f.id);
    motActualizarResumen();
    return f;
}
function motAgregarElemento(g, f) {
    const box = document.getElementById('mot-filas-' + g.id);
    if (!box) return;
    const el = document.createElement('div');
    el.id = 'mot-fila-' + f.id;
    box.appendChild(el);
    motPintarFila(g, f);
}
function motFoco(fid) { const el = document.getElementById('mot-codigo-' + fid); if (el) { try { el.focus(); } catch (_) {} } }
function motPintarFila(g, f) {
    const el = document.getElementById('mot-fila-' + f.id);
    if (!el) return;
    const n = g.filas.indexOf(f) + 1;
    const minis = f.fotos.map((x, i) => `<div class="relative"><img src="${x.url}" alt="Foto ${i + 1}" class="w-14 h-14 object-cover rounded-lg border border-neutral-700"><button type="button" onclick="motQuitarFoto('${g.id}','${f.id}',${i})" class="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-neutral-950 border border-neutral-600 text-neutral-300 text-[10px] flex items-center justify-center" title="Quitar foto"><i class="fa-solid fa-xmark"></i></button></div>`).join('');
    const botonFoto = f.fotos.length < MOT_MAX_FOTOS
        ? `<label class="w-14 h-14 flex flex-col items-center justify-center rounded-lg border border-dashed border-neutral-600 text-neutral-300 text-[10px] font-semibold cursor-pointer active:bg-neutral-800"><i class="fa-solid fa-camera text-base mb-0.5"></i>Foto<input type="file" accept="image/*" capture="environment" class="hidden" onchange="motFoto('${g.id}','${f.id}',this)"></label>`
        : '';
    el.className = 'bg-neutral-900 border ' + (f.error ? 'border-red-600' : 'border-neutral-800') + ' rounded-xl p-2.5 space-y-1.5';
    el.innerHTML = `
        <div class="flex items-center justify-between">
            <span class="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Paquete ${n}</span>
            <button type="button" onclick="motQuitarFila('${g.id}','${f.id}')" class="text-neutral-600 hover:text-red-400 text-[11px] px-1.5" title="Quitar paquete"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="flex gap-1.5"><input type="text" id="mot-codigo-${f.id}" value="${motQ(f.codigo)}" inputmode="text" autocomplete="off" autocapitalize="off" enterkeyhint="next" placeholder="Escaneá o escribí la etiqueta DPD" onkeydown="motTeclaCodigo(event,'${g.id}','${f.id}')" class="flex-grow min-w-0 w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 rounded-lg py-2 px-2.5 text-white text-sm tracking-wide placeholder-neutral-600 outline-none"><button type="button" tabindex="-1" onclick="motCamara('${g.id}')" class="shrink-0 w-10 rounded-lg bg-neutral-800 border border-neutral-700 text-neutral-300 active:bg-neutral-700" title="Escanear con la cámara"><i class="fa-solid fa-camera text-sm"></i></button></div>
        <div class="flex items-center gap-2 flex-wrap">${minis}${botonFoto}<span class="text-[10px] text-neutral-500">${f.fotos.length ? f.fotos.length + '/' + MOT_MAX_FOTOS + ' fotos' : 'Foto opcional (hasta ' + MOT_MAX_FOTOS + ')'}</span></div>
        <p class="text-[11px] text-red-400 ${f.error ? '' : 'hidden'}">${escapeHtml(f.error || '')}</p>`;
    const inp = document.getElementById('mot-codigo-' + f.id);
    if (inp && typeof dpdAtarCampo === 'function') {
        dpdAtarCampo(inp, {
            onCodigo: c => motAceptarCodigo(g.id, f.id, c),
            onEdit: d => { f.codigo = d; motActualizarResumen(); },
            onError: msg => { f.codigo = ''; f.error = msg; motPintarFila(g, f); motFoco(f.id); motActualizarResumen(); }
        });
    }
}

// Llega un código válido (escaneado o escrito): se guarda, se avisa si ya estaba y se abre el paquete siguiente
function motCamara(gid) {
    const g = motGrupo(gid); if (!g) return;
    camAbrir({ titulo: 'Escanear paquetes (motivo)', continuo: true, onCodigo: cod => {
        if (motLista().some(x => x.f.codigo === cod)) return false;
        let f = g.filas.find(x => !x.codigo);
        if (!f) f = motAgregarFila(gid, false);
        if (!f) return false;
        motAceptarCodigo(gid, f.id, cod);
        return true;
    } });
}
function motAceptarCodigo(gid, fid, codigo) {
    const g = motGrupo(gid), f = motFila(gid, fid); if (!g || !f) return;
    if (motLista().some(x => x.f !== f && x.f.codigo === codigo)) {
        f.codigo = ''; f.error = 'Este paquete ya está cargado (' + codigo + ').';
        if (typeof dpdBip === 'function') dpdBip(false);
        motPintarFila(g, f); motFoco(f.id); motActualizarResumen();
        return;
    }
    f.codigo = codigo; f.error = '';
    if (typeof dpdBip === 'function') dpdBip(true);
    const sig = g.filas[g.filas.length - 1] === f ? motAgregarFila(gid, false) : g.filas[g.filas.indexOf(f) + 1];
    motPintarFila(g, f);
    if (sig && !sig.codigo) motFoco(sig.id);
    motActualizarResumen();
}
function motTeclaCodigo(e, gid, fid) {
    if (e.key !== 'Enter') return;
    const f = motFila(gid, fid), g = motGrupo(gid); if (!f || !g) return;
    if (!/^[\d\s]*$/.test(e.target.value)) return;           // lectura del escáner: la procesa el motor
    e.preventDefault();
    if (motCodigoOk(f.codigo)) { const i = g.filas.indexOf(f); if (i < g.filas.length - 1) motFoco(g.filas[i + 1].id); }
}
function motQuitarFila(gid, fid) {
    const g = motGrupo(gid), f = motFila(gid, fid); if (!g || !f) return;
    if (!motVacia(f) && !confirm('¿Quitar este paquete de la carga?')) return;
    f.fotos.forEach(x => { try { URL.revokeObjectURL(x.url); } catch (_) {} });
    g.filas.splice(g.filas.indexOf(f), 1);
    const el = document.getElementById('mot-fila-' + fid); if (el) el.remove();
    if (!g.filas.length) motAgregarFila(gid, false);
    g.filas.forEach(x => motPintarFila(g, x));
    motActualizarResumen();
}
async function motFoto(gid, fid, input) {
    const g = motGrupo(gid), f = motFila(gid, fid);
    const file = input.files && input.files[0];
    input.value = '';
    if (!g || !f || !file || f.fotos.length >= MOT_MAX_FOTOS) return;
    try { f.fotos.push(await fotoComprimir(file)); f.error = ''; }
    catch (_) { f.error = 'No se pudo leer la foto. Probá sacarla de nuevo.'; }
    motPintarFila(g, f);
    motActualizarResumen();
}
function motQuitarFoto(gid, fid, i) {
    const g = motGrupo(gid), f = motFila(gid, fid);
    if (!g || !f || !f.fotos[i]) return;
    try { URL.revokeObjectURL(f.fotos[i].url); } catch (_) {}
    f.fotos.splice(i, 1);
    motPintarFila(g, f);
    motActualizarResumen();
}

function motActualizarResumen() {
    const usados = motLista().filter(({ f }) => !motVacia(f)).length;
    const listos = motLista().filter(({ g, f }) => !motVacia(f) && motCompleta(g, f)).length;
    const el = document.getElementById('mot-resumen');
    if (el) el.textContent = usados ? `${listos} de ${usados} ${usados === 1 ? 'paquete listo' : 'paquetes listos'}` : 'Sin paquetes cargados';
    const b = document.getElementById('mot-guardar');
    if (b) { const off = !usados || motGuardando; b.disabled = off; b.classList.toggle('opacity-50', off); }
}

// ---------- guardar ----------
async function motGuardar() {
    if (motGuardando) return;
    const usadas = motLista().filter(({ f }) => !motVacia(f));      // las filas vacías (incluida la última) se ignoran
    if (!usadas.length) return;
    const vistos = {};
    let primero = null;
    motGrupos.forEach(g => { const e = document.getElementById('mot-motivo-err-' + g.id); if (e) e.classList.add('hidden'); });
    usadas.forEach(({ g, f }) => {
        f.error = '';
        if (!g.motivo.trim()) {
            const e = document.getElementById('mot-motivo-err-' + g.id);
            if (e) { e.textContent = 'Falta el motivo de estos paquetes.'; e.classList.remove('hidden'); if (!primero) primero = document.getElementById('mot-motivo-' + g.id); }
        }
        if (!f.codigo.trim()) f.error = 'Falta el código del paquete.';
        else if (!motCodigoOk(f.codigo)) f.error = 'La etiqueta DPD debe tener 14 números' + ` (tiene ${f.codigo.trim().length}).`;
        else if (vistos[f.codigo.trim()]) f.error = 'Este código está repetido en la carga.';
        vistos[f.codigo.trim()] = true;
        if (f.error && !primero) primero = document.getElementById('mot-fila-' + f.id);
    });
    motLista().forEach(({ g, f }) => motPintarFila(g, f));
    if (primero) { if (primero.scrollIntoView) primero.scrollIntoView({ block: 'center' }); return; }
    motGuardando = true; motActualizarResumen();
    const depo = selectedDepot;
    let ts = Date.now();
    const pre = () => String(++ts).padStart(13, '0');
    for (const { g, f } of usadas) {
        const id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const hora = getFormattedNow();
        const codigo = f.codigo.trim(), motivo = g.motivo.replace(/\s+/g, ' ').trim();
        await syncEnqueue(`q-${pre()}-reg-motivos-${id}`, { tipo: 'reg', modulo: 'motivos', depo, id, hora, codigo, motivo, fotos: f.fotos.length });
        for (let i = 0; i < f.fotos.length; i++) {
            await syncEnqueue(`q-${pre()}-foto-motivos-${id}-${i + 1}`, { tipo: 'foto', modulo: 'motivos', depo, id, hora, codigo, n: i + 1, base64: f.fotos[i].base64 });
        }
        motRecordar(motivo);
        if (typeof actSumar === 'function') actSumar('motivos', 1);
    }
    const n = usadas.length;
    motReset();
    motAgregarGrupo(false);
    motPintarSugerencias();
    motActualizarResumen();
    toast(`${n} ${n === 1 ? 'paquete guardado' : 'paquetes guardados'}. Se envían solos (las fotos pueden tardar con poca señal).`);
    document.documentElement.scrollTop = 0; document.body.scrollTop = 0;
}
