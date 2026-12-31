/* DPD Argentina · avanzado.js · Controles avanzados (despacho y devoluciones): los paquetes se escanean y quedan en el PDF */
(window.DPD_FILES = window.DPD_FILES || {})['avanzado'] = '1.4';

const ADV_MAX = 2000;
const ADV = {
    dispatch: { on: false, manual: false, codes: [], pk: 'packagesCount', flag: 'dispAdv', area: 'dispCodes', slot: 'adv-slot-dispatch', titulo: 'title-dispatch-form', simple: 'Control de despacho', avanzado: 'Control de despacho', validar: () => validateDispatchForm() },
    returns:  { on: false, manual: false, codes: [], pk: 'retPackagesCount', flag: 'retAdv', area: 'retCodes', slot: 'adv-slot-returns', titulo: 'title-returns-form', simple: 'Control de devoluciones', avanzado: 'Control de devoluciones', validar: () => validateReturnsForm() },
    remito:   { on: false, manual: false, codes: [], pk: 'remitoPackagesCount', flag: 'remitoAdv', area: 'remitoCodes', slot: 'adv-slot-remito', titulo: 'title-remito-form', simple: 'Remito de despacho', avanzado: 'Remito de despacho', validar: () => validateRemitoForm() },
    valor:    { on: false, manual: false, codes: [], pk: 'valorPackagesCount', flag: 'valorAdv', area: 'valorCodes', slot: 'adv-slot-valor', titulo: 'title-valor-form', simple: 'Paquetes de valor', avanzado: 'Paquetes de valor', noManual: true, validar: () => validateValorForm() }
};
const ADV_FLAGS = ['dispAdv', 'retAdv', 'remitoAdv', 'valorAdv'];      // campos ocultos que no cuentan como "datos escritos" para los borradores

const advActivo = flow => !!(ADV[flow] && ADV[flow].on);
const advCodigos = flow => ADV[flow].codes.slice();

function advInyectar() {
    Object.keys(ADV).forEach(flow => {
        const c = ADV[flow], slot = document.getElementById(c.slot);
        if (!slot || slot.dataset.listo) return;
        slot.dataset.listo = '1';
        slot.innerHTML = `
            <input type="hidden" id="${c.flag}" value="">
            <textarea id="${c.area}" class="hidden" tabindex="-1" aria-hidden="true"></textarea>
            <div id="adv-box-${flow}" class="hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-bold uppercase tracking-wider text-neutral-300"><i class="fa-solid fa-barcode text-red-500 mr-1.5"></i>Paquetes escaneados</span>
                    <span id="adv-count-${flow}" class="text-sm font-bold text-white">0</span>
                </div>
                <div class="flex gap-2">
                    <input type="text" id="adv-scan-${flow}" inputmode="text" autocomplete="off" autocapitalize="off" enterkeyhint="done" placeholder="Escaneá o escribí la etiqueta" class="flex-grow min-w-0 bg-neutral-950 border border-neutral-800 focus:border-red-600 rounded-xl py-3 px-3 text-white text-sm tracking-wide placeholder-neutral-600 outline-none">
                    <button type="button" onclick="advCamara('${flow}')" class="shrink-0 w-12 rounded-xl bg-red-600 text-white text-lg active:bg-red-700" title="Escanear con la cámara"><i class="fa-solid fa-camera"></i></button>
                </div>
                <p id="adv-msg-${flow}" class="text-[11px] min-h-[1rem]"></p>
                <p id="adv-man-${flow}" class="hidden text-[11px] text-amber-400"></p>
                <div id="adv-list-${flow}" class="space-y-1 max-h-72 overflow-y-auto"></div>
                <button type="button" id="adv-clear-${flow}" onclick="advVaciar('${flow}')" class="hidden w-full py-2 bg-neutral-800 border border-neutral-700 text-neutral-300 text-[11px] font-semibold rounded-xl">Vaciar la lista</button>
            </div>`;
        const inp = document.getElementById('adv-scan-' + flow);
        dpdAtarCampo(inp, {
            onCodigo: cod => { advAgregar(flow, cod); inp.value = ''; inp.focus(); },
            onEdit: () => { advMsg(flow, '', ''); },
            onError: msg => { advMsg(flow, msg, 'err'); inp.focus(); }
        }, { permisivo: true });
        const pk = document.getElementById(c.pk);
        pk.addEventListener('input', () => {
            if (!c.on || c.noManual || pk.value === '') return;
            c.manual = pk.value !== String(c.codes.length); advRender(flow, false); c.validar();
        });
        pk.addEventListener('change', () => { if (c.on && pk.value.trim() === '') { c.manual = false; advRender(flow, false); c.validar(); } });
    });
}
function advMsg(flow, texto, tipo) {
    const el = document.getElementById('adv-msg-' + flow); if (!el) return;
    el.textContent = texto;
    el.className = 'text-[11px] min-h-[1rem] ' + (tipo === 'err' ? 'text-red-400 font-semibold' : tipo === 'ok' ? 'text-emerald-400' : 'text-neutral-500');
}
function advAgregar(flow, cod) {
    const c = ADV[flow];
    if (c.codes.includes(cod)) { advMsg(flow, `Ya estaba escaneado: ${cod}`, 'err'); dpdBip(false); return false; }
    if (c.codes.length >= ADV_MAX) { advMsg(flow, `Máximo ${ADV_MAX} paquetes por planilla.`, 'err'); dpdBip(false); return false; }
    c.codes.push(cod);
    dpdBip(true);
    advMsg(flow, `Leído: ${cod}`, 'ok');
    advRender(flow, true);
    return true;
}
function advAuto(flow) { ADV[flow].manual = false; advRender(flow, true); }
function advQuitar(flow, i) { const c = ADV[flow]; c.codes.splice(i, 1); advRender(flow, true); }
function advVaciar(flow) {
    if (!ADV[flow].codes.length) return;
    if (!confirm('¿Vaciar la lista de paquetes escaneados?')) return;
    ADV[flow].codes = []; advRender(flow, true);
}

// Muestra/oculta el bloque, deja el total en el campo "Paquetes" y guarda el estado en los campos ocultos (así viaja con los borradores)
function advRender(flow, cambio) {
    const c = ADV[flow];
    const box = document.getElementById('adv-box-' + flow); if (!box) return;
    box.classList.toggle('hidden', !c.on);
    const pk = document.getElementById(c.pk);
    if (pk) {
        pk.readOnly = !!c.noManual;
        pk.maxLength = c.on ? 4 : (flow === 'dispatch' ? 3 : 4);
        pk.placeholder = c.on ? 'Automático' : (flow === 'dispatch' ? 'Máx 999' : 'Ej. 12');
        if (c.on && !c.manual) pk.value = c.codes.length ? String(c.codes.length) : '';
        const man = document.getElementById('adv-man-' + flow);
        if (man) {
            man.classList.toggle('hidden', !(c.on && c.manual));
            man.innerHTML = `Total cargado a mano (${String(pk.value).replace(/\D/g, "")}). Escaneados: ${c.codes.length}. <button type="button" onclick="advAuto('${flow}')" class="underline font-semibold">Usar el total escaneado</button>`;
        }
    }
    const t = document.getElementById(c.titulo); if (t) t.textContent = c.on ? c.avanzado : c.simple;
    document.getElementById(c.flag).value = c.on ? '1' : '';
    document.getElementById(c.area).value = c.on ? c.codes.join('\n') : '';
    if (c.on) {
        document.getElementById('adv-count-' + flow).textContent = String(c.codes.length);
        document.getElementById('adv-list-' + flow).innerHTML = c.codes.map((cod, i) => ({ cod, i })).reverse().map(({ cod, i }) =>
            `<div class="flex items-center justify-between bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-1.5"><span class="text-[10px] text-neutral-500 w-9">${String(i + 1).padStart(3, '0')}</span><span class="flex-grow font-mono text-sm text-white tracking-wide">${cod}</span><button type="button" onclick="advQuitar('${flow}',${i})" class="text-neutral-500 hover:text-red-400 px-1.5" title="Quitar"><i class="fa-solid fa-xmark"></i></button></div>`).join('');
        document.getElementById('adv-clear-' + flow).classList.toggle('hidden', c.codes.length < 2);
    }
    if (cambio) {
        c.validar();
        if (typeof scheduleDraftSave === 'function') scheduleDraftSave();
    }
}
// Carga el modo y los paquetes (al entrar desde el menú, al retomar un borrador o al editar un registro)
function advLoad(flow, on, codes, nuevo) {
    const c = ADV[flow];
    const pk = document.getElementById(c.pk);
    if (nuevo && pk) pk.value = '';
    c.on = !!on;
    c.codes = on ? (codes || []).filter(x => x.length >= 5).filter((x, i, a) => a.indexOf(x) === i) : [];
    // si el total escrito no coincide con lo escaneado, es un total cargado a mano
    c.manual = !!(on && pk && pk.value.trim() !== '' && pk.value.trim() !== String(c.codes.length));
    advRender(flow, false);
    c.validar();
    if (c.on) setTimeout(() => { const i = document.getElementById('adv-scan-' + flow); if (i && currentView && /-form$/.test(currentView)) i.focus(); }, 80);
}
function advDesdeCampos(flow) {
    const c = ADV[flow];
    const on = (document.getElementById(c.flag) || {}).value === '1';
    advLoad(flow, on, String((document.getElementById(c.area) || {}).value || '').split(/\s+/).filter(Boolean));
}
function advResetTodo() { Object.keys(ADV).forEach(f => advLoad(f, false, [], true)); }

// Desde los mosaicos del menú
function abrirControl(flow, avanzado) {
    advLoad(flow, !!avanzado, [], true);
    navTo({ dispatch: 'dispatch-form', returns: 'returns-form', remito: 'remito-form', valor: 'valor-form' }[flow]);
}

// ---- datos que viajan al servidor y vuelven al editar ----
function advColumnas(flow, bucket, pdfName) {
    const a = bucket && bucket.adv && bucket.adv[pdfName];
    return a ? ['Avanzado', a.codes.join(' ')] : ['Simple', ''];
}
// cámara del celular: cada lectura entra como si se hubiera escaneado con el lector
function advCamara(flow) {
    camAbrir({ permisivo: true, titulo: 'Escanear paquetes', onCodigo: cod => advAgregar(flow, cod) });
}
function advModoFila(flow) { return advActivo(flow) ? ['Avanzado', advCodigos(flow).join(' ')] : ['Simple', '']; }
function advInfoDeFilaServidor(flow, row) {
    const h = MODULE_CONFIG[flow].headers;
    const modo = String(row[h.indexOf('Modo')] || '');
    const codes = String(row[h.indexOf('CodigosPaquetes')] || '').split(/\s+/).filter(Boolean);
    return { modo, codes };
}
function advCargarInfo(flow, info) {
    advLoad(flow, !!(info && info.modo === 'Avanzado'), info ? info.codes : []);
}
window.addEventListener('DOMContentLoaded', advInyectar);
if (document.readyState !== 'loading') advInyectar();
