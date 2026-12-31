/* DPD Argentina · firma.js · pantalla y lienzo de firma */
(window.DPD_FILES = window.DPD_FILES || {})['firma'] = '7.4';

function goToSignature(flow) {
    if (editCtx && editCtx.remote) { saveRemoteEdit(flow); return; }   // registro de otro operador: se guarda directo, sin nueva firma
    activeFlow = flow;
    const sub = document.getElementById('sig-subtitle');
    if (flow === 'collections') {
        sub.textContent = `Firma única consolidada (${collectionItems.length} seller${collectionItems.length === 1 ? '' : 's'})`;
    } else {
        sub.textContent = 'Firme dentro del cuadro en blanco con su dedo';
    }
    navTo('signature');
}
function backFromSignature() {
    if (activeFlow === 'remito') navTo('remito-form');
    else if (activeFlow === 'valor') navTo('valor-form');
    else if (activeFlow === 'dispatch') navTo('dispatch-form');
    else if (activeFlow === 'returns') navTo('returns-form');
    else navTo('collections-form');
}
function initSignatureCanvas() {
    signatureCanvas = document.getElementById('signature-pad');
    signatureCtx = signatureCanvas.getContext('2d');

    signatureCanvas.addEventListener('mousedown', startDrawing);
    signatureCanvas.addEventListener('mousemove', draw);
    signatureCanvas.addEventListener('mouseup', stopDrawing);
    signatureCanvas.addEventListener('mouseleave', stopDrawing);

    signatureCanvas.addEventListener('touchstart', handleTouchStart, { passive: false });
    signatureCanvas.addEventListener('touchmove', handleTouchMove, { passive: false });
    signatureCanvas.addEventListener('touchend', stopDrawing, { passive: false });
}
function resizeCanvas() {
    const rect = signatureCanvas.getBoundingClientRect();
    signatureCanvas.width = rect.width;
    signatureCanvas.height = rect.height;

    signatureCtx.lineWidth = 2.5;
    signatureCtx.lineCap = 'round';
    signatureCtx.lineJoin = 'round';
    signatureCtx.strokeStyle = '#000000';

    clearSignature();
}
function getCanvasCoordinates(e) {
    const rect = signatureCanvas.getBoundingClientRect();
    return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
    };
}
function startDrawing(e) {
    if (editSigKeep) return;
    isDrawing = true;
    hasSigned = true;
    const pos = getCanvasCoordinates(e);
    signatureCtx.beginPath();
    signatureCtx.moveTo(pos.x, pos.y);
}
function draw(e) {
    if (!isDrawing) return;
    const pos = getCanvasCoordinates(e);
    signatureCtx.lineTo(pos.x, pos.y);
    signatureCtx.stroke();
}
function stopDrawing() {
    isDrawing = false;
}
function handleTouchStart(e) {
    e.preventDefault();
    if (e.touches.length === 1) startDrawing(e.touches[0]);
}
function handleTouchMove(e) {
    e.preventDefault();
    if (e.touches.length === 1) draw(e.touches[0]);
}
function clearSignature() {
    signatureCtx.fillStyle = '#ffffff';
    signatureCtx.fillRect(0, 0, signatureCanvas.width, signatureCanvas.height);
    hasSigned = false;
    editSigKeep = false;
}
