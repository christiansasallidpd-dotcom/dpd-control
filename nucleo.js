/* DPD Argentina · nucleo.js · estado general, configuración de módulos, arranque */
(window.DPD_FILES = window.DPD_FILES || {})['nucleo'] = '8.7';

const RECORDS_STORAGE_KEY = 'dpd_argentina_csv_rows_by_day_v1';
const DEPOT_STORAGE_KEY = 'dpd_argentina_selected_depot_v1';
const OPERATOR_STORAGE_KEY = 'dpd_argentina_active_operator_v1';
const OPERATOR_CONFIRMED_KEY = 'dpd_argentina_operator_confirmed_v1';
const OPERATORS_LIST_KEY = 'dpd_argentina_operators_list_v1';
const DRIVERS_LIST_KEY = 'dpd_argentina_drivers_list_v1';
const VALID_DEPOTS = ['DPD FDL', 'DEPO LOMAS'];

let currentView = 'home';
let activeFlow = 'dispatch';
let activeRecordsModule = 'dispatch';
let selectedDepot = '';
let activeOperator = '';
let isOperatorConfirmed = false;
let operatorsList = [];
let driversList = [];
let signatureCanvas, signatureCtx;
let isDrawing = false;
let hasSigned = false;
let collectionItems = [];
let recordsByDate = {};

const MODULE_CONFIG = {
    dispatch: {
        slug: 'control_de_despacho',
        label: 'Control de despacho',
        headers: ['FechaHora', 'Depo', 'Controlador', 'Chofer', 'DNI', 'Tour', 'Dock', 'Paradas', 'Paquetes', 'Observaciones', 'ArchivoPDF', 'SincronizoCarga', 'Modo', 'CodigosPaquetes']
    },
    returns: {
        slug: 'recepcion_de_devoluciones',
        label: 'Recepción de devoluciones',
        headers: ['FechaHora', 'Depo', 'Controlador', 'Chofer', 'Tour', 'Paquetes', 'Retiros', 'Observaciones', 'ArchivoPDF', 'Modo', 'CodigosPaquetes']
    },
    remito: {
        slug: 'remito_de_despacho',
        label: 'Remito de despacho',
        headers: ['FechaHora', 'Depo', 'Controlador', 'Chofer', 'DNI', 'Transporte', 'Empresa', 'Direccion', 'CUIT', 'Paquetes', 'Observaciones', 'ArchivoPDF', 'Modo', 'CodigosPaquetes']
    },
    valor: {
        slug: 'paquetes_de_valor',
        label: 'Paquetes de valor',
        headers: ['FechaHora', 'Depo', 'Controlador', 'Chofer', 'Paquetes', 'ArchivoPDF', 'Modo', 'CodigosPaquetes']
    },
    collections: {
        slug: 'recepcion_de_colectas',
        label: 'Recepción de colectas',
        headers: ['FechaHora', 'Depo', 'Controlador', 'Chofer', 'CantidadSellers', 'TotalEscaneada', 'TotalControlada', 'DiferenciaTotal', 'DetalleSellers', 'Observaciones', 'ArchivoPDF']
    }
};

// Subtítulo del encabezado: sección corta + depósito (cada pantalla lleva abajo su título completo)
const VIEW_SUBTITLES = {
    'home': 'Ingreso',
    'login-error': 'Ingreso',
    'sync-ask': 'Despacho',
    'guardia': 'Guardia',
    'motivos': 'Retornos',
    'meli': 'MELI',
    'reac': 'Reacond.',
    'inventario': 'Inventario',
    'busqueda': 'Búsqueda',
    'info': 'Info de paquete',
    'resumen': 'Resumen',
    'remito-form': 'Despacho',
    'valor-form': 'Despacho',
    'menu': 'Control operativo',
    'records': 'Registros',
    'options': 'Opciones',
    'dispatch-mode': 'Despacho',
    'dispatch-advanced': 'Despacho',
    'ingresos': 'Ingresos',
    'dispatch-form': 'Despacho',
    'returns-mode': 'Devoluciones',
    'returns-advanced': 'Devoluciones',
    'returns-form': 'Devoluciones',
    'collections-form': 'Colectas',
    'signature': 'Firma'
};

window.onload = async function() {
    loadPersistedRecords();
    loadPersistedLists();
    loadPersistedDepot();
    loadSession();
    loadDrafts();
    initBackGuard();
    updateAllDateTimes();
    initSignatureCanvas();
    applyOperatorPrefill();
    validateDispatchForm();
    validateReturnsForm();
    validateCollectionsForm();
    renderCollectionsList();
    recomposeLists();
    updateSummaryCounters();
    purgeOldRecs();
    updateSyncStatus();
    fetchListas(false);
    flushSyncQueue();
    setInterval(() => fetchListas(false), 300000);
    renderSessionUI();
    navTo(menuTargetView());
};

function getTodayKey() {
    return getFormattedNow().split(' ')[0];
}

function ensureDateBucket(dateKey) {
    if (!recordsByDate[dateKey]) {
        recordsByDate[dateKey] = {
            dispatch: [],
            returns: [],
            remito: [],
            valor: [],
            collections: []
        };
    }
    return recordsByDate[dateKey];
}

function loadPersistedRecords() {
    try {
        const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                recordsByDate = parsed;
            }
        }
    } catch (_) {}
}

function persistRecords() {
    try {
        localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(recordsByDate));
    } catch (_) {}
    updateSummaryCounters();
}
