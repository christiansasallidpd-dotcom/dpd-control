/* DPD Argentina · motivos.js · Motivos de retorno: por qué un paquete pasa a devolución al seller (con fotos) */
(window.DPD_FILES = window.DPD_FILES || {})['motivos'] = '8.1';

const MOT_MAX_FOTOS = 3;
const MOT_MAX_FILAS = 150;
const MOT_RECIENTES_KEY = 'dpd_motivos_recientes_v1';
let motRows = [];        // { id, codigo, motivo, fotos: [{ base64, url }], error }
let motSeq = 0;
let motGuardando = false;

function openMotivosView() {
    if (!requirePermiso('roturas')) return;
    if (!VALID_DEPOTS.includes(selectedDepot)) { alert('Tu usuario no tiene un depósito asignado. Consultá con el administrador.'); return; }
    navTo('motivos');
}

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
    if (dl) dl.innerHTML = motRecientes().map(m => `<option value="${escapeHtml(m).replace(/"/g, '&quot;')}"></option>`).join('');
}

const motCodigoOk = c => /^\d{14}$/.test(String(c).trim());
const motCompleta = r => motCodigoOk(r.codigo) && !!r.motivo.trim();
const motVacia = r => !r.codigo.trim() && !r.motivo.trim() && !r.fotos.length;
function motHayDatos() { return motRows.some(r => r.codigo.trim() || r.fotos.length || (r.motivo.trim() && motRows.length > 1)); }

function motReset() {
    motRows.forEach(r => r.fotos.forEach(f => { try { URL.revokeObjectURL(f.url); } catch (_) {} }));
    motRows = [];
    const box = document.getElementById('mot-rows');
    if (box) box.innerHTML = '';
    motGuardando = false;
}

function onEnterMotivos() {
    motPintarSugerencias();
    if (!motRows.length) { motAgregarFila(''); }
    motActualizarResumen();
}

function motAgregarFila(motivo, enfocar) {
    if (motRows.length >= MOT_MAX_FILAS) { toast(`Máximo ${MOT_MAX_FILAS} paquetes por carga: guardá y seguí con otra.`); return null; }
    const r = { id: 'r' + (++motSeq), codigo: '', motivo: motivo || '', fotos: [], error: '' };
    motRows.push(r);
    const box = document.getElementById('mot-rows');
    const el = document.createElement('div');
    el.id = 'mot-row-' + r.id;
    box.appendChild(el);
    motPintarFila(r);
    if (enfocar) motFoco(r.id, 'codigo');
    motActualizarResumen();
    return r;
}
function motFila(id) { return motRows.find(r => r.id === id) || null; }
function motFoco(id, campo) {
    const el = document.getElementById(`mot-${campo}-${id}`);
    if (el) { try { el.focus(); } catch (_) {} }
}

function motPintarFila(r) {
    const el = document.getElementById('mot-row-' + r.id);
    if (!el) return;
    const n = motRows.indexOf(r) + 1;
    const q = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const miniaturas = r.fotos.map((f, i) => `<div class="relative"><img src="${f.url}" alt="Foto ${i + 1}" class="w-16 h-16 object-cover rounded-lg border border-neutral-700"><button type="button" onclick="motQuitarFoto('${r.id}',${i})" class="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white text-[10px] leading-5 text-center"><i class="fa-solid fa-xmark"></i></button></div>`).join('');
    const botonFoto = r.fotos.length < MOT_MAX_FOTOS
        ? `<label class="w-16 h-16 flex flex-col items-center justify-center rounded-lg border border-dashed border-neutral-600 text-neutral-300 text-[10px] font-semibold cursor-pointer active:bg-neutral-800"><i class="fa-solid fa-camera text-base mb-0.5"></i>Foto<input type="file" accept="image/*" capture="environment" class="hidden" onchange="motFoto('${r.id}',this)"></label>` : '';
    el.className = 'bg-neutral-900 border ' + (r.error ? 'border-red-600' : 'border-neutral-800') + ' rounded-2xl p-3 space-y-2';
    el.innerHTML = `
        <div class="flex items-center justify-between">
            <span class="text-[11px] font-bold uppercase tracking-wider text-neutral-400">Paquete ${n}</span>
            <button type="button" onclick="motQuitarFila('${r.id}')" class="text-neutral-500 hover:text-red-400 text-xs px-2 py-1" title="Quitar este paquete"><i class="fa-solid fa-trash-can"></i></button>
        </div>
        <input type="text" id="mot-codigo-${r.id}" value="${q(r.codigo)}" maxlength="14" inputmode="numeric" autocomplete="off" enterkeyhint="next" placeholder="Código de paquete DPD (14 dígitos)" oninput="motSetCodigo('${r.id}',this)" onchange="motCambio('${r.id}')" onkeydown="motTecla(event,'${r.id}','codigo')" class="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 rounded-xl py-2.5 px-3 text-white text-sm placeholder-neutral-600 outline-none">
        <input type="text" id="mot-motivo-${r.id}" value="${q(r.motivo)}" maxlength="80" autocomplete="off" list="mot-motivos-list" enterkeyhint="next" placeholder="Motivo de devolución (ej. Rotura)" oninput="motSet('${r.id}','motivo',this.value)" onchange="motCambio('${r.id}')" onkeydown="motTecla(event,'${r.id}','motivo')" class="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 rounded-xl py-2.5 px-3 text-white text-sm placeholder-neutral-600 outline-none">
        <div class="flex items-center gap-2 flex-wrap">${miniaturas}${botonFoto}<span class="text-[10px] text-neutral-500">${r.fotos.length ? r.fotos.length + '/' + MOT_MAX_FOTOS + ' fotos' : 'Foto opcional (hasta ' + MOT_MAX_FOTOS + ')'}</span></div>
        <p class="text-[11px] text-red-400 ${r.error ? '' : 'hidden'}">${escapeHtml(r.error || '')}</p>`;
}

function motSetCodigo(id, input) {
    const limpio = input.value.replace(/\D/g, '');
    if (limpio !== input.value) input.value = limpio;      // el código solo lleva números
    motSet(id, 'codigo', limpio);
    const r = motFila(id);
    // con los 14 dígitos completos (lector) se pasa al motivo, o al paquete siguiente si ya hay motivo
    if (r && motCodigoOk(limpio)) { if (r.motivo.trim()) motCambio(id); else motFoco(id, 'motivo'); }
}
function motSet(id, campo, valor) {
    const r = motFila(id);
    if (!r) return;
    r[campo] = valor;
    if (r.error) { r.error = ''; motPintarFila(r); motFoco(id, campo); }
    motActualizarResumen();
}
// Al terminar de completar un campo: si es el último paquete y está completo, se abre uno nuevo con el mismo motivo
function motCambio(id) {
    const r = motFila(id);
    if (r && motRows[motRows.length - 1] === r && motCompleta(r)) motAgregarFila(r.motivo.trim());
}
function motTecla(e, id, campo) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const r = motFila(id);
    if (!r) return;
    if (campo === 'codigo' && !r.motivo.trim()) { motFoco(id, 'motivo'); return; }
    if (!motCodigoOk(r.codigo)) { motFoco(id, 'codigo'); return; }
    const i = motRows.indexOf(r);
    if (i === motRows.length - 1) { const nueva = motAgregarFila(r.motivo.trim(), true); if (!nueva) return; }
    else motFoco(motRows[i + 1].id, 'codigo');
}
function motQuitarFila(id) {
    const r = motFila(id);
    if (!r) return;
    if (!motVacia(r) && !confirm('¿Quitar este paquete de la carga?')) return;
    r.fotos.forEach(f => { try { URL.revokeObjectURL(f.url); } catch (_) {} });
    motRows.splice(motRows.indexOf(r), 1);
    const el = document.getElementById('mot-row-' + id);
    if (el) el.remove();
    if (!motRows.length) motAgregarFila('');
    motRows.forEach(motPintarFila);
    motActualizarResumen();
}
async function motFoto(id, input) {
    const r = motFila(id);
    const file = input.files && input.files[0];
    input.value = '';
    if (!r || !file) return;
    if (r.fotos.length >= MOT_MAX_FOTOS) return;
    try {
        const f = await fotoComprimir(file);
        r.fotos.push(f);
        r.error = '';
    } catch (_) {
        r.error = 'No se pudo leer la foto. Probá sacarla de nuevo.';
    }
    motPintarFila(r);
}
function motQuitarFoto(id, i) {
    const r = motFila(id);
    if (!r || !r.fotos[i]) return;
    try { URL.revokeObjectURL(r.fotos[i].url); } catch (_) {}
    r.fotos.splice(i, 1);
    motPintarFila(r);
}

function motActualizarResumen() {
    const listos = motRows.filter(motCompleta).length;
    const el = document.getElementById('mot-resumen');
    if (el) el.textContent = listos ? `${listos} ${listos === 1 ? 'paquete listo' : 'paquetes listos'}` : 'Sin paquetes cargados';
    const b = document.getElementById('mot-guardar');
    if (b) { b.disabled = !listos || motGuardando; b.classList.toggle('opacity-50', !listos || motGuardando); }
}

async function motGuardar() {
    if (motGuardando) return;
    const usadas = motRows.filter(r => !motVacia(r));
    if (!usadas.length) return;
    const vistos = {};
    let hayError = false;
    usadas.forEach(r => {
        r.error = '';
        if (!r.codigo.trim()) r.error = 'Falta el código del paquete.';
        else if (!motCodigoOk(r.codigo)) r.error = 'El código de paquete DPD debe tener 14 números' + ` (tiene ${r.codigo.trim().length}).`;
        else if (!r.motivo.trim()) r.error = 'Falta el motivo de devolución.';
        else if (vistos[r.codigo.trim().toLowerCase()]) r.error = 'Este código está repetido en la carga.';
        vistos[r.codigo.trim().toLowerCase()] = true;
        if (r.error) hayError = true;
    });
    motRows.forEach(motPintarFila);
    if (hayError) { const e = document.querySelector('#mot-rows .border-red-600'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'center' }); return; }
    motGuardando = true; motActualizarResumen();
    const depo = selectedDepot;
    let ts = Date.now();
    for (const r of usadas) {
        const id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const hora = getFormattedNow();
        const codigo = r.codigo.trim(), motivo = r.motivo.replace(/\s+/g, ' ').trim();
        const pre = n => String(++ts).padStart(13, '0');
        await syncEnqueue(`q-${pre()}-reg-motivos-${id}`, { tipo: 'reg', modulo: 'motivos', depo, id, hora, codigo, motivo, fotos: r.fotos.length });
        for (let i = 0; i < r.fotos.length; i++) {
            await syncEnqueue(`q-${pre()}-foto-motivos-${id}-${i + 1}`, { tipo: 'foto', modulo: 'motivos', depo, id, hora, codigo, n: i + 1, base64: r.fotos[i].base64 });
        }
        motRecordar(motivo);
        if (typeof actSumar === 'function') actSumar('motivos', 1);
    }
    const n = usadas.length;
    motReset();
    motAgregarFila('');
    motPintarSugerencias();
    motActualizarResumen();
    toast(`${n} ${n === 1 ? 'paquete guardado' : 'paquetes guardados'}. Se envían solos (las fotos pueden tardar con poca señal).`);
    document.documentElement.scrollTop = 0; document.body.scrollTop = 0;
}
