/* DPD Argentina · despachoext.js · Remito de despacho (a TPD / operadores externos) y Paquetes de valor */
(window.DPD_FILES = window.DPD_FILES || {})['despachoext'] = '1.0';

const dxV = id => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };

function validateRemitoForm() {
    const ok = dxV('remitoEmpresa').length >= 2 &&
        dxV('remitoDriverName').length >= 3 &&
        dxV('remitoDni').length >= 7 &&
        dxV('remitoControllerName').length >= 3 &&
        /^\d{1,4}$/.test(dxV('remitoPackagesCount')) && parseInt(dxV('remitoPackagesCount'), 10) >= 1;
    const b = document.getElementById('btnSignRemito'); if (b) b.disabled = !ok;
}
function validateValorForm() {
    const ok = dxV('valorDriverName').length >= 3 && dxV('valorControllerName').length >= 3 &&
        /^\d{1,4}$/.test(dxV('valorPackagesCount')) && parseInt(dxV('valorPackagesCount'), 10) >= 1;
    const b = document.getElementById('btnSignValor'); if (b) b.disabled = !ok;
}

/* ---------- Remito de despacho: mismo diseño que el remito impreso ---------- */
function roundedBox(doc, x, y, w, h, grosor) {
    doc.setDrawColor(0, 0, 0); doc.setLineWidth(grosor || 0.5);
    doc.roundedRect(x, y, w, h, 3, 3, 'D');
}
function drawPdfRemito(doc, c) {
    // c: { fechaHora, depo, controlador, empresa, direccion, cuit, chofer, dni, transporte, total, observaciones, codigos, pieTexto }
    const cod = c.codigos || [];
    const L = 8, W = 194;                        // margen izquierdo y ancho útil
    const Y_CAJA = 55, Y_PIES = 263, ALTO_PIES = 28;
    const largo = cod.reduce((m, x) => Math.max(m, String(x).length), 0);
    const COLS = largo <= 20 ? 4 : largo <= 30 ? 3 : largo <= 44 ? 2 : 1, ANCHO = (W - 6) / COLS;
    const FUENTE = largo <= 20 ? 8.5 : Math.min(8.5, ((ANCHO - 12) / (largo * 0.6)) / 0.3528);
    const FILA = 4.6;

    // ---- paginado: cuántas filas entran en cada hoja (en la última hay que dejar lugar a las firmas) ----
    const obsLineas = doc.splitTextToSize(c.observaciones || '', W - 10);
    const yIni1 = Y_CAJA + 24 + (c.observaciones ? 4 + obsLineas.length * 4.2 : 0);
    const yIniN = Y_CAJA + 10;
    const filasTot = Math.ceil(cod.length / COLS);
    const paginas = [];
    let resto = filasTot, pag = 0;
    while (true) {
        const yIni = pag === 0 ? yIni1 : yIniN;
        const capUlt = Math.max(0, Math.floor((Y_PIES - 6 - yIni) / FILA));
        const capMed = Math.max(1, Math.floor((286 - yIni) / FILA));
        if (resto <= capUlt) { paginas.push({ filas: resto, ultima: true, yIni }); break; }
        paginas.push({ filas: capMed, ultima: false, yIni });
        resto -= capMed; pag++;
    }

    let idx = 0;
    paginas.forEach((pg, n) => {
        if (n > 0) doc.addPage();
        // cabecera: logo + recuadro X
        doc.addImage(DPD_LOGO_PNG, 'PNG', L + 1, 7, 52, 52 * DPD_LOGO_RATIO);
        roundedBox(doc, 72, 6, 46, 18, 0.5);
        doc.setFont('helvetica', 'bold'); doc.setTextColor(0, 0, 0);
        doc.setFontSize(26); doc.text('X', 95, 17.5, { align: 'center' });
        doc.setFontSize(7.5); doc.text('DOCUMENTO NO FISCAL', 95, 22, { align: 'center' });
        // datos de DPD y del destino
        roundedBox(doc, L, 27, 96, 25, 0.5);
        doc.setFontSize(9); doc.text('DPD ARGENTINA S.A.', L + 4, 33);
        doc.setFont('helvetica', 'normal');
        doc.text('AV. FONDO DE LA LEGUA 1440', L + 4, 38);
        doc.text('(1640) MARTINEZ', L + 4, 43);
        doc.text('C.U.I.T.: 30-71798201-7', L + 4, 48);
        roundedBox(doc, L + 100, 27, W - 100, 25, 0.5);
        const campo = (rot, val, y) => {
            doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(0, 0, 0);
            doc.text(rot, L + 104, y);
            const x0 = L + 104 + doc.getTextWidth(rot) + 2;
            doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.3); doc.line(x0, y + 0.8, L + W - 4, y + 0.8);
            doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
            doc.text(doc.splitTextToSize(String(val || ''), L + W - 5 - x0)[0] || '', x0 + 1, y - 0.3);
        };
        campo('Empresa:', c.empresa, 34); campo('Dirección:', c.direccion, 41); campo('C.U.I.T.:', c.cuit, 48);
        // caja grande
        roundedBox(doc, L, Y_CAJA, W, pg.ultima ? Y_PIES - 3 - Y_CAJA : 286 - Y_CAJA, 0.6);
        doc.setTextColor(0, 0, 0);
        let y = Y_CAJA + 7;
        if (n === 0) {
            doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
            doc.text('REMITO DE DESPACHO', L + 5, y);
            doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
            doc.text(`${c.fechaHora}  ·  ${c.depo}  ·  Controló: ${c.controlador}`, L + W - 5, y, { align: 'right' });
            y += 6.5;
            doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
            doc.text(`Total de paquetes: ${c.total}`, L + 5, y);
            doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
            if (cod.length) doc.text(`${cod.length} ${cod.length === 1 ? 'paquete escaneado' : 'paquetes escaneados'}`, L + W - 5, y, { align: 'right' });
            y += 5;
            if (c.observaciones) {
                doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.text('Observaciones:', L + 5, y);
                doc.setFont('helvetica', 'normal'); doc.setTextColor(60, 60, 60);
                doc.text(obsLineas, L + 31, y);
                doc.setTextColor(0, 0, 0);
            }
            y = pg.yIni;
        } else {
            doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
            doc.text(`Remito de despacho · ${c.empresa} · ${c.chofer} · continuación del detalle`, L + 5, y);
            y = pg.yIni;
        }
        // detalle numerado
        for (let r = 0; r < pg.filas; r++) {
            y += FILA - 1;
            for (let k = 0; k < COLS; k++) {
                const i = idx + r * COLS + k;
                if (i >= cod.length) break;
                const x = L + 4 + k * ANCHO;
                doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(130, 130, 130);
                doc.text(String(i + 1).padStart(3, '0'), x, y);
                doc.setFont('courier', 'bold'); doc.setFontSize(FUENTE); doc.setTextColor(0, 0, 0);
                doc.text(String(cod[i]), x + 8, y);
            }
            y += 1;
        }
        idx += pg.filas * COLS;
        if (pg.ultima) {
            // datos del transportista, firma del chofer y sello del receptor
            roundedBox(doc, L, Y_PIES, 76, ALTO_PIES, 0.5);
            doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(0, 0, 0);
            doc.text('Datos del Transportista:', L + 3, Y_PIES + 6);
            const linea = (rot, val, yy) => {
                doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
                doc.text(rot, L + 3, yy);
                const x0 = L + 3 + doc.getTextWidth(rot) + 1.5;
                doc.setLineWidth(0.3); doc.line(x0, yy + 0.8, L + 73, yy + 0.8);
                doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5);
                doc.text(doc.splitTextToSize(String(val || ''), L + 72 - x0)[0] || '', x0 + 1, yy - 0.3);
            };
            linea('Chofer:', c.chofer, Y_PIES + 12.5); linea('DNI:', c.dni, Y_PIES + 18.5); linea('Empresa:', c.transporte, Y_PIES + 24.5);
            roundedBox(doc, L + 79, Y_PIES, 52, ALTO_PIES, 0.5);
            doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text('Firma del chofer:', L + 105, Y_PIES + 5, { align: 'center' });
            doc.addImage(getSignatureDataUrl(), 'PNG', L + 80, Y_PIES + 6.5, 50, ALTO_PIES - 8);
            roundedBox(doc, L + 134, Y_PIES, W - 134, ALTO_PIES, 0.5);
            doc.text('Sello y Firma receptor:', L + 134 + (W - 134) / 2, Y_PIES + 5, { align: 'center' });
        }
    });
    const total = doc.getNumberOfPages();
    for (let p = 1; p <= total; p++) {
        doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(120, 120, 120);
        doc.text(c.pieTexto, L, 295);
        doc.text(`Página ${p} de ${total}`, L + W, 295, { align: 'right' });
    }
}

async function generateRemitoOutputs() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const depo = selectedDepot;
    const chofer = dxV('remitoDriverName'), dni = dxV('remitoDni'), transporte = dxV('remitoTransporte');
    const empresa = dxV('remitoEmpresa'), direccion = dxV('remitoDireccion'), cuit = dxV('remitoCuit');
    const controlador = dxV('remitoControllerName'), fechaHora = dxV('remitoDateTime');
    const paquetes = dxV('remitoPackagesCount');
    const obs = dxV('remitoObservations');
    await autoRegisterDriver(chofer);
    setActiveOperator(controlador);
    drawPdfRemito(doc, {
        fechaHora, depo, controlador, empresa, direccion, cuit, chofer, dni, transporte, total: paquetes,
        observaciones: obs, codigos: advCodigos('remito'), pieTexto: `Remito de despacho · DPD Argentina · ${chofer} · DNI ${dni}`
    });
    const pdfName = buildPdfFileName(fechaHora, 'remito_de_despacho', controlador, '', chofer, depo, false);
    await storeRecordPdf(pdfName, doc.output('blob'), 'remito', fechaHora, depo);
    await commitRecord('remito', [fechaHora, depo, controlador, chofer, dni, transporte || 'No informado', empresa, direccion, cuit, paquetes, obs || 'Sin observaciones registradas.', pdfName], fechaHora);
}

/* ---------- Paquetes de valor: chofer + listado escaneado + total, con una firma ---------- */
async function generateValorOutputs() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const depo = selectedDepot;
    const chofer = dxV('valorDriverName'), controlador = dxV('valorControllerName'), fechaHora = dxV('valorDateTime');
    const paquetes = dxV('valorPackagesCount');
    await autoRegisterDriver(chofer);
    setActiveOperator(controlador);
    drawPdfControlSheet(doc, {
        subtitulo: 'Planilla de paquetes de valor',
        fechaHora, controlador, depo, chofer,
        cifras: [['PAQUETES DE VALOR', paquetes]],
        observaciones: null,
        firmaTexto: `Firma digitalizada de: ${chofer} - Depo: ${depo}`,
        pieTexto: 'Documento procesado por DPD Argentina - Paquetes de valor',
        codigos: advCodigos('valor'), subtituloCont: 'Paquetes de valor', tour: undefined
    });
    const pdfName = buildPdfFileName(fechaHora, 'paquetes_de_valor', controlador, '', chofer, depo, false);
    await storeRecordPdf(pdfName, doc.output('blob'), 'valor', fechaHora, depo);
    await commitRecord('valor', [fechaHora, depo, controlador, chofer, paquetes, pdfName], fechaHora);
}
