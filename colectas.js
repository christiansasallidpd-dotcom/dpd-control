/* DPD Argentina · colectas.js · Recepción de colectas */
(window.DPD_FILES = window.DPD_FILES || {})['colectas'] = '8.2';

function addCollectionItem() {
    const seller = document.getElementById('sellerInput').value.trim();
    const scanned = document.getElementById('scannedInput').value.trim();
    const controlled = document.getElementById('controlledInput').value.trim();

    if (!seller || scanned === '' || controlled === '') {
        alert("Completá Seller, Cantidad escaneada y Cantidad controlada para agregarlo.");
        return;
    }

    collectionItems.push({
        seller,
        scanned: parseInt(scanned, 10),
        controlled: parseInt(controlled, 10)
    });

    document.getElementById('sellerInput').value = '';
    document.getElementById('scannedInput').value = '';
    document.getElementById('controlledInput').value = '';
    document.getElementById('sellerInput').focus();

    renderCollectionsList();
    validateCollectionsForm();
}
function removeCollectionItem(index) {
    collectionItems.splice(index, 1);
    renderCollectionsList();
    validateCollectionsForm();
}
function renderCollectionsList() {
    const container = document.getElementById('collectionsList');
    const badge = document.getElementById('sellerCountBadge');
    badge.textContent = `${collectionItems.length} ${collectionItems.length === 1 ? 'cargado' : 'cargados'}`;

    if (collectionItems.length === 0) {
        container.innerHTML = `<p id="emptyCollectionsMsg" class="text-xs text-neutral-500 text-center py-2">Aún no se agregaron sellers.</p>`;
        return;
    }

    container.innerHTML = collectionItems.map((item, idx) => {
        const diff = item.controlled - item.scanned;
        const diffText = diff === 0 ? 'OK' : (diff > 0 ? `+${diff}` : `${diff}`);
        const diffClass = diff === 0 ? 'text-emerald-400' : 'text-red-400 font-bold';
        return `
            <div class="flex items-center justify-between bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs">
                <div class="pr-2">
                    <span class="font-bold text-white block">${escapeHtml(item.seller)}</span>
                    <span class="text-neutral-400">Esc: <strong class="text-neutral-200">${item.scanned}</strong> · Ctrl: <strong class="text-neutral-200">${item.controlled}</strong> · Dif: <span class="${diffClass}">${diffText}</span></span>
                </div>
                <button type="button" onclick="removeCollectionItem(${idx})" class="text-neutral-500 hover:text-red-500 p-1.5 transition" title="Quitar">
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </div>
        `;
    }).join('');
}
function validateCollectionsForm() {
    const controllerName = document.getElementById('colControllerName').value.trim();
    const driverName = document.getElementById('colDriverName').value.trim();
    const isValid = controllerName.length >= 3 && driverName.length >= 3 && collectionItems.length >= 1;
    document.getElementById('btnSignCollections').disabled = !isValid;
}
async function generateCollectionsOutputs() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    const depotName = selectedDepot;
    const dateTime = document.getElementById('colDateTime').value;
    const controllerName = document.getElementById('colControllerName').value.trim();
    const driverName = document.getElementById('colDriverName').value.trim();
    const observations = applyEditedMark(document.getElementById('colObservations').value.trim() || 'Sin observaciones registradas.');

    await autoRegisterDriver(driverName);
    setActiveOperator(controllerName);

    drawPdfSection1(doc, 'Planilla de recepción de colectas', dateTime, controllerName, depotName);

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(14, 36, 182, 22, 'D');

    doc.setFontSize(10);
    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.text("CHÓFER:", 18, 49);
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(11.5);
    doc.text(doc.splitTextToSize(`${driverName} (${depotName})`, 88)[0], 45, 49);

    doc.setFillColor(185, 28, 28);
    doc.rect(132, 39, 58, 16, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text("SELLERS EN PLANILLA", 138, 45.5);
    doc.setFontSize(13);
    doc.text(`${collectionItems.length}`, 158, 52.5);

    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.text("Detalle por Seller", 14, 68);

    doc.setFillColor(0, 0, 0);
    doc.rect(14, 72, 182, 8, 'F');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text("SELLER", 18, 77.5);
    doc.text("ESCANEADA", 112, 77.5);
    doc.text("CONTROLADA", 142, 77.5);
    doc.text("DIFERENCIA", 172, 77.5);

    let y = 86;
    let totalScanned = 0;
    let totalControlled = 0;

    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.3);

    collectionItems.forEach((item, idx) => {
        if (y > 220) {
            doc.addPage();
            drawPdfSection1(doc, 'Planilla de recepción de colectas', dateTime, controllerName, depotName);
            y = 40;
        }
        const diff = item.controlled - item.scanned;
        totalScanned += item.scanned;
        totalControlled += item.controlled;

        if (idx % 2 === 0) {
            doc.setFillColor(245, 245, 245);
            doc.rect(14, y - 5.5, 182, 8, 'F');
        }
        doc.rect(14, y - 5.5, 182, 8, 'D');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(0, 0, 0);
        const sellerShort = doc.splitTextToSize(item.seller, 90)[0];
        doc.text(sellerShort, 18, y);

        doc.setFont('helvetica', 'normal');
        doc.text(String(item.scanned), 118, y);
        doc.text(String(item.controlled), 149, y);

        doc.setFont('helvetica', 'bold');
        doc.setTextColor(diff === 0 ? 0 : 185, diff === 0 ? 0 : 28, diff === 0 ? 0 : 28);
        doc.text(diff === 0 ? "0" : (diff > 0 ? `+${diff}` : `${diff}`), 178, y);

        y += 8;
    });

    const totalDiff = totalControlled - totalScanned;
    doc.setFillColor(235, 235, 235);
    doc.rect(14, y - 5.5, 182, 8.5, 'F');
    doc.setDrawColor(0, 0, 0);
    doc.rect(14, y - 5.5, 182, 8.5, 'D');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(185, 28, 28);
    doc.text("TOTAL GENERAL", 18, y);
    doc.setTextColor(0, 0, 0);
    doc.text(String(totalScanned), 118, y);
    doc.text(String(totalControlled), 149, y);
    doc.setTextColor(185, 28, 28);
    doc.text(totalDiff === 0 ? "0" : (totalDiff > 0 ? `+${totalDiff}` : `${totalDiff}`), 178, y);

    y += 12;
    if (y > 195) {
        doc.addPage();
        drawPdfSection1(doc, 'Planilla de recepción de colectas', dateTime, controllerName, depotName);
        y = 38;
    }

    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.text("Observaciones:", 14, y);

    y += 4;
    doc.setDrawColor(0, 0, 0);
    doc.rect(14, y, 182, 18, 'D');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(60, 60, 60);
    const splitObs = doc.splitTextToSize(observations, 176);
    doc.text(splitObs, 17, y + 6);

    drawPdfSignatureSection(
        doc,
        y + 25,
        "Conformidad y firma del chófer:",
        `Firma única de conformidad del chófer: ${driverName} - Depo: ${depotName}`,
        `Documento procesado por DPD Argentina - Recepción de Colectas`
    );

    const pdfName = editCtx ? editCtx.pdfName : buildPdfFileName(dateTime, 'recepcion_de_colectas', controllerName, 'COLECTA', driverName, depotName);
    await storeRecordPdf(pdfName, doc.output('blob'), 'collections', dateTime, depotName);

    const sellersSummary = collectionItems
        .map(i => `${i.seller} [Esc:${i.scanned}/Ctrl:${i.controlled}/Dif:${i.controlled - i.scanned}]`)
        .join(' | ');

    await commitRecord(
        'collections',
        [dateTime, depotName, controllerName, driverName, collectionItems.length, totalScanned, totalControlled, totalDiff, sellersSummary, observations, pdfName],
        dateTime
    );
}
