/* DPD Argentina · despacho.js · Control de despacho */
(window.DPD_FILES = window.DPD_FILES || {})['despacho'] = '8.2';

function formatDock(input) {
    let val = input.value.replace(/[^0-9]/g, '');
    if (val.length > 2) val = val.substring(0, 2);
    input.value = val;
}
function validateDispatchForm() {
    const driverName = document.getElementById('driverName').value.trim();
    const driverDni = document.getElementById('driverDni').value.trim();
    const tourCode = document.getElementById('tourCode').value.trim();
    const dockNum = document.getElementById('dockNum').value.trim();
    const controllerName = document.getElementById('controllerName').value.trim();
    const stopsCount = document.getElementById('stopsCount').value.trim();
    const packagesCount = document.getElementById('packagesCount').value.trim();

    const isValidDni = driverDni === '' || driverDni.length >= 7;
    const isValidDock = dockNum === '' || (parseInt(dockNum, 10) >= 1 && parseInt(dockNum, 10) <= 99);

    const isValid =
        driverName.length >= 3 &&
        isValidDni &&
        /^\d{3}$/.test(tourCode) &&
        isValidDock &&
        controllerName.length >= 3 &&
        /^\d{1,3}$/.test(stopsCount) && parseInt(stopsCount, 10) >= 1 &&
        /^\d{1,4}$/.test(packagesCount) && parseInt(packagesCount, 10) >= 1;

    document.getElementById('btnSignDispatch').disabled = !isValid;
}
async function generateDispatchOutputs() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    const depotName = selectedDepot;
    const driverName = document.getElementById('driverName').value.trim();
    const driverDni = document.getElementById('driverDni').value.trim() || 'No informado';
    const tourCode = document.getElementById('tourCode').value.trim();
    const dockRaw = document.getElementById('dockNum').value.trim();
    const dockLabel = dockRaw ? `Dock #${dockRaw.padStart(2, '0')}` : 'No informado';
    const controllerName = document.getElementById('controllerName').value.trim();
    const controlDateTime = document.getElementById('controlDateTime').value;
    const stopsCount = document.getElementById('stopsCount').value.trim();
    const packagesCount = document.getElementById('packagesCount').value.trim();
    const observations = applyEditedMark(document.getElementById('observations').value.trim() || 'Sin observaciones registradas.');

    await autoRegisterDriver(driverName);
    setActiveOperator(controllerName);

    const avanzado = typeof advActivo === 'function' && advActivo('dispatch');
    drawPdfControlSheet(doc, {
        subtitulo: 'Planilla de control de despacho',
        fechaHora: controlDateTime, controlador: controllerName, depo: depotName, dock: dockRaw ? dockRaw.padStart(2, '0') : 'No informado',
        chofer: driverName, dni: driverDni, tour: tourCode,
        cifras: [['PARADAS', stopsCount], ['PAQUETES', packagesCount]],
        observaciones: observations,
        firmaTexto: `Firma digitalizada de: ${driverName} - DNI: ${driverDni} - Depo: ${depotName}`,
        pieTexto: 'Documento procesado por DPD Argentina - Control de despacho',
        codigos: avanzado ? advCodigos('dispatch') : null
    });

    const pdfName = editCtx ? editCtx.pdfName : buildPdfFileName(controlDateTime, 'control_de_despacho', controllerName, tourCode, driverName, depotName, avanzado);
    await storeRecordPdf(pdfName, doc.output('blob'), 'dispatch', controlDateTime, depotName);
    lastDispatchPdf = pdfName;

    await commitRecord(
        'dispatch',
        [controlDateTime, depotName, controllerName, driverName, driverDni, tourCode, dockLabel, stopsCount, packagesCount, observations, pdfName],
        controlDateTime
    );
}
