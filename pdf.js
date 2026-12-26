/* DPD Argentina · pdf.js · dibujo común de los PDF y generación */
(window.DPD_FILES = window.DPD_FILES || {})['pdf'] = '7.1';

function drawPdfLogo(doc, x, y, s) {
    const cx = x + s * 0.5;
    const cy = y + s * 0.5;
    const topY = y + s * 0.06;
    const botY = y + s * 0.94;
    const leftX = x + s * 0.08;
    const rightX = x + s * 0.92;
    const midYTop = y + s * 0.30;
    const midYBot = y + s * 0.70;

    doc.setFillColor(227, 6, 19);
    doc.triangle(cx, topY, rightX, midYTop, cx, cy, 'F');
    doc.triangle(cx, topY, leftX, midYTop, cx, cy, 'F');

    doc.setFillColor(200, 5, 17);
    doc.triangle(leftX, midYTop, cx, cy, cx, botY, 'F');
    doc.triangle(leftX, midYTop, cx, botY, leftX, midYBot, 'F');

    doc.setFillColor(176, 4, 14);
    doc.triangle(cx, cy, rightX, midYTop, rightX, midYBot, 'F');
    doc.triangle(cx, cy, rightX, midYBot, cx, botY, 'F');

    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(s * 0.055);
    doc.setLineCap('round');
    doc.line(x + s * 0.14, y + s * 0.25, cx, cy - s * 0.03);
    doc.line(cx, cy - s * 0.03, cx, y + s * 0.86);
    doc.line(x + s * 0.63, y + s * 0.42, x + s * 0.86, y + s * 0.29);
}
function drawPdfSection1(doc, subtitleText, dateTimeText, controllerText) {
    doc.setFillColor(185, 28, 28);
    doc.rect(0, 0, 210, 30, 'F');

    doc.setFillColor(255, 255, 255);
    doc.roundedRect(14, 5, 20, 20, 2, 2, 'F');
    drawPdfLogo(doc, 15.5, 6.5, 17);

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.text("DPD ARGENTINA", 38, 14);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    const subLines = doc.splitTextToSize(subtitleText, 86);
    doc.text(subLines, 38, 21);

    doc.setFillColor(0, 0, 0);
    doc.roundedRect(126, 4.5, 70, 21, 2, 2, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text("FECHA Y HORA:", 129.5, 10.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(doc.splitTextToSize(dateTimeText, 63)[0], 129.5, 14.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text("CONTROLADOR:", 129.5, 19.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(doc.splitTextToSize(controllerText, 63)[0], 129.5, 23.5);
}
function drawPdfSignatureSection(doc, yStart, titleLabel, driverLabel, footerLabel) {
    let y = yStart;
    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.text(titleLabel, 14, y);

    y += 4;
    doc.setDrawColor(185, 28, 28);
    doc.setLineWidth(0.6);
    doc.rect(14, y, 110, 40, 'D');

    const signatureDataUrl = getSignatureDataUrl();
    doc.addImage(signatureDataUrl, 'PNG', 15, y + 1, 108, 38);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text(driverLabel, 14, y + 44.5);
    doc.text(footerLabel, 14, y + 48.5);
    return y + 54;
}
async function generatePDFByFlow() {
    if (!hasSigned) {
        alert("Por favor, el chófer debe ingresar su firma antes de continuar.");
        return;
    }
    if (!VALID_DEPOTS.includes(selectedDepot)) {
        alert("Debe seleccionar un depósito (DPD FDL o DEPO LOMAS) en el menú principal.");
        navTo('menu');
        return;
    }

    if (activeFlow === 'dispatch') {
        await generateDispatchOutputs();
    } else if (activeFlow === 'returns') {
        await generateReturnsOutputs();
    } else if (activeFlow === 'collections') {
        await generateCollectionsOutputs();
    }

    const askPdf = activeFlow === 'dispatch' ? lastDispatchPdf : '';
    discardCurrentDraft();
    if (askPdf && !syncAnswerOf(askPdf)) {
        syncAskPdf = askPdf;
        resetAllFormsAndReturnMenu('sync-ask');
    } else {
        resetAllFormsAndReturnMenu();
    }
}
