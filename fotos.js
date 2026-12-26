/* DPD Argentina · fotos.js · toma y compresión de fotos para los módulos con fotos */
(window.DPD_FILES = window.DPD_FILES || {})['fotos'] = '7.5';

const FOTO_MAX_LADO = 1280;      // la foto se achica a este largo máximo (alcanza para leer una etiqueta)
const FOTO_CALIDAD = 0.72;
const FOTO_MAX_BYTES = 1500000;  // el servidor rechaza fotos más grandes

function fotoCargarImagen(file) {
    if (typeof createImageBitmap === 'function') {
        return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => fotoCargarImagenTag(file));
    }
    return fotoCargarImagenTag(file);
}
function fotoCargarImagenTag(file) {
    return new Promise((res, rej) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); res(img); };
        img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('imagen')); };
        img.src = url;
    });
}
function fotoABlob(canvas, calidad) {
    return new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('blob'))), 'image/jpeg', calidad));
}

// Devuelve { base64, url (para mostrar la miniatura), bytes } o lanza error
async function fotoComprimir(file) {
    const img = await fotoCargarImagen(file);
    const w0 = img.width || img.naturalWidth, h0 = img.height || img.naturalHeight;
    if (!w0 || !h0) throw new Error('imagen');
    const k = Math.min(1, FOTO_MAX_LADO / Math.max(w0, h0));
    const c = document.createElement('canvas');
    c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    if (img.close) img.close();
    let q = FOTO_CALIDAD, blob = await fotoABlob(c, q);
    while (blob.size > FOTO_MAX_BYTES && q > 0.35) { q -= 0.15; blob = await fotoABlob(c, q); }
    if (blob.size > FOTO_MAX_BYTES) throw new Error('grande');
    return { base64: await blobToBase64(blob), url: URL.createObjectURL(blob), bytes: blob.size };
}
