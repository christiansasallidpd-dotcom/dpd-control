/* DPD Argentina · devoluciones.js · Recepción de devoluciones */
(window.DPD_FILES = window.DPD_FILES || {})['devoluciones'] = '7.1';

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

    drawPdfSection1(doc, `RECEPCIÓN DE DEVOLUCIONES (${depotName})`, dateTime, controllerName);

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(14, 36, 182, 32, 'D');

    doc.setFontSize(10);
    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.text("CHÓFER:", 18, 46);
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(11);
    doc.text(doc.splitTextToSize(`${driverName} (${depotName})`, 88)[0], 42, 46);

    doc.setFontSize(10);
    doc.setTextColor(185, 28, 28);
    doc.text("TOUR:", 18, 58);
    doc.setTextColor(0, 0, 0);
    doc.text(`#${tourCode}`, 42, 58);

    doc.setFillColor(185, 28, 28);
    doc.rect(130, 39, 62, 26, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.text("PAQUETES", 134, 47.5);
    doc.setFontSize(12.5);
    doc.text(packagesCount, 174, 48);

    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.3);
    doc.line(134, 52, 188, 52);

    doc.setFontSize(8.5);
    doc.text("RETIROS", 134, 60);
    doc.setFontSize(12.5);
    doc.text(pickupsCount, 174, 60.5);

    let y = 78;
    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.text("Observaciones:", 14, y);

    y += 4;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(14, y, 182, 22, 'D');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(60, 60, 60);
    const splitObs = doc.splitTextToSize(observations, 176);
    doc.text(splitObs, 17, y + 6);

    drawPdfSignatureSection(
        doc,
        y + 29,
        "Conformidad y firma del chófer:",
        `Firma digitalizada de: ${driverName} - Depo: ${depotName}`,
        `Documento procesado por DPD Argentina - Recepción de Devoluciones`
    );

    const pdfName = editCtx ? editCtx.pdfName : buildPdfFileName(dateTime, 'recepcion_de_devoluciones', controllerName, tourCode, driverName);
    await storeRecordPdf(pdfName, doc.output('blob'), 'returns', dateTime, depotName);

    await commitRecord(
        'returns',
        [dateTime, depotName, controllerName, driverName, tourCode, packagesCount, pickupsCount, observations, pdfName],
        dateTime
    );
}
