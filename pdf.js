/* DPD Argentina · pdf.js · dibujo común de los PDF y generación */
(window.DPD_FILES = window.DPD_FILES || {})['pdf'] = '8.4';

/* ---------- Encabezado común (sin logo): DPD ARGENTINA + planilla a la izquierda, recuadro negro a la derecha ---------- */
function drawPdfSection1(doc, subtitleText, dateTimeText, controllerText, depoText, dockText) {
    doc.setFillColor(185, 28, 28);
    doc.rect(0, 0, 210, 34, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(21);
    doc.text('DPD ARGENTINA', 14, 17);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.text(doc.splitTextToSize(subtitleText, 86)[0], 14, 25.5);

    // recuadro negro con letras blancas, 2 x 2
    doc.setFillColor(0, 0, 0);
    doc.roundedRect(104, 4, 92, 26, 2, 2, 'F');
    const celdas = [
        ['FECHA Y HORA', dateTimeText, 108, 10.5],
        ['DEPÓSITO', depoText, 154, 10.5],
        ['CONTROLADOR', controllerText, 108, 21],
        ['DOCK', dockText, 154, 21]
    ];
    celdas.forEach(([lab, val, x, y]) => {
        if (val === undefined || val === null) return;
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        doc.text(lab, x, y);
        doc.setFontSize(9.5);
        const ancho = x === 108 ? 44 : 38;
        doc.text(doc.splitTextToSize(String(val), ancho)[0], x, y + 4.6);
    });
    doc.setTextColor(0, 0, 0);
}

/* Planilla de control (despacho / devoluciones):
   chofer + tour en una línea, a la izquierda el bloque rojo con dos cifras y a la derecha la firma,
   observaciones a todo el ancho y, si hay, el detalle de carga (paquetes escaneados). */
function drawPdfControlSheet(doc, c) {
    // c: { subtitulo, fechaHora, controlador, depo, dock, chofer, dni, tour, cifras:[[rótulo,valor],[rótulo,valor]], observaciones, firmaTexto, pieTexto, codigos }
    drawPdfSection1(doc, c.subtitulo, c.fechaHora, c.controlador, c.depo, c.dock);

    let y = 40;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(14, y, 182, 11, 'D');
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(185, 28, 28);
    doc.text('CHÓFER:', 18, y + 7);
    doc.setTextColor(0, 0, 0);
    let x = 18 + doc.getTextWidth('CHÓFER:') + 2;
    const nombre = doc.splitTextToSize(c.chofer, 88)[0];
    doc.text(nombre, x, y + 7);
    x += doc.getTextWidth(nombre) + 2;
    doc.setFont('helvetica', 'normal');
    if (c.dni !== undefined) doc.text(`(DNI: ${c.dni || 'No informado'})`, x, y + 7);
    if (c.tour !== undefined) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(185, 28, 28);
        doc.text('TOUR:', 150, y + 7);
        doc.setTextColor(0, 0, 0);
        doc.text(String(c.tour), 150 + doc.getTextWidth('TOUR:') + 2, y + 7);
    }

    // bloque rojo (izquierda) + firma (derecha), a la misma altura
    y += 15;
    const alto = 36;
    doc.setFillColor(185, 28, 28);
    doc.rect(14, y, 62, alto, 'F');
    doc.setTextColor(255, 255, 255);
    c.cifras.forEach((f, i) => {
        const yy = y + 12 + i * 15;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.text(f[0], 19, yy);
        doc.setFontSize(15);
        doc.text(String(f[1]), 71, yy + 0.5, { align: 'right' });
    });
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.3);
    if (c.cifras.length > 1) doc.line(19, y + 18, 71, y + 18);

    doc.setDrawColor(185, 28, 28);
    doc.setLineWidth(0.6);
    doc.rect(80, y, 116, alto, 'D');
    doc.addImage(getSignatureDataUrl(), 'PNG', 81, y + 1, 114, alto - 2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 100, 100);
    doc.text(doc.splitTextToSize(c.firmaTexto, 182)[0], 14, y + alto + 4.5);

    // observaciones
    y += alto + 12;
    if (c.observaciones !== null && c.observaciones !== undefined) {
        doc.setFontSize(11);
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'bold');
        doc.text('Observaciones:', 14, y);
        y += 4;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        const lineas = doc.splitTextToSize(c.observaciones, 176);
        const hObs = Math.max(16, lineas.length * 4.2 + 7);
        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.5);
        doc.rect(14, y, 182, hObs, 'D');
        doc.setTextColor(60, 60, 60);
        doc.text(lineas, 17, y + 6);
        y += hObs + 8;
    }

    if (Array.isArray(c.codigos) && c.codigos.length) drawPdfDetalle(doc, y, c);
    drawPdfPies(doc, c.pieTexto);
}

// Detalle de carga: 4 columnas numeradas, con salto de página si hace falta
function drawPdfDetalle(doc, yInicio, c) {
    const cod = c.codigos, FILA = 4.6, LIMITE = 279;
    // etiquetas de otros clientes pueden ser largas: menos columnas (y letra más chica) para que entren
    const largo = cod.reduce((m, x) => Math.max(m, String(x).length), 0);
    const COLS = largo <= 20 ? 4 : largo <= 30 ? 3 : largo <= 44 ? 2 : 1, ANCHO = 182 / COLS;
    const FUENTE = largo <= 20 ? 8.5 : Math.min(8.5, ((ANCHO - 12) / (largo * 0.6)) / 0.3528);
    let y = yInicio;
    const titulo = () => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(0, 0, 0);
        doc.text(`Detalle de carga · ${cod.length} ${cod.length === 1 ? 'paquete escaneado' : 'paquetes escaneados'}`, 14, y);
        y += 4;
    };
    if (y + 4 + FILA * 3 > LIMITE) { doc.addPage(); y = 18; }
    titulo();
    let inicio = y, filas = Math.ceil(cod.length / COLS);
    const marco = (desde, hasta) => {
        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.5);
        doc.rect(14, desde, 182, hasta - desde, 'D');
    };
    y += 1.5;
    for (let r = 0; r < filas; r++) {
        if (y + FILA > LIMITE) {
            marco(inicio, y + 1);
            doc.addPage();
            doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(185, 28, 28);
            doc.text(`DPD ARGENTINA · ${c.subtitulo} · ${c.chofer}${c.tour !== undefined ? ' · Tour ' + c.tour : ''} · continuación del detalle de carga`, 14, 12);
            y = 18; inicio = y; y += 1.5;
        }
        y += FILA - 1;
        for (let k = 0; k < COLS; k++) {
            const i = r * COLS + k;
            if (i >= cod.length) break;
            const x = 14 + k * ANCHO + 2.5;
            doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(130, 130, 130);
            doc.text(String(i + 1).padStart(3, '0'), x, y);
            doc.setFont('courier', 'bold'); doc.setFontSize(FUENTE); doc.setTextColor(0, 0, 0);
            doc.text(String(cod[i]), x + 8, y);
        }
        y += 1;
    }
    marco(inicio, y + 0.5);
}

// Pie de todas las páginas
function drawPdfPies(doc, texto) {
    const n = doc.getNumberOfPages();
    for (let p = 1; p <= n; p++) {
        doc.setPage(p);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(120, 120, 120);
        doc.text(texto, 14, 289);
        doc.text(`Página ${p} de ${n}`, 196, 289, { align: 'right' });
    }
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
        alert("El chófer debe firmar antes de continuar.");
        return;
    }
    if (!VALID_DEPOTS.includes(selectedDepot)) {
        alert("Tu usuario no tiene un depósito asignado. Consultá con el administrador.");
        navTo('menu');
        return;
    }

    if (activeFlow === 'dispatch') {
        await generateDispatchOutputs();
    } else if (activeFlow === 'returns') {
        await generateReturnsOutputs();
    } else if (activeFlow === 'remito') {
        await generateRemitoOutputs();
    } else if (activeFlow === 'valor') {
        await generateValorOutputs();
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
