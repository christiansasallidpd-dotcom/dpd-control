/* DPD Argentina · tema.js · Modo claro / oscuro (se recuerda en este celular) */
(window.DPD_FILES = window.DPD_FILES || {})['tema'] = '1.0';

const TEMA_KEY = 'dpd_tema_v1';
function temaActual() {
    try { return localStorage.getItem(TEMA_KEY) === 'oscuro' ? 'oscuro' : 'claro'; } catch (_) { return 'claro'; }
}
function aplicarTema() {
    const oscuro = temaActual() === 'oscuro';
    document.body.classList.toggle('tema-claro', !oscuro);
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', oscuro ? '#0a0a0a' : '#dc0032');
    const sw = document.getElementById('tema-switch');
    if (sw) { sw.checked = oscuro; }
    const lb = document.getElementById('tema-estado');
    if (lb) lb.textContent = oscuro ? 'Modo oscuro activado' : 'Modo claro activado';
}
function setTema(oscuro) {
    try { localStorage.setItem(TEMA_KEY, oscuro ? 'oscuro' : 'claro'); } catch (_) {}
    aplicarTema();
}
document.addEventListener('DOMContentLoaded', aplicarTema);
if (document.readyState !== 'loading') aplicarTema();
