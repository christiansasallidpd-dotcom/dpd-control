/* DPD Argentina · camara.js · Escaneo de etiquetas con la cámara del celular (BarcodeDetector; respaldo ZXing) */
(window.DPD_FILES = window.DPD_FILES || {})['camara'] = '1.1';

const CAM_ZXING = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
const CAM_FORMATOS = ['aztec', 'code_128', 'qr_code', 'data_matrix'];   // lo que usan las etiquetas; se ignoran EAN, UPC, ITF, Codabar, Code 39/93, PDF417
const CAM_MARCO = { x: 0.08, y: 0.28, w: 0.84, h: 0.36 };                // zona central del video donde se lee (igual al recuadro blanco)
const CAM_MIN_PERMISIVO = 8;                                              // largo mínimo de una etiqueta leída con cámara en modo permisivo
const CAM_CONFIRMAR_MS = 1500;                                            // un código se acepta cuando se lee dos veces seguidas en este tiempo
let camEstado = null;     // { stream, parar, opts, ultimo, tUltimo, total }

function camCargarZxing() {
    return new Promise((ok, no) => {
        if (window.ZXing) return ok();
        const s = document.createElement('script');
        s.src = CAM_ZXING; s.onload = () => ok(); s.onerror = () => no(new Error('zxing'));
        document.head.appendChild(s);
    });
}
function camMensaje(texto, tipo) {
    const el = document.getElementById('cam-msg'); if (!el) return;
    el.textContent = texto;
    el.style.color = tipo === 'err' ? '#fca5a5' : tipo === 'ok' ? '#86efac' : '#e5e5e5';
}

/*
 * camAbrir({ titulo, permisivo, crudo, continuo, onCodigo(codigo, info) -> false si no se aceptó })
 *   crudo:true      -> devuelve el texto leído sin interpretarlo (por ejemplo el Shipment de MELI)
 *   continuo:false  -> se cierra después de la primera lectura aceptada
 */
async function camAbrir(opts) {
    if (camEstado) camCerrar();
    opts = Object.assign({ continuo: true, permisivo: false, crudo: false, titulo: 'Escanear' }, opts || {});
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { alert('Este navegador no permite usar la cámara. Probá con Chrome.'); return; }
    const ov = document.createElement('div');
    ov.id = 'cam-overlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:70;background:#000;display:flex;flex-direction:column';
    ov.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;color:#fff;background:#111">
            <b style="font-size:14px">${String(opts.titulo).replace(/</g, '&lt;')}</b>
            <button id="cam-cerrar" type="button" style="background:#dc0032;color:#fff;border:0;border-radius:10px;padding:8px 16px;font-weight:700;font-size:13px">Listo</button>
        </div>
        <div style="position:relative;flex:1;min-height:0;background:#000">
            <video id="cam-video" playsinline muted autoplay style="width:100%;height:100%;object-fit:cover"></video>
            <div style="position:absolute;left:8%;right:8%;top:28%;height:36%;border:2px solid #ffffffcc;border-radius:14px;box-shadow:0 0 0 999px #0000004d;pointer-events:none"></div>
        </div>
        <div style="padding:12px 14px;background:#111;color:#e5e5e5;font-size:13px">
            <div id="cam-msg">Apuntá a la etiqueta (código de barras, QR o Aztec).</div>
            <div id="cam-total" style="margin-top:4px;font-size:12px;color:#a3a3a3"></div>
        </div>`;
    document.body.appendChild(ov);
    document.getElementById('cam-cerrar').onclick = camCerrar;
    camEstado = { opts, ultimo: '', tUltimo: 0, total: 0, parar: null, stream: null };
    const video = document.getElementById('cam-video');
    try {
        if ('BarcodeDetector' in window) {
            const quiero = camEstado.opts.formatos || CAM_FORMATOS;
            let formatos = quiero;
            try { const sop = await BarcodeDetector.getSupportedFormats(); formatos = quiero.filter(f => sop.includes(f)); } catch (_) {}
            const det = new BarcodeDetector({ formats: formatos });
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
            camEstado.stream = stream; video.srcObject = stream; await video.play().catch(() => {});
            let vivo = true;
            camEstado.parar = () => { vivo = false; };
            const ciclo = async () => {
                if (!vivo) return;
                try {
                    if (video.readyState >= 2) {
                        const img = camRecorte(video) || video;
                        const r = await det.detect(img);
                        r.forEach(b => camLectura(b.rawValue));
                    }
                } catch (_) {}
                if (vivo) setTimeout(ciclo, 130);
            };
            ciclo();
        } else {
            camMensaje('Cargando lector…');
            await camCargarZxing();
            const hints = new Map();
            hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
            const lector = new ZXing.BrowserMultiFormatReader(hints, 150);
            camEstado.parar = () => { try { lector.reset(); } catch (_) {} };
            await lector.decodeFromConstraints({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }, video, (res) => { if (res) camLectura(res.getText()); });
            camMensaje('Apuntá a la etiqueta (código de barras, QR o Aztec).');
        }
    } catch (e) {
        const txt = /denied|NotAllowed|Permission/i.test(String(e && (e.name || e.message))) ? 'No hay permiso para usar la cámara. Habilitala en los permisos del sitio.' : (e && e.message === 'zxing' ? 'No se pudo cargar el lector. Revisá la conexión.' : 'No se pudo abrir la cámara.');
        camMensaje(txt, 'err');
    }
}

// Recorta del video solo lo que se ve dentro del recuadro (el video se muestra con object-fit: cover)
let camCanvas = null;
function camRecorte(video) {
    const vw = video.videoWidth, vh = video.videoHeight; if (!vw || !vh) return null;
    const cw = video.clientWidth || vw, ch = video.clientHeight || vh;
    const esc = Math.max(cw / vw, ch / vh);                   // escala con la que se dibuja el video
    const visW = cw / esc, visH = ch / esc;                    // parte del video que se ve
    const offX = (vw - visW) / 2, offY = (vh - visH) / 2;
    const sx = Math.max(0, offX + visW * CAM_MARCO.x), sy = Math.max(0, offY + visH * CAM_MARCO.y);
    const sw = Math.min(vw - sx, visW * CAM_MARCO.w), sh = Math.min(vh - sy, visH * CAM_MARCO.h);
    if (sw < 40 || sh < 40) return null;
    if (!camCanvas) camCanvas = document.createElement('canvas');
    camCanvas.width = Math.round(sw); camCanvas.height = Math.round(sh);
    const g = camCanvas.getContext('2d'); if (!g) return null;
    g.drawImage(video, sx, sy, sw, sh, 0, 0, camCanvas.width, camCanvas.height);
    return camCanvas;
}

function camLectura(rawValue) {
    const st = camEstado; if (!st || !rawValue) return;
    const ahora = Date.now();
    // confirmación: hay que leer lo mismo dos veces seguidas (evita lecturas sueltas de lo que se cruza)
    if (!(st.pend && st.pend.v === rawValue && ahora - st.pend.t <= CAM_CONFIRMAR_MS) && !(rawValue === st.ultimo && ahora - st.tUltimo < 2500)) {
        st.pend = { v: rawValue, t: ahora };
        return;
    }
    if (rawValue === st.ultimo && ahora - st.tUltimo < 2500) { st.tUltimo = ahora; return; }   // la cámara lee la misma etiqueta muchas veces seguidas
    st.ultimo = rawValue; st.tUltimo = ahora;
    let cod, info = null;
    if (st.opts.crudo) {
        cod = String(rawValue).replace(/[\u0000-\u001F]/g, '').trim();
        if (!cod) return;
    } else {
        const r = dpdParse(rawValue, { permisivo: st.opts.permisivo });
        if (r.ok && st.opts.permisivo && String(r.codigo).length < CAM_MIN_PERMISIVO) { st.ultimo = ''; return; }   // demasiado corto: casi seguro no es una etiqueta
        if (!r.ok) { dpdBip(false); camMensaje('Etiqueta no reconocida. Probá de nuevo.', 'err'); return; }
        cod = r.codigo; info = r;
    }
    const aceptado = st.opts.onCodigo ? st.opts.onCodigo(cod, info) : true;
    if (aceptado === false) { camMensaje(`No se agregó: ${cod} (repetido o no válido)`, 'err'); return; }
    st.total++;
    dpdBip(true);
    camMensaje(`Leído: ${cod}`, 'ok');
    const t = document.getElementById('cam-total'); if (t) t.textContent = `Leídos en esta sesión: ${st.total}`;
    if (!st.opts.continuo) setTimeout(camCerrar, 250);
}

function camCerrar() {
    const st = camEstado; camEstado = null;
    if (st) {
        try { st.parar && st.parar(); } catch (_) {}
        try { st.stream && st.stream.getTracks().forEach(t => t.stop()); } catch (_) {}
        const v = document.getElementById('cam-video');
        try { if (v && v.srcObject) v.srcObject.getTracks().forEach(t => t.stop()); } catch (_) {}
    }
    const ov = document.getElementById('cam-overlay'); if (ov) ov.remove();
}
