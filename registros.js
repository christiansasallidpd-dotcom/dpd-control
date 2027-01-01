/* DPD Argentina · registros.js · registros locales, vista previa de PDF y edición */
(window.DPD_FILES = window.DPD_FILES || {})['registros'] = '8.7';

// ===== Registros locales (PDF para vista previa y datos para editar) =====
async function recGet(id) {
    try { return await idbGet('recs', id); } catch (_) { return null; }
}

async function purgeOldRecs() {
    try {
        const all = await idbAll('recs');
        const limit = new Date();
        limit.setDate(limit.getDate() - 3);
        const y = limit.getFullYear();
        const m = String(limit.getMonth() + 1).padStart(2, '0');
        const d = String(limit.getDate()).padStart(2, '0');
        const minKey = `${y}-${m}-${d}`;
        for (const r of all) {
            if (r.dateKey && r.dateKey < minKey) await idbDel('recs', r.id);
        }
    } catch (_) {}
}

async function storeRecordPdf(pdfName, blob, flowKey, dateTime, depo) {
    try {
        const buf = await blob.arrayBuffer();
        await idbPut('recs', {
            id: pdfName,
            flow: flowKey,
            dateKey: String(dateTime).split(' ')[0],
            depo,
            signature: getSignatureDataUrl(),
            items: flowKey === 'collections' ? collectionItems.map(i => ({ seller: i.seller, scanned: i.scanned, controlled: i.controlled })) : null,
            pdf: buf
        });
    } catch (_) {}
    try {
        const b64 = await blobToBase64(blob);
        await syncEnqueue('pdf:' + pdfName, { tipo: 'pdf', nombre: pdfName, base64: b64 });
    } catch (_) {}
}

async function commitRecord(flowKey, rowValues, dateTimeStr) {
    const cfg = MODULE_CONFIG[flowKey];
    if (!cfg) return;
    const dateKey = String(dateTimeStr || '').split(' ')[0] || getTodayKey();
    const bucket = ensureDateBucket(dateKey);
    const pdfName = rowValues[rowValues.length - 1];
    bucket[flowKey] = bucket[flowKey] || [];
    const idx = bucket[flowKey].findIndex(r => r[r.length - 1] === pdfName);
    if (idx >= 0) bucket[flowKey][idx] = rowValues;
    else {
        bucket[flowKey].push(rowValues);
        if (!editCtx && typeof actSumar === 'function') actSumar({ dispatch: 'despacho', returns: 'devoluciones', collections: 'colectas', remito: 'remito', valor: 'valor' }[flowKey], 1);
    }
    if (['dispatch', 'returns', 'remito', 'valor'].includes(flowKey)) {          // modo y paquetes escaneados (para editar y para la planilla)
        bucket.adv = bucket.adv || {};
        if (advActivo(flowKey)) bucket.adv[pdfName] = { modo: 'Avanzado', codes: advCodigos(flowKey) };
        else delete bucket.adv[pdfName];
    }
    persistRecords();
    const advCols = ['dispatch', 'returns', 'remito', 'valor'].includes(flowKey) ? advColumnas(flowKey, bucket, pdfName) : [];
    const extra = flowKey === 'dispatch' ? [String((bucket.sync || {})[pdfName] || '')].concat(advCols) : advCols;   // SincronizoCarga + Modo + CodigosPaquetes
    await syncEnqueue('row:' + cfg.slug + ':' + pdfName,
        { tipo: 'row', modulo: cfg.slug, headers: cfg.headers, row: rowValues.concat(extra) });
}

// ----- Vista previa del PDF -----
let pdfJsPromise = null;
function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfJsPromise) return pdfJsPromise;
    pdfJsPromise = new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
        s.onload = () => {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
            res(window.pdfjsLib);
        };
        const fail = () => { pdfJsPromise = null; rej(new Error('No se pudo cargar el visor')); };
        s.onerror = fail;
        setTimeout(() => { if (!window.pdfjsLib) fail(); }, 15000);
        document.head.appendChild(s);
    });
    return pdfJsPromise;
}

async function previewRecordPdf(flow, idx) {
    const bucket = ensureDateBucket(getTodayKey());
    const row = (bucket[flow] || [])[idx];
    if (!row) return;
    const pdfName = row[row.length - 1];
    const modal = document.getElementById('pdf-modal');
    const body = document.getElementById('pdf-modal-body');
    const title = document.getElementById('pdf-modal-title');
    title.textContent = `${row[3] || ''} · ${(row[0] || '').split(' ')[1] || ''}`;
    body.innerHTML = '<p class="text-center text-sm text-neutral-300 py-10">Cargando PDF...</p>';
    modal.classList.remove('hidden');

    const rec = await recGet(pdfName);
    if (!rec || !rec.pdf) {
        body.innerHTML = '<p class="text-center text-sm text-amber-300 py-10 px-6">Este PDF no está guardado en este celular (se creó antes de esta versión o en otro dispositivo). Está disponible en la carpeta de Drive.</p>';
        return;
    }
    await showPdfBytes(new Uint8Array(rec.pdf.slice(0)), '');
}

// Dibuja un PDF (bytes) dentro del visor. "nota" es un aviso opcional que se muestra arriba.
async function showPdfBytes(bytes, nota) {
    const body = document.getElementById('pdf-modal-body');
    try {
        const pdfjsLib = await loadPdfJs();
        const doc = await pdfjsLib.getDocument({ data: bytes }).promise;
        body.innerHTML = '';
        if (nota) {
            const n = document.createElement('p');
            n.className = 'text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2';
            n.textContent = nota;
            body.appendChild(n);
        }
        const cssWidth = Math.max(280, body.clientWidth - 24);
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        for (let p = 1; p <= doc.numPages; p++) {
            const page = await doc.getPage(p);
            const base = page.getViewport({ scale: 1 });
            const scale = (cssWidth / base.width) * dpr;
            const vp = page.getViewport({ scale });
            const canvas = document.createElement('canvas');
            canvas.width = Math.floor(vp.width);
            canvas.height = Math.floor(vp.height);
            canvas.style.width = '100%';
            canvas.style.height = 'auto';
            canvas.className = 'bg-white rounded-lg shadow-lg block';
            body.appendChild(canvas);
            await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
        }
    } catch (err) {
        body.innerHTML = '<p class="text-center text-sm text-amber-300 py-10 px-6">No se pudo abrir el visor de PDF (se necesita conexión la primera vez). Probá de nuevo con internet.</p>';
    }
}

function closePdfPreview() {
    const modal = document.getElementById('pdf-modal');
    const body = document.getElementById('pdf-modal-body');
    if (modal) modal.classList.add('hidden');
    if (body) body.innerHTML = '';
}

// ----- Edición de registros del día -----
let editCtx = null;
let editSigKeep = false;
const EDIT_VIEWS = ['dispatch-form', 'returns-form', 'collections-form', 'signature'];
const DEFAULT_OBS = 'Sin observaciones registradas.';

function stripObs(text) {
    let t = String(text || '').replace(/\s*\[EDITADO\]\s*$/, '').trim();
    if (t === DEFAULT_OBS) t = '';
    return t;
}

function applyEditedMark(text) {
    if (!editCtx) return text;
    return String(text).replace(/\s*\[EDITADO\]\s*$/, '') + ' [EDITADO]';
}

function setEditBanners(text) {
    ['dispatch', 'returns', 'collections'].forEach(k => {
        const el = document.getElementById('edit-banner-' + k);
        if (!el) return;
        if (editCtx && editCtx.flow === k && text) {
            el.textContent = text;
            el.classList.remove('hidden');
        } else {
            el.classList.add('hidden');
        }
    });
}

function resetFormsOnly() {
    ['dispatchForm', 'returnsForm', 'collectionsForm', 'remitoForm', 'valorForm'].forEach(id => {
        const f = document.getElementById(id);
        if (f) f.reset();
    });
    collectionItems = [];
    renderCollectionsList();
    if (typeof advResetTodo === 'function') advResetTodo();
    validateDispatchForm();
    validateReturnsForm();
    validateCollectionsForm();
    if (typeof validateRemitoForm === 'function') { validateRemitoForm(); validateValorForm(); }
}

function cancelEdit() {
    editCtx = null;
    if (typeof applyRemoteEditUI === 'function') applyRemoteEditUI(false);
    editSigKeep = false;
    setEditBanners('');
    resetFormsOnly();
    applyOperatorPrefill();
    updateAllDateTimes();
}

function getSignatureDataUrl() {
    if (editSigKeep && editCtx && editCtx.signature) return editCtx.signature;
    return signatureCanvas.toDataURL('image/png');
}

function applyEditSignature() {
    if (!editCtx || !editCtx.signature) return;
    editSigKeep = true;
    hasSigned = true;
    const img = new Image();
    img.onload = () => {
        const cw = signatureCanvas.width;
        const ch = signatureCanvas.height;
        const scale = Math.min(cw / img.width, ch / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        signatureCtx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
    };
    img.src = editCtx.signature;
    const sub = document.getElementById('sig-subtitle');
    if (sub) sub.textContent = 'Se conserva la firma original. Tocá Limpiar solo si el chófer debe firmar de nuevo.';
}

// Carga una fila (con la forma de los registros locales) en el formulario del módulo
function fillFormFromRow(flow, row, rec) {
    const val = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    if (flow === 'dispatch') {
        val('driverName', row[3]);
        val('driverDni', row[4] === 'No informado' ? '' : row[4]);
        val('tourCode', row[5]);
        const m = String(row[6] || '').match(/(\d+)/);
        val('dockNum', m ? m[1] : '');
        val('controllerName', row[2]);
        val('stopsCount', row[7]);
        val('packagesCount', row[8]);
        val('observations', stripObs(row[9]));
        validateDispatchForm();
    } else if (flow === 'returns') {
        val('retControllerName', row[2]);
        val('retDriverName', row[3]);
        val('retTourCode', row[4]);
        val('retPackagesCount', row[5]);
        val('retPickupsCount', row[6]);
        val('retObservations', stripObs(row[7]));
        validateReturnsForm();
    } else {
        val('colControllerName', row[2]);
        val('colDriverName', row[3]);
        let items = rec && Array.isArray(rec.items) ? rec.items : null;
        if (!items) {
            items = String(row[8] || '').split(' | ').map(s => {
                const m = s.match(/^(.*) \[Esc:(\d+)\/Ctrl:(\d+)\/Dif:-?\d+\]$/);
                return m ? { seller: m[1], scanned: parseInt(m[2], 10), controlled: parseInt(m[3], 10) } : null;
            }).filter(Boolean);
        }
        collectionItems = items.map(i => ({ seller: i.seller, scanned: i.scanned, controlled: i.controlled }));
        renderCollectionsList();
        val('colObservations', stripObs(row[9]));
        validateCollectionsForm();
    }
}

async function startEditRecord(flow, idx) {
    const bucket = ensureDateBucket(getTodayKey());
    const row = (bucket[flow] || [])[idx];
    if (!row) return;
    if (row[1] !== selectedDepot) {
        alert(`Este registro es de ${row[1]}. Cambiá de depósito desde el menú para poder editarlo.`);
        return;
    }
    const pdfName = row[row.length - 1];
    const rec = await recGet(pdfName);

    resetFormsOnly();
    editCtx = { flow, pdfName, dateTime: row[0], signature: rec && rec.signature ? rec.signature : null };
    fillFormFromRow(flow, row, rec);
    if (flow !== 'collections') advCargarInfo(flow, (bucket.adv || {})[pdfName]);

    setEditBanners(`Editando registro #${idx + 1} · ${row[3] || ''}. Al guardar se agrega [EDITADO] a las observaciones.`);
    activeFlow = flow;
    navTo(flow === 'dispatch' ? 'dispatch-form' : flow === 'returns' ? 'returns-form' : 'collections-form');
}
// ===== Fin registros locales =====

// ---- Buscador de Registros: filtra las tarjetas que ya están en pantalla (propias, de otros e historial) ----
const REC_LISTAS = ['records-drafts-box', 'records-list-container', 'records-others-box', 'records-history-box'];
function recNorm(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function recFiltrar() {
    const inp = document.getElementById('records-search'); if (!inp) return;
    const palabras = recNorm(inp.value).split(/\s+/).filter(Boolean);
    let visibles = 0, total = 0;
    REC_LISTAS.forEach(id => {
        const box = document.getElementById(id); if (!box) return;
        Array.from(box.children).forEach(card => {
            if (!card.classList.contains('bg-neutral-900') || card.dataset.recFiltro === 'no') return;
            total++;
            const t = recNorm(card.textContent);
            const ok = palabras.every(p => t.includes(p));
            card.classList.toggle('hidden', !ok);
            if (ok) visibles++;
        });
    });
    const vacio = document.getElementById('records-search-empty');
    if (vacio) vacio.classList.toggle('hidden', !(palabras.length && total && !visibles));
}
(function () {
    if (typeof MutationObserver === 'undefined') return;
    const obs = new MutationObserver(() => { if (!recFiltrar.busy) { recFiltrar.busy = true; try { const i = document.getElementById('records-search'); if (i && i.value.trim()) recFiltrar(); } finally { recFiltrar.busy = false; } } });
    const iniciar = () => REC_LISTAS.forEach(id => { const b = document.getElementById(id); if (b) obs.observe(b, { childList: true }); });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
