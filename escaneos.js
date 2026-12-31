/* DPD Argentina · escaneos.js · Inventario, Búsqueda de paquetes y Búsqueda con información */
(window.DPD_FILES = window.DPD_FILES || {})['escaneos'] = '1.0';

const ESC_INV_KEY = 'dpd_inv_borrador_v1';
const ESC_BUSQ_KEY = 'dpd_busq_estado_v1';
const ESC_INFO_KEY = 'dpd_info_base_v1';
const escQ = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const escCod = s => String(s || '').trim().toUpperCase();
const escId = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function escFecha() { return getFormattedNow().split(' ')[0]; }
function escHora() { return getFormattedNow().split(' ')[1]; }
function escGuardarLS(k, o) { try { localStorage.setItem(k, JSON.stringify(o)); } catch (_) {} }
function escLeerLS(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } }

// Campo de lectura + botón de cámara. onCodigo(cod) devuelve true/false (aceptado o no)
function escCampoHtml(pref, placeholder) {
    return `<div class="flex gap-2">
        <input type="text" id="${pref}-scan" inputmode="text" autocomplete="off" autocapitalize="off" enterkeyhint="done" placeholder="${placeholder}" class="flex-grow min-w-0 bg-neutral-900 border border-neutral-700 focus:border-red-600 rounded-xl py-3 px-3 text-white text-sm tracking-wide placeholder-neutral-500 outline-none">
        <button type="button" onclick="escCamara('${pref}')" class="shrink-0 w-12 rounded-xl bg-red-600 text-white text-lg active:bg-red-700" title="Escanear con la cámara"><i class="fa-solid fa-camera"></i></button>
    </div>`;
}
const ESC = { inv: null, busq: null, info: null };   // manejadores por módulo: { alLeer(cod) -> bool }
function escAtar(pref, alLeer, msgFn) {
    ESC[pref] = alLeer;
    const inp = document.getElementById(pref + '-scan'); if (!inp) return;
    dpdAtarCampo(inp, {
        onCodigo: cod => { alLeer(cod); inp.value = ''; inp.focus(); },
        onEdit: () => msgFn('', ''),
        onError: msg => { msgFn(msg, 'err'); inp.focus(); }
    }, { permisivo: true });
}
function escCamara(pref) {
    const titulos = { inv: 'Inventario', busq: 'Búsqueda de paquetes', info: 'Búsqueda con información' };
    camAbrir({ titulo: titulos[pref] || 'Escanear', permisivo: true, continuo: true, onCodigo: cod => ESC[pref] ? ESC[pref](escCod(cod)) !== false : false });
}
function escMsg(pref, texto, tipo) {
    const el = document.getElementById(pref + '-msg'); if (!el) return;
    el.textContent = texto;
    el.className = 'text-xs min-h-[1.2rem] font-semibold ' + (tipo === 'err' ? 'text-red-400' : tipo === 'ok' ? 'text-emerald-400' : tipo === 'warn' ? 'text-amber-400' : 'text-neutral-500');
}
function escCabecera(titulo, sub) {
    return `<div class="flex items-center justify-between">
        <button type="button" onclick="backAction()" class="text-neutral-400 hover:text-white text-xs bg-neutral-900 px-3 py-1.5 rounded-lg border border-neutral-800"><i class="fa-solid fa-arrow-left mr-1"></i> Volver</button>
    </div>
    <div><h2 class="text-xl font-bold text-white">${titulo}</h2><p class="text-xs text-neutral-400">${sub}</p></div>`;
}
function escFoco(pref) { setTimeout(() => { const i = document.getElementById(pref + '-scan'); if (i) { try { i.focus(); } catch (_) {} } }, 120); }

// ====================================================================== INVENTARIO
let inv = { id: '', codes: [], operador: '', depo: '' };
function invGuardarBorrador() {
    if (!inv.codes.length) { try { localStorage.removeItem(ESC_INV_KEY); } catch (_) {} return; }
    escGuardarLS(ESC_INV_KEY, inv);
}
function invCargarBorrador() {
    const d = escLeerLS(ESC_INV_KEY);
    if (d && d.codes && d.codes.length && session && d.operador === session.operador && d.depo === selectedDepot) inv = d;
    else inv = { id: escId(), codes: [], operador: session ? session.operador : '', depo: selectedDepot };
}
function onEnterInventario() {
    const root = document.getElementById('inv-root'); if (!root) return;
    invCargarBorrador();
    root.innerHTML = escCabecera('Inventario', 'Escaneá los paquetes: la lista se va armando sola y avisa si hay repetidos') + `
    <div class="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5">
        <div class="flex items-center justify-between"><span class="text-xs font-bold uppercase tracking-wider text-neutral-300"><i class="fa-solid fa-boxes-packing text-red-500 mr-1.5"></i>Paquetes contados</span><span id="inv-count" class="text-3xl font-extrabold text-white">0</span></div>
        ${escCampoHtml('inv', 'Escaneá o escribí la etiqueta')}
        <p id="inv-msg" class="text-xs min-h-[1.2rem]"></p>
        <div id="inv-list" class="space-y-1 max-h-80 overflow-y-auto"></div>
    </div>
    <button type="button" id="inv-fin" onclick="invTerminar()" class="w-full py-3.5 bg-red-600 hover:bg-red-700 disabled:bg-neutral-900 disabled:text-neutral-600 text-white font-bold rounded-xl transition"><i class="fa-solid fa-paper-plane mr-1.5"></i> Terminar y enviar inventario</button>
    <button type="button" onclick="invVaciar()" class="w-full py-2.5 bg-neutral-800 border border-neutral-700 text-neutral-300 text-xs font-semibold rounded-xl">Empezar de cero</button>`;
    escAtar('inv', invLeer, (t, k) => escMsg('inv', t, k));
    invPintar(); escFoco('inv');
}
function invLeer(cod) {
    cod = escCod(cod);
    if (!cod) return false;
    if (inv.codes.includes(cod)) { dpdTono('dup'); escMsg('inv', `REPETIDO: ${cod}`, 'err'); invFlash(); return false; }
    if (inv.codes.length >= 20000) { dpdTono('dup'); escMsg('inv', 'Llegaste al máximo (20000). Terminá y enviá este inventario.', 'err'); return false; }
    inv.codes.push(cod); dpdTono('ok');
    escMsg('inv', `Leído: ${cod}`, 'ok');
    invGuardarBorrador(); invPintar();
    return true;
}
function invFlash() { const c = document.getElementById('inv-count'); if (!c) return; c.classList.add('text-red-500'); setTimeout(() => c.classList.remove('text-red-500'), 500); }
function invQuitar(i) { inv.codes.splice(i, 1); invGuardarBorrador(); invPintar(); }
function invPintar() {
    const c = document.getElementById('inv-count'); if (c) c.textContent = String(inv.codes.length);
    const l = document.getElementById('inv-list');
    if (l) l.innerHTML = inv.codes.map((cod, i) => ({ cod, i })).reverse().slice(0, 150).map(({ cod, i }) =>
        `<div class="flex items-center justify-between bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-1.5"><span class="text-[10px] text-neutral-500 w-10">${String(i + 1).padStart(3, '0')}</span><span class="flex-grow font-mono text-xs text-white truncate">${escQ(cod)}</span><button type="button" onclick="invQuitar(${i})" class="text-neutral-500 hover:text-red-400 px-2" title="Quitar"><i class="fa-solid fa-xmark"></i></button></div>`).join('')
        + (inv.codes.length > 150 ? `<p class="text-[11px] text-neutral-500 text-center pt-1">Se muestran los últimos 150 de ${inv.codes.length}.</p>` : '');
    const b = document.getElementById('inv-fin'); if (b) { b.disabled = !inv.codes.length; }
}
function invVaciar() {
    if (!inv.codes.length) return;
    if (!confirm('¿Empezar de cero? Se borra la lista escaneada.')) return;
    inv = { id: escId(), codes: [], operador: session.operador, depo: selectedDepot }; invGuardarBorrador(); invPintar(); escMsg('inv', '', '');
}
function invHayDatos() { return inv.codes.length > 0; }
async function invTerminar() {
    if (!inv.codes.length) return;
    if (!confirm(`Se envía el inventario con ${inv.codes.length} paquetes (${session.operador}, ${escFecha()}).\n\n¿Terminar?`)) return;
    const payload = { tipo: 'inv', id: inv.id, depo: selectedDepot, fecha: escFecha(), hora: escHora(), codigos: inv.codes.slice() };
    const n = inv.codes.length;
    await syncEnqueue('inv:' + inv.id, payload);
    if (typeof actSumar === 'function') actSumar('inventario', 1);
    inv = { id: escId(), codes: [], operador: session.operador, depo: selectedDepot }; invGuardarBorrador(); invPintar(); escMsg('inv', '', '');
    toast(`Inventario de ${n} paquetes guardado. Se envía solo.`);
    navTo('menu');
}

// ====================================================================== BÚSQUEDA DE PAQUETES
let bq = { id: '', lista: [], encontrados: [], extras: [], actualizado: '', operador: '', depo: '', error: '' };
function bqGuardar() { if (bq.lista.length) escGuardarLS(ESC_BUSQ_KEY, bq); }
function bqSet() { return new Set(bq.encontrados); }
async function onEnterBusqueda() {
    const root = document.getElementById('busq-root'); if (!root) return;
    const d = escLeerLS(ESC_BUSQ_KEY);
    if (d && d.lista && d.lista.length && session && d.operador === session.operador && d.depo === selectedDepot) bq = d;
    else bq = { id: escId(), lista: [], encontrados: [], extras: [], actualizado: '', operador: session ? session.operador : '', depo: selectedDepot, error: '' };
    root.innerHTML = escCabecera('Búsqueda de paquetes', 'Escaneá: avisa con un sonido distinto cuando el paquete está en la lista buscada') + `
    <div class="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5">
        <div class="grid grid-cols-3 gap-2 text-center">
            <div class="bg-neutral-950 border border-neutral-800 rounded-xl py-2"><div id="bq-n-faltan" class="text-2xl font-extrabold text-white">0</div><div class="text-[10px] uppercase tracking-wider text-neutral-400">Faltan</div></div>
            <div class="bg-emerald-950/40 border border-emerald-700/50 rounded-xl py-2"><div id="bq-n-enc" class="text-2xl font-extrabold text-emerald-400">0</div><div class="text-[10px] uppercase tracking-wider text-emerald-300">Encontrados</div></div>
            <div class="bg-neutral-950 border border-neutral-800 rounded-xl py-2"><div id="bq-n-extra" class="text-2xl font-extrabold text-amber-400">0</div><div class="text-[10px] uppercase tracking-wider text-neutral-400">Fuera de lista</div></div>
        </div>
        ${escCampoHtml('busq', 'Escaneá o escribí la etiqueta')}
        <div id="busq-banner" class="hidden rounded-xl px-3 py-3 text-center font-bold text-sm"></div>
        <p id="busq-msg" class="text-xs min-h-[1.2rem]"></p>
        <p id="bq-estado" class="text-[11px] text-neutral-500"></p>
        <div id="bq-list" class="space-y-1 max-h-80 overflow-y-auto"></div>
    </div>
    <button type="button" id="bq-fin" onclick="bqTerminar()" class="w-full py-3.5 bg-red-600 hover:bg-red-700 disabled:bg-neutral-900 disabled:text-neutral-600 text-white font-bold rounded-xl transition"><i class="fa-solid fa-flag-checkered mr-1.5"></i> Terminar búsqueda y enviar resultado</button>
    <button type="button" id="bq-recargar" onclick="bqRecargar(true)" class="w-full py-2.5 bg-neutral-800 border border-neutral-700 text-neutral-300 text-xs font-semibold rounded-xl">Recargar la lista a buscar (empieza de cero)</button>`;
    escAtar('busq', bqLeer, (t, k) => escMsg('busq', t, k));
    bqPintar();
    if (!bq.lista.length) await bqRecargar(false);
    escFoco('busq');
}
async function bqRecargar(pedir) {
    if (pedir && (bq.encontrados.length || bq.extras.length) && !confirm('Se descarta lo escaneado hasta ahora y se vuelve a cargar la lista.\n\n¿Seguir?')) return;
    const est = document.getElementById('bq-estado'); if (est) est.textContent = 'Cargando la lista…';
    const j = await apiGet({ accion: 'busq_lista' });
    if (!j.ok) {
        if (est) est.textContent = j.error === 'red' ? 'Sin conexión: se necesita señal para cargar la lista.' : (j.error === 'permiso' ? 'Tu usuario no tiene permiso para este módulo.' : 'No se pudo cargar la lista (' + j.error + ').');
        return;
    }
    bq = { id: escId(), lista: j.codigos || [], encontrados: [], extras: [], actualizado: j.actualizado || '', operador: session.operador, depo: selectedDepot, error: '' };
    bqGuardar(); bqPintar();
    if (!bq.lista.length && est) est.textContent = 'La lista está vacía: cargá los códigos en la hoja "Busqueda_lista" del compartido.';
}
function bqLeer(cod) {
    cod = escCod(cod);
    if (!cod) return false;
    const banner = document.getElementById('busq-banner');
    const show = (txt, cls) => { if (!banner) return; banner.textContent = txt; banner.className = 'rounded-xl px-3 py-3 text-center font-bold text-sm ' + cls; };
    if (!bq.lista.length) { escMsg('busq', 'No hay lista cargada para buscar.', 'err'); dpdTono('dup'); return false; }
    if (bqSet().has(cod)) { dpdTono('dup'); show(`YA ENCONTRADO: ${cod}`, 'bg-neutral-800 text-neutral-200 border border-neutral-600'); escMsg('busq', '', ''); return false; }
    if (bq.lista.includes(cod)) {
        bq.encontrados.push(cod); dpdTono('hit');
        show(`ENCONTRADO: ${cod}`, 'bg-emerald-600 text-white');
        escMsg('busq', '', '');
        bqGuardar(); bqPintar();
        return true;
    }
    if (bq.extras.includes(cod)) { dpdTono('dup'); show(`Ya escaneado (no está en la lista): ${cod}`, 'bg-neutral-800 text-neutral-200 border border-neutral-600'); return false; }
    bq.extras.push(cod); dpdTono('ok');
    show(`NO está en la lista: ${cod}`, 'bg-amber-600/90 text-white');
    bqGuardar(); bqPintar();
    return true;
}
function bqPintar() {
    const enc = bqSet();
    const pend = bq.lista.filter(c => !enc.has(c));
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = String(v); };
    set('bq-n-faltan', pend.length); set('bq-n-enc', bq.encontrados.length); set('bq-n-extra', bq.extras.length);
    const est = document.getElementById('bq-estado');
    if (est && bq.lista.length) est.textContent = `Lista de ${bq.lista.length} paquetes${bq.actualizado ? ' · cargada ' + bq.actualizado.slice(11, 16) : ''}`;
    const l = document.getElementById('bq-list');
    if (l) {
        const fila = (c, cls, ico) => `<div class="flex items-center gap-2 rounded-lg px-2.5 py-1.5 border ${cls}"><i class="fa-solid ${ico} text-xs"></i><span class="font-mono text-xs truncate">${escQ(c)}</span></div>`;
        l.innerHTML = pend.slice(0, 100).map(c => fila(c, 'bg-neutral-950 border-neutral-800 text-white', 'fa-magnifying-glass text-neutral-500')).join('')
            + (pend.length > 100 ? `<p class="text-[11px] text-neutral-500 text-center py-1">y ${pend.length - 100} más por buscar…</p>` : '')
            + bq.encontrados.slice().reverse().map(c => fila(c, 'bg-emerald-950/40 border-emerald-700/50 text-emerald-300', 'fa-circle-check text-emerald-400')).join('')
            + bq.extras.slice().reverse().map(c => fila(c, 'bg-amber-950/30 border-amber-700/40 text-amber-300', 'fa-circle-question text-amber-400')).join('');
    }
    const b = document.getElementById('bq-fin'); if (b) b.disabled = !bq.lista.length || (!bq.encontrados.length && !bq.extras.length);
}
function bqHayDatos() { return bq.encontrados.length > 0 || bq.extras.length > 0; }
async function bqTerminar() {
    const enc = bqSet(), faltan = bq.lista.filter(c => !enc.has(c));
    if (!confirm(`Se envía el resultado:\n• Encontrados: ${bq.encontrados.length}\n• No encontrados: ${faltan.length}\n• Fuera de la lista: ${bq.extras.length}\n\n¿Terminar la búsqueda?`)) return;
    await syncEnqueue('busq:' + bq.id, { tipo: 'busq', id: bq.id, depo: selectedDepot, fecha: escFecha(), hora: escHora(), encontrados: bq.encontrados.slice(), faltantes: faltan, extras: bq.extras.slice() });
    if (typeof actSumar === 'function') actSumar('busqueda', 1);
    bq = { id: escId(), lista: [], encontrados: [], extras: [], actualizado: '', operador: session.operador, depo: selectedDepot, error: '' };
    try { localStorage.removeItem(ESC_BUSQ_KEY); } catch (_) {}
    toast('Resultado de la búsqueda guardado. Se envía solo.');
    navTo('menu');
}

// ====================================================================== BÚSQUEDA CON INFORMACIÓN
let inf = { perfil: '', perfiles: [], columnas: [], datos: {}, actualizado: '', total: 0, faltantes: [], error: '', ultimos: [] };
function infCargarCache(perfil) {
    const c = escLeerLS(ESC_INFO_KEY);
    if (c && c.datos && (!perfil || c.perfil === perfil)) { inf = Object.assign({ ultimos: [] }, c, { ultimos: inf.ultimos || [] }); return true; }
    return false;
}
async function onEnterInfo() {
    const root = document.getElementById('info-root'); if (!root) return;
    root.innerHTML = escCabecera('Búsqueda con información', 'Escaneá un paquete y mirá los datos que corresponden') + `
    <div class="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5">
        <div id="info-perfiles" class="hidden"></div>
        ${escCampoHtml('info', 'Escaneá o escribí la etiqueta')}
        <p id="info-msg" class="text-xs min-h-[1.2rem]"></p>
        <div id="info-card"></div>
        <div class="flex items-center justify-between gap-2"><p id="info-estado" class="text-[11px] text-neutral-500"></p><button type="button" onclick="infActualizar(inf.perfil)" class="shrink-0 text-[11px] font-semibold text-neutral-300 bg-neutral-800 border border-neutral-700 rounded-lg px-2.5 py-1.5"><i class="fa-solid fa-rotate mr-1"></i>Actualizar base</button></div>
        <div id="info-hist" class="space-y-1"></div>
    </div>`;
    escAtar('info', infLeer, (t, k) => escMsg('info', t, k));
    inf.ultimos = [];
    const hay = infCargarCache('');
    infPintarEstado();
    if (navigator.onLine) await infActualizar(hay ? inf.perfil : '');
    escFoco('info');
}
async function infActualizar(perfil) {
    const est = document.getElementById('info-estado'); if (est) est.textContent = 'Actualizando la base…';
    const j = await apiGet({ accion: 'info_datos', perfil: perfil || '' });
    if (!j.ok) {
        if (est) est.textContent = (j.error === 'red' ? 'Sin conexión: se usa la última base guardada en este celular.' : j.error === 'permiso' ? 'Tu usuario no tiene permiso para este módulo.' : 'No se pudo actualizar (' + j.error + ').') + (inf.total ? ` Base guardada: ${inf.total} paquetes.` : '');
        return;
    }
    const ult = inf.ultimos || [];
    inf = { perfil: j.perfil, perfiles: j.perfiles || [], columnas: j.columnas || [], datos: j.datos || {}, actualizado: j.actualizado || '', total: j.total || 0, faltantes: j.faltantes || [], error: j.error || '', ultimos: ult };
    escGuardarLS(ESC_INFO_KEY, { perfil: inf.perfil, perfiles: inf.perfiles, columnas: inf.columnas, datos: inf.datos, actualizado: inf.actualizado, total: inf.total, faltantes: inf.faltantes, error: inf.error });
    infPintarEstado();
}
function infPintarEstado() {
    const est = document.getElementById('info-estado');
    if (est) {
        if (inf.error === 'sincolumnas') est.textContent = 'Falta indicar qué columnas mostrar (hoja "Info_columnas" del compartido).';
        else if (!inf.total) est.textContent = 'La base está vacía (hoja "Info_base" del compartido).';
        else est.textContent = `Base: ${inf.total} paquetes${inf.actualizado ? ' · actualizada ' + inf.actualizado.slice(11, 16) : ''}` + (inf.faltantes && inf.faltantes.length ? ` · columnas que no están en la base: ${inf.faltantes.join(', ')}` : '');
    }
    const pf = document.getElementById('info-perfiles');
    if (pf) {
        if ((inf.perfiles || []).length > 1) {
            pf.classList.remove('hidden');
            pf.innerHTML = `<div class="flex gap-1.5 flex-wrap">` + inf.perfiles.map(p => `<button type="button" onclick="infActualizar('${escQ(p).replace(/'/g, '&#39;')}')" class="text-[11px] font-bold px-3 py-1.5 rounded-lg border ${p === inf.perfil ? 'bg-red-600 text-white border-red-600' : 'bg-neutral-800 text-neutral-300 border-neutral-700'}">${escQ(p)}</button>`).join('') + `</div>`;
        } else pf.classList.add('hidden');
    }
}
function infLeer(cod) {
    cod = escCod(cod);
    if (!cod) return false;
    const card = document.getElementById('info-card');
    const vals = inf.datos ? inf.datos[cod] : null;
    if (!inf.total) { escMsg('info', 'No hay base cargada.', 'err'); dpdTono('dup'); return false; }
    if (!vals) {
        dpdTono('dup');
        if (card) card.innerHTML = `<div class="rounded-xl bg-red-600/90 text-white px-3 py-4 text-center"><div class="font-mono text-sm">${escQ(cod)}</div><div class="font-bold mt-1">NO figura en la base</div></div>`;
        infHist(cod, '—');
        return false;
    }
    dpdTono('info');
    if (card) card.innerHTML = `<div class="rounded-xl bg-neutral-950 border border-emerald-600/60 px-3 py-3 space-y-2">
        <div class="font-mono text-sm text-emerald-400">${escQ(cod)}</div>` +
        inf.columnas.map((c, i) => `<div class="flex items-baseline justify-between gap-3 border-t border-neutral-800 pt-1.5"><span class="text-[11px] uppercase tracking-wider text-neutral-400">${escQ(c)}</span><span class="text-lg font-extrabold text-white text-right break-words">${escQ(vals[i] === '' ? '—' : vals[i])}</span></div>`).join('') + `</div>`;
    infHist(cod, vals.filter(Boolean).join(' · ') || '—');
    return true;
}
function infHist(cod, resumen) {
    inf.ultimos = (inf.ultimos || []).filter(x => x.cod !== cod);
    inf.ultimos.unshift({ cod, resumen });
    inf.ultimos = inf.ultimos.slice(0, 8);
    const h = document.getElementById('info-hist');
    if (h) h.innerHTML = `<p class="text-[10px] uppercase tracking-wider text-neutral-500 pt-1">Últimos escaneados</p>` + inf.ultimos.map(x => `<div class="flex justify-between gap-2 text-[11px] bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-1"><span class="font-mono text-neutral-300">${escQ(x.cod)}</span><span class="text-neutral-400 truncate">${escQ(x.resumen)}</span></div>`).join('');
}
