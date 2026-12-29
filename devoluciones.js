/* DPD Argentina · devoluciones.js · Recepción de devoluciones */
(window.DPD_FILES = window.DPD_FILES || {})['devoluciones'] = '8.2';

function validateReturnsForm() {
    const controllerName = document.getElementById('retControllerName').value.trim();
    const driverName = document.getElementById('retDriverName').value.trim();
    const tourCode = document.getElementById('retTourCode').value.trim();
    const packagesCount = document.getElementById('retPackagesCount').value.trim();
    const pickupsCount = document.getElementById('retPickupsCount').value.trim();

    const isValid =
        controllerName.length >= 3 &&
        driverName.length >= 3 &&
        /^\d{3}$/.test(tourCode) &&
        /^\d+$/.test(packagesCount) &&
        /^\d+$/.test(pickupsCount);

    document.getElementById('btnSignReturns').disabled = !isValid;
}
async function generateReturnsOutputs() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    const depotName = selectedDepot;
    const dateTime = document.getElementById('retDateTime').value;
    const controllerName = document.getElementById('retControllerName').value.trim();
    const driverName = document.getElementById('retDriverName').value.trim();
    const tourCode = document.getElementById('retTourCode').value.trim();
    const packagesCount = document.getElementById('retPackagesCount').value.trim();
    const pickupsCount = document.getElementById('retPickupsCount').value.trim();
    const observations = applyEditedMark(document.getElementById('retObservations').value.trim() || 'Sin observaciones registradas.');

    await autoRegisterDriver(driverName);
    setActiveOperator(controllerName);

    const avanzado = typeof advActivo === 'function' && advActivo('returns');
    drawPdfControlSheet(doc, {
        subtitulo: 'Planilla de recepción de devoluciones',
        fechaHora: dateTime, controlador: controllerName, depo: depotName, dock: undefined,
        chofer: driverName, dni: '', tour: tourCode,
        cifras: [['PAQUETES', packagesCount], ['RETIROS', pickupsCount]],
        observaciones: observations,
        firmaTexto: `Firma digitalizada de: ${driverName} - Depo: ${depotName}`,
        pieTexto: 'Documento procesado por DPD Argentina - Recepción de devoluciones',
        codigos: avanzado ? advCodigos('returns') : null
    });

    const pdfName = editCtx ? editCtx.pdfName : buildPdfFileName(dateTime, 'recepcion_de_devoluciones', controllerName, tourCode, driverName, depotName, avanzado);
    await storeRecordPdf(pdfName, doc.output('blob'), 'returns', dateTime, depotName);

    await commitRecord(
        'returns',
        [dateTime, depotName, controllerName, driverName, tourCode, packagesCount, pickupsCount, observations, pdfName],
        dateTime
    );
}
