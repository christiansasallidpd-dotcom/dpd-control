/* DPD Argentina · escaner.js · Motor de lectura de etiquetas DPD (lector láser TC58 en modo teclado, o tipeo manual) */
(window.DPD_FILES = window.DPD_FILES || {})['escaner'] = '1.2';

/*
 * dpdParse(raw) -> { ok, codigo, tipo, extra } | { ok:false, error }
 *   codigo : los 14 dígitos del paquete DPD (ej. 44001023713355)
 *   tipo   : 'manual' | 'lineal' | '2d'
 *   extra  : datos opcionales (cp, pais, servicio, bulto, peso); si no se pueden leer, no se informan y NO es error.
 *
 * Formatos:
 *  - Manual: 14 dígitos (se aceptan espacios).
 *  - Código de barras lineal: [%]RRRRRRR + PPPPPPPPPPPPPP(14) + SSS(servicio) + CCC(país) [+ letra de control]
 *      %000161244001023713355327032  ->  44001023713355
 *  - 2D (Aztec): empieza con [)> ; el paquete va justo después de país+servicio y antes de "GEOP"
 *      ...GEOP / ...032327 44004256921637 GEOP...  ->  44004256921637
 */
function dpdLimpiarCrudo(raw) {
    let s = String(raw == null ? '' : raw);
    s = s.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '');          // RS/GS/EOT/etc. que algunos lectores dejan pasar
    s = s.replace(/^\s*\](?:C|Z|z|Q|d|e|E)\d/, '');                    // prefijo AIM (]C0, ]z0, ]d1…)
    return s.trim();
}
function dpdParse(raw, opts) {
    const permisivo = !!(opts && opts.permisivo);
    const s = dpdLimpiarCrudo(raw);
    if (!s) return { ok: false, error: 'vacio' };
    const err = { ok: false, error: 'Etiqueta no reconocida. Volvé a escanear o escribí los 14 números.' };

    // 1) manual: solo dígitos (con espacios) -> exactamente 14
    if (/^[\d\s]+$/.test(s)) {
        const d = s.replace(/\s+/g, '');
        if (permisivo && d.length !== 14 && d.length >= 5 && d.length <= 64) return { ok: true, codigo: d, tipo: 'otra', extra: {} };
        return d.length === 14 ? { ok: true, codigo: d, tipo: 'manual', extra: {} } : { ok: false, error: `El código debe tener 14 números (tiene ${d.length}).`, parcial: true };
    }

    // 2) 2D (Aztec)
    if (/^\[\)>/.test(s)) {
        const compacto = s.replace(/\s+/g, '');
        let m = compacto.match(/(\d{3})(\d{3})(\d{14})GEOP/);                      // país + servicio + paquete + "GEOP"
        if (!m) m = compacto.match(/(\d{3})(\d{3})(\d{14})(?=[A-Z]{4})/);          // misma idea sin depender de GEOP
        let codigo = m ? m[3] : null, pais = m ? m[1] : '', servicio = m ? m[2] : '';
        if (!codigo) {                                                              // último recurso: primer bloque de 14 dígitos aislado cerca del inicio
            const cabeza = compacto.slice(0, 80);
            const r = cabeza.match(/(?:^|\D)(\d{14})(?!\d)/);
            if (r) codigo = r[1];
        }
        if (!codigo) return err;
        const extra = {};
        if (pais) extra.pais = pais;
        if (servicio) extra.servicio = servicio;
        const cp = compacto.match(/^\[\)>0*1?02(\d{4,8}?)(\d{3})\d{3}\d{14}/) || compacto.match(/\[\)>\D*\d*?(\d{4})\d{3}\d{3}\d{14}/);
        if (cp) extra.cp = cp[1];
        const b = compacto.match(/(\d{3})\/(\d{3})(\d+\.\d{2})KG/);
        if (b) { extra.bulto = `${parseInt(b[1], 10)}/${parseInt(b[2], 10)}`; extra.peso = b[3] + ' kg'; }
        return { ok: true, codigo, tipo: '2d', extra };
    }

    // 3) lineal
    const lin = s.replace(/\s+/g, '').match(/^%?([0-9A-Z]{7})(\d{14})(\d{3})(\d{3})[A-Z0-9]?$/);
    if (lin) return { ok: true, codigo: lin[2], tipo: 'lineal', extra: { ruta: lin[1], servicio: lin[3], pais: lin[4] } };

    // 4) etiqueta de otro cliente (solo módulos que no exigen el código DPD de 14 dígitos): se toma tal cual
    if (permisivo) {
        const t = s.replace(/\s+/g, '');
        if (/^[A-Za-z0-9._\-\/%+]{5,64}$/.test(t)) return { ok: true, codigo: t, tipo: 'otra', extra: {} };
    }
    return err;
}

// ---------- ayudas comunes para los formularios ----------
// Sonidos distintos para cada situación: 'ok' (lectura), 'dup' (repetido / error), 'hit' (está en la lista buscada), 'info' (se encontró información)
function dpdTono(tipo) {
    if (tipo === 'ok') return dpdBip(true);
    if (tipo === 'dup') return dpdBip(false);
    try { if (navigator.vibrate) navigator.vibrate(tipo === 'hit' ? [60, 40, 60, 40, 120] : [50, 30, 50]); } catch (_) {}
    try {
        const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
        window.__dpdAudio = window.__dpdAudio || new C();
        const a = window.__dpdAudio;
        const notas = tipo === 'hit' ? [[880, 0, 0.09], [1175, 0.1, 0.09], [1568, 0.2, 0.18]] : [[1200, 0, 0.07], [1600, 0.09, 0.07]];
        notas.forEach(n => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = n[0]; g.gain.value = 0.09; o.connect(g); g.connect(a.destination); o.start(a.currentTime + n[1]); o.stop(a.currentTime + n[1] + n[2]); });
    } catch (_) {}
}
function dpdBip(ok) {
    try { if (navigator.vibrate) navigator.vibrate(ok ? 40 : [90, 60, 90]); } catch (_) {}
    try {
        const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
        window.__dpdAudio = window.__dpdAudio || new C();
        const a = window.__dpdAudio, o = a.createOscillator(), g = a.createGain();
        o.frequency.value = ok ? 1500 : 300; g.gain.value = 0.08;
        o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + (ok ? 0.07 : 0.25));
    } catch (_) {}
}

/*
 * dpdAtarCampo(input, { onCodigo(codigo, info), onError(msg), onEdit(texto) })
 * Engancha un <input> al motor: sin maxlength, procesa al presionar Enter (los lectores lo mandan) o a los ~180 ms sin teclas.
 * Si lo escrito a mano tiene justo 14 números, se acepta enseguida.
 */
function dpdAtarCampo(input, cb, opts) {
    if (!input || input.__dpdAtado) return;
    input.__dpdAtado = true;
    const permisivo = !!(opts && opts.permisivo);
    input.removeAttribute('maxlength');
    let t = null, marcas = [];
    const procesar = (forzar) => {
        clearTimeout(t); marcas = [];
        const v = input.value;
        if (!v.trim()) return;
        const r = dpdParse(v, { permisivo });
        if (r.ok) { input.value = r.codigo; cb.onCodigo && cb.onCodigo(r.codigo, r); return; }
        if (r.parcial && !forzar) { cb.onEdit && cb.onEdit(v.replace(/\s+/g, '')); return; }   // todavía está tipeando
        dpdBip(false); input.value = ''; cb.onError && cb.onError(r.error);
    };
    // ¿llegó como una ráfaga de lector (muchas teclas casi juntas)?
    const esRafaga = () => marcas.length >= 5 && (marcas[marcas.length - 1] - marcas[0]) / (marcas.length - 1) < 45;
    input.addEventListener('input', () => {
        clearTimeout(t);
        marcas.push(Date.now()); if (marcas.length > 80) marcas.shift();
        const v = input.value;
        if (/^[\d\s]*$/.test(v)) {                         // dígitos: tipeo manual o lector de códigos numéricos
            const d = v.replace(/\s+/g, '');
            if (d.length === 14) { procesar(true); return; }
            cb.onEdit && cb.onEdit(d);
            if (permisivo && d.length >= 5) t = setTimeout(() => { if (esRafaga()) procesar(true); }, 220);
            return;
        }
        t = setTimeout(() => procesar(true), 180);         // texto no numérico: es una lectura del escáner
    });
    input.addEventListener('keydown', e => {
        if (e.key !== 'Enter' && e.key !== 'Tab') return;
        const v = input.value;
        if (!v.trim()) return;
        const numerico = /^[\d\s]*$/.test(v);
        if (!numerico || (permisivo && e.key === 'Enter')) { e.preventDefault(); procesar(true); }
    });
}
