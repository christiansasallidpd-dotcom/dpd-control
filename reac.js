/* DPD Argentina · reac.js · Paquetes reacondicionados: por paquete, EAN dañados con cantidad y fotos */
(window.DPD_FILES = window.DPD_FILES || {})['reac'] = '8.4';

const REAC_MAX_FOTOS = 7;
const REAC_MAX_PAQUETES = 60;
let reacPaquetes = [];     // [{ id, paquete, ref, obs, items: [{ id, ean, cant }], fotos: [{ base64, url }], error }]
let reacSeq = 0;
let reacGuardando = false;

function openReacView() {
    if (!requirePermiso('reacondicionados')) return;
    if (!VALID_DEPOTS.includes(selectedDepot)) { alert('Tu usuario no tiene un depósito asignado. Consultá con el administrador.'); return; }
    navTo('reac');
}

const reacQ = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const reacPaqOk = t => /^\d{14}$/.test(String(t).trim());
const reacEanOk = t => /^\d{8,14}$/.test(String(t).trim());
const reacCantOk = t => /^\d{1,4}$/.test(String(t).trim()) && parseInt(t, 10) >= 1;
const reacItemVacio = it => !it.ean.trim() && !it.cant.trim();
const reacPaqVacio = p => !p.caja && !p.paquete.trim() && !p.ref.trim() && !p.obs.trim() && !p.fotos.length && p.items.every(reacItemVacio);
function reacPaq(id) { return reacPaquetes.find(p => p.id === id) || null; }
function reacItem(pid, iid) { const p = reacPaq(pid); return p ? (p.items.find(i => i.id === iid) || null) : null; }

function reacHayDatos() { return reacPaquetes.some(p => !reacPaqVacio(p)); }
function reacReset() {
    reacPaquetes.forEach(p => p.fotos.forEach(f => { try { URL.revokeObjectURL(f.url); } catch (_) {} }));
    reacPaquetes = [];
    const box = document.getElementById('reac-paquetes');
    if (box) box.innerHTML = '';
    reacGuardando = false;
}
function onEnterReac() {
    if (!reacPaquetes.length) reacAgregarPaquete(false);
    reacResumen();
}

// ---------- paquetes ----------
function reacAgregarPaquete(enfocar) {
    if (reacPaquetes.length >= REAC_MAX_PAQUETES) { toast(`Máximo ${REAC_MAX_PAQUETES} paquetes por carga: guardá y seguí con otra.`); return null; }
    const p = { id: 'p' + (++reacSeq), paquete: '', ref: '', obs: '', caja: false, items: [], fotos: [], error: '' };
    p.items.push({ id: 'i' + (++reacSeq), ean: '', cant: '' });
    reacPaquetes.push(p);
    const el = document.createElement('div');
    el.id = 'reac-paq-' + p.id;
    document.getElementById('reac-paquetes').appendChild(el);
    reacPintar(p);
    if (enfocar) { const i = document.getElementById('reac-paquete-' + p.id); if (i) i.focus(); }
    reacResumen();
    return p;
}
function reacPintar(p) {
    const el = document.getElementById('reac-paq-' + p.id);
    if (!el) return;
    const n = reacPaquetes.indexOf(p) + 1;
    el.className = 'bg-neutral-900 border ' + (p.error ? 'border-red-600' : 'border-neutral-800') + ' rounded-2xl p-3 space-y-2';
    const miniaturas = p.fotos.map((f, i) => `<div class="relative"><img src="${f.url}" alt="Foto ${i + 1}" class="w-14 h-14 object-cover rounded-lg border border-neutral-700"><button type="button" onclick="reacQuitarFoto('${p.id}',${i})" class="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white text-[10px] leading-5 text-center"><i class="fa-solid fa-xmark"></i></button></div>`).join('');
    const botonFoto = p.fotos.length < REAC_MAX_FOTOS
        ? `<label class="w-14 h-14 flex flex-col items-center justify-center rounded-lg border border-dashed border-red-700/70 text-neutral-300 text-[10px] font-semibold cursor-pointer active:bg-neutral-800"><i class="fa-solid fa-camera text-base mb-0.5"></i>Foto<input type="file" accept="image/*" capture="environment" class="hidden" onchange="reacFoto('${p.id}',this)"></label>` : '';
    el.innerHTML = `
        <div class="flex items-center justify-between">
            <span class="text-[11px] font-bold uppercase tracking-wider text-red-400">Paquete ${n}</span>
            <button type="button" onclick="reacQuitarPaquete('${p.id}')" class="text-neutral-500 hover:text-red-400 text-xs px-2 py-1" title="Quitar este paquete"><i class="fa-solid fa-trash-can"></i></button>
        </div>
        <div class="flex gap-1.5"><input type="text" id="reac-paquete-${p.id}" value="${reacQ(p.paquete)}" inputmode="text" autocomplete="off" autocapitalize="off" enterkeyhint="next" placeholder="Escaneá o escribí la etiqueta DPD" onkeydown="reacTecla(event,'${p.id}','paquete')" class="flex-grow min-w-0 w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 rounded-xl py-2.5 px-3 text-white text-sm placeholder-neutral-600 outline-none"><button type="button" tabindex="-1" onclick="reacCamara('${p.id}')" class="shrink-0 w-10 rounded-lg bg-neutral-800 border border-neutral-700 text-neutral-300 active:bg-neutral-700" title="Escanear con la cámara"><i class="fa-solid fa-camera text-sm"></i></button></div>
        <input type="text" id="reac-ref-${p.id}" value="${reacQ(p.ref)}" maxlength="40" autocomplete="off" enterkeyhint="next" placeholder="N° de referencia del cliente" oninput="reacSet('${p.id}','ref',this.value)" onkeydown="reacTecla(event,'${p.id}','ref')" class="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 rounded-xl py-2.5 px-3 text-white text-sm placeholder-neutral-600 outline-none">
        <label class="flex items-center gap-2 pt-1 cursor-pointer"><input type="checkbox" ${p.caja ? 'checked' : ''} onchange="reacSetCaja('${p.id}', this.checked)" class="w-4 h-4 accent-red-600"><span class="text-xs text-neutral-200 font-semibold">Solo se cambió la caja (sin EAN)</span></label>
        <div class="pt-1 ${p.caja ? 'hidden' : ''}"><span class="text-[11px] text-neutral-400">Productos dañados (código EAN y cantidad)</span></div>
        <div id="reac-items-${p.id}" class="space-y-1.5 ${p.caja ? 'hidden' : ''}"></div>
        <button type="button" onclick="reacAgregarItem('${p.id}', true)" class="w-full py-1.5 bg-neutral-950 border border-dashed border-neutral-700 text-neutral-300 text-xs font-semibold rounded-xl active:bg-neutral-800"><i class="fa-solid fa-plus mr-1"></i>Agregar otro EAN</button>
        <div class="flex items-center gap-2 flex-wrap pt-1">${miniaturas}${botonFoto}<span class="text-[10px] text-neutral-500">${p.fotos.length ? p.fotos.length + '/' + REAC_MAX_FOTOS + ' fotos' : 'Fotos obligatorias (1 a ' + REAC_MAX_FOTOS + ')'}</span></div>
        <input type="text" id="reac-obs-${p.id}" value="${reacQ(p.obs)}" maxlength="100" autocomplete="off" placeholder="Observaciones (ej. faltan productos)" oninput="reacSet('${p.id}','obs',this.value)" class="w-full bg-neutral-950 border border-neutral-800 focus:border-red-600 rounded-xl py-2.5 px-3 text-white text-sm placeholder-neutral-600 outline-none">
        <p class="text-[11px] text-red-400 ${p.error ? '' : 'hidden'}">${escapeHtml(p.error || '')}</p>`;
    p.items.forEach(it => reacItemEl(p, it));
    const inp = document.getElementById('reac-paquete-' + p.id);
    if (inp && typeof dpdAtarCampo === 'function') {
        dpdAtarCampo(inp, {
            onCodigo: c => reacAceptarCodigo(p.id, c),
            onEdit: d => { p.paquete = d; reacResumen(); },
            onError: msg => { p.paquete = ''; p.error = msg; reacPintar(p); const i = document.getElementById('reac-paquete-' + p.id); if (i) i.focus(); reacResumen(); }
        });
    }
}
// Llega un código válido (escaneado o escrito): se guarda y se avisa si ya estaba cargado en esta carga
function reacCamara(pid) {
    camAbrir({ titulo: 'Escanear paquete', continuo: false, onCodigo: cod => {
        if (reacPaquetes.some(x => x.id !== pid && x.paquete === cod)) return false;
        reacAceptarCodigo(pid, cod); const i = document.getElementById('reac-paquete-' + pid); if (i) i.value = cod; return true;
    } });
}
function reacAceptarCodigo(pid, codigo) {
    const p = reacPaq(pid); if (!p) return;
    if (reacPaquetes.some(x => x !== p && x.paquete === codigo)) {
        p.paquete = ''; p.error = 'Este paquete ya está cargado (' + codigo + ').';
        if (typeof dpdBip === 'function') dpdBip(false);
        reacPintar(p); const i = document.getElementById('reac-paquete-' + pid); if (i) i.focus(); reacResumen();
        return;
    }
    p.paquete = codigo; p.error = '';
    if (typeof dpdBip === 'function') dpdBip(true);
    const r = document.getElementById('reac-ref-' + pid); if (r) r.focus();
    reacResumen();
}
function reacSetCaja(pid, on) {
    const p = reacPaq(pid); if (!p) return;
    p.caja = !!on; p.error = '';
    reacPintar(p); reacResumen();
}
function reacSet(pid, campo, v) {
    const p = reacPaq(pid); if (!p) return;
    p[campo] = v;
    reacResumen();
}
function reacTecla(e, pid, campo) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const p = reacPaq(pid); if (!p) return;
    if (campo === 'paquete') { const r = document.getElementById('reac-ref-' + pid); if (r) r.focus(); return; }
    const i = document.getElementById('reac-ean-' + p.items[0].id); if (i) i.focus();
}
function reacQuitarPaquete(pid) {
    const p = reacPaq(pid); if (!p) return;
    if (!reacPaqVacio(p) && !confirm('¿Quitar este paquete de la carga?')) return;
    p.fotos.forEach(f => { try { URL.revokeObjectURL(f.url); } catch (_) {} });
    reacPaquetes.splice(reacPaquetes.indexOf(p), 1);
    const el = document.getElementById('reac-paq-' + pid); if (el) el.remove();
    if (!reacPaquetes.length) reacAgregarPaquete(false);
    reacPaquetes.forEach(x => { const t = document.querySelector(`#reac-paq-${x.id} span`); if (t) t.textContent = 'Paquete ' + (reacPaquetes.indexOf(x) + 1); });
    reacResumen();
}

// ---------- EAN y cantidades ----------
function reacItemEl(p, it) {
    const box = document.getElementById('reac-items-' + p.id);
    if (!box) return;
    const el = document.createElement('div');
    el.id = 'reac-item-' + it.id;
    el.className = 'flex items-center gap-2';
    el.innerHTML = `
        <input type="text" id="reac-ean-${it.id}" value="${reacQ(it.ean)}" inputmode="numeric" maxlength="14" autocomplete="off" enterkeyhint="next" placeholder="Código EAN" oninput="reacSetEan('${p.id}','${it.id}',this)" onkeydown="reacTeclaItem(event,'${p.id}','${it.id}','ean')" class="flex-grow min-w-0 bg-neutral-950 border border-neutral-800 focus:border-red-600 rounded-lg py-2 px-2.5 text-white text-sm tracking-wide placeholder-neutral-600 outline-none">
        <input type="text" id="reac-cant-${it.id}" value="${reacQ(it.cant)}" inputmode="numeric" maxlength="4" autocomplete="off" enterkeyhint="next" placeholder="Cant." oninput="reacSetCant('${p.id}','${it.id}',this)" onkeydown="reacTeclaItem(event,'${p.id}','${it.id}','cant')" class="shrink-0 w-16 bg-neutral-950 border border-neutral-800 focus:border-red-600 rounded-lg py-2 px-2 text-white text-sm text-center placeholder-neutral-600 outline-none">
        <button type="button" onclick="reacQuitarItem('${p.id}','${it.id}')" class="shrink-0 text-neutral-600 hover:text-red-400 text-xs px-1" title="Quitar"><i class="fa-solid fa-xmark"></i></button>`;
    box.appendChild(el);
}
function reacAgregarItem(pid, enfocar) {
    const p = reacPaq(pid); if (!p) return null;
    if (p.items.length >= 40) { toast('Máximo 40 EAN por paquete.'); return null; }
    const it = { id: 'i' + (++reacSeq), ean: '', cant: '' };
    p.items.push(it);
    reacItemEl(p, it);
    if (enfocar) { const i = document.getElementById('reac-ean-' + it.id); if (i) i.focus(); }
    reacResumen();
    return it;
}
function reacSetEan(pid, iid, input) {
    const p = reacPaq(pid), it = reacItem(pid, iid); if (!it) return;
    const limpio = input.value.replace(/\D/g, '');
    if (limpio !== input.value) input.value = limpio;
    it.ean = limpio;
    // con un EAN completo (13 dígitos) se salta solo a la cantidad, como hace el lector
    if (limpio.length === 13) { const c = document.getElementById('reac-cant-' + iid); if (c) c.focus(); }
    reacResumen();
}
function reacSetCant(pid, iid, input) {
    const it = reacItem(pid, iid); if (!it) return;
    const limpio = input.value.replace(/\D/g, '');
    if (limpio !== input.value) input.value = limpio;
    it.cant = limpio;
    reacResumen();
}
function reacTeclaItem(e, pid, iid, campo) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const p = reacPaq(pid), it = reacItem(pid, iid); if (!p || !it) return;
    if (campo === 'ean') { const c = document.getElementById('reac-cant-' + iid); if (c) c.focus(); return; }
    const i = p.items.indexOf(it);
    const sig = i < p.items.length - 1 ? p.items[i + 1] : (reacEanOk(it.ean) && reacCantOk(it.cant) ? reacAgregarItem(pid, false) : null);
    if (sig) { const el = document.getElementById('reac-ean-' + sig.id); if (el) el.focus(); }
}
function reacQuitarItem(pid, iid) {
    const p = reacPaq(pid), it = reacItem(pid, iid); if (!p || !it) return;
    p.items.splice(p.items.indexOf(it), 1);
    const el = document.getElementById('reac-item-' + iid); if (el) el.remove();
    if (!p.items.length) reacAgregarItem(pid, false);
    reacResumen();
}

// ---------- fotos ----------
async function reacFoto(pid, input) {
    const p = reacPaq(pid);
    const file = input.files && input.files[0];
    input.value = '';
    if (!p || !file || p.fotos.length >= REAC_MAX_FOTOS) return;
    try { p.fotos.push(await fotoComprimir(file)); p.error = ''; }
    catch (_) { p.error = 'No se pudo leer la foto. Probá sacarla de nuevo.'; }
    reacPintar(p);
    reacResumen();
}
function reacQuitarFoto(pid, i) {
    const p = reacPaq(pid); if (!p || !p.fotos[i]) return;
    try { URL.revokeObjectURL(p.fotos[i].url); } catch (_) {}
    p.fotos.splice(i, 1);
    reacPintar(p);
    reacResumen();
}

// ---------- guardar ----------
function reacProblema(p) {
    if (!p.paquete.trim()) return 'Falta el N° de paquete.';
    if (!reacPaqOk(p.paquete)) return `El N° de paquete DPD debe tener 14 números (tiene ${p.paquete.trim().length}).`;
    const items = p.caja ? [] : p.items.filter(it => !reacItemVacio(it));
    if (!p.caja && !items.length) return 'Cargá al menos un EAN con su cantidad, o marcá "Solo se cambió la caja".';
    const vistos = {};
    for (const it of items) {
        if (!reacEanOk(it.ean)) return `El EAN "${it.ean || '—'}" debe tener entre 8 y 14 números.`;
        if (!reacCantOk(it.cant)) return `Falta la cantidad dañada del EAN ${it.ean}.`;
        if (vistos[it.ean]) return `El EAN ${it.ean} está repetido: sumá las cantidades en una sola línea.`;
        vistos[it.ean] = true;
    }
    if (!p.fotos.length) return 'Falta al menos 1 foto del paquete.';
    return '';
}
function reacResumen() {
    const usados = reacPaquetes.filter(p => !reacPaqVacio(p));
    const listos = usados.filter(p => !reacProblema(p)).length;
    const el = document.getElementById('reac-resumen');
    if (el) el.textContent = usados.length ? `${listos} de ${usados.length} ${usados.length === 1 ? 'paquete listo' : 'paquetes listos'}` : 'Sin paquetes cargados';
    const b = document.getElementById('reac-guardar');
    if (b) { const off = !usados.length || reacGuardando; b.disabled = off; b.classList.toggle('opacity-50', off); }
}
function reacCodigoRegistro() {
    const d = getTodayKey().replace(/-/g, '').slice(2);
    return `REC-${d}-${Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, 'X')}`;
}
async function reacGuardar() {
    if (reacGuardando) return;
    const usados = reacPaquetes.filter(p => !reacPaqVacio(p));
    if (!usados.length) return;
    let primero = null;
    const vistos = {};
    usados.forEach(p => {
        p.error = reacProblema(p);
        const k = p.paquete.trim().toLowerCase();
        if (!p.error && vistos[k]) p.error = 'Este N° de paquete está repetido en la carga: cargalo una sola vez con todos sus EAN.';
        vistos[k] = true;
        reacPintar(p);
        if (p.error && !primero) primero = document.getElementById('reac-paq-' + p.id);
    });
    if (primero) { if (primero.scrollIntoView) primero.scrollIntoView({ block: 'center' }); return; }
    reacGuardando = true; reacResumen();
    const depo = selectedDepot;
    let ts = Date.now();
    const codigos = [];
    for (const p of usados) {
        const id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const hora = getFormattedNow();
        const pre = () => String(++ts).padStart(13, '0');
        const codigoReg = reacCodigoRegistro();
        codigos.push(codigoReg);
        const items = p.caja ? [] : p.items.filter(it => !reacItemVacio(it)).map(it => ({ ean: it.ean.trim(), cant: parseInt(it.cant, 10) }));
        const paquete = p.paquete.replace(/\s+/g, ' ').trim();
        await syncEnqueue(`q-${pre()}-reg-reac-${id}`, { tipo: 'reg', modulo: 'reac', depo, id, hora, paquete, ref: p.ref.replace(/\s+/g, ' ').trim(), obs: p.obs.replace(/\s+/g, ' ').trim(), codigoReg, items, soloCaja: !!p.caja, fotos: p.fotos.length });
        for (let i = 0; i < p.fotos.length; i++) {
            await syncEnqueue(`q-${pre()}-foto-reac-${id}-${i + 1}`, { tipo: 'foto', modulo: 'reac', depo, id, hora, codigo: paquete, n: i + 1, base64: p.fotos[i].base64 });
        }
        if (typeof actSumar === 'function') actSumar('reac', 1);
    }
    const n = usados.length;
    reacReset();
    reacAgregarPaquete(false);
    reacResumen();
    toast(n === 1 ? `Guardado. Código de registro: ${codigos[0]}` : `${n} paquetes guardados. Se envían solos (las fotos pueden tardar con poca señal).`);
    document.documentElement.scrollTop = 0; document.body.scrollTop = 0;
}
