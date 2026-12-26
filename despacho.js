/* DPD Argentina · despacho.js · Control de despacho */
(window.DPD_FILES = window.DPD_FILES || {})['despacho'] = '7.1';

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
        /^\d{1,3}$/.test(packagesCount) && parseInt(packagesCount, 10) >= 1;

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

    drawPdfSection1(doc, `CONTROL DE DESPACHO (${depotName})`, controlDateTime, controllerName);

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(14, 36, 182, 36, 'D');

    doc.setFontSize(9.5);
    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.text("CHOFER:", 18, 44);
    doc.setTextColor(0, 0, 0);
    doc.text(doc.splitTextToSize(`${driverName} · ${depotName}`, 86)[0], 38, 44);

    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.text("DNI:", 18, 52);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'normal');
    doc.text(driverDni, 38, 52);

    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.text("TOUR:", 18, 60);
    doc.setTextColor(0, 0, 0);
    doc.text(tourCode, 38, 60);

    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.text("DOCK:", 18, 68);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'normal');
    doc.text(dockLabel, 38, 68);

    doc.setFillColor(185, 28, 28);
    doc.rect(130, 39, 62, 30, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.text("PARADAS", 134, 48);
    doc.setFontSize(13);
    doc.text(stopsCount, 172, 48.5);

    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.3);
    doc.line(134, 53.5, 188, 53.5);

    doc.setFontSize(8.5);
    doc.text("PAQUETES", 134, 62.5);
    doc.setFontSize(13);
    doc.text(packagesCount, 172, 63);

    let y = 82;
    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.text("Observaciones:", 14, y);

    y += 4;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(14, y, 182, 18, 'D');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(60, 60, 60);
    const splitObs = doc.splitTextToSize(observations, 176);
    doc.text(splitObs, 17, y + 6);

    y = drawPdfSignatureSection(
        doc,
        y + 25,
        "Conformidad y firma del chófer:",
        `Firma digitalizada de: ${driverName} - DNI: ${driverDni} - Depo: ${depotName}`,
        `Documento procesado por DPD Argentina - Control de Despacho`
    );

    y += 4;
    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.text("Detalle de carga", 14, y);

    y += 4;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(14, y, 182, 24, 'D');

    const pdfName = editCtx ? editCtx.pdfName : buildPdfFileName(controlDateTime, 'control_de_despacho', controllerName, tourCode, driverName);
    await storeRecordPdf(pdfName, doc.output('blob'), 'dispatch', controlDateTime, depotName);
    lastDispatchPdf = pdfName;

    await commitRecord(
        'dispatch',
        [controlDateTime, depotName, controllerName, driverName, driverDni, tourCode, dockLabel, stopsCount, packagesCount, observations, pdfName],
        controlDateTime
    );
}
