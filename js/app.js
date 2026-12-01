// Arranque de la app: rutas, botones, actualizaciones y modo sin conexión.
import * as DB from './db.js';
import { EJERCICIOS, RENOMBRES } from './ejercicios.js';
import { S, $, esc, meta, toast, pintar, liberarUrls, cargarEjercicios, entrenoEnCurso, PESA } from './estado.js';
import { tiempo, esEntrenoLargo, clasificarGesto } from './logic.js';
import * as entreno from './entreno.js';
import * as datos from './datos.js';
import * as sonido from './sonido.js';

const RUTAS = { ...entreno.rutas, ...datos.rutas };
const ACCIONES = {
  ...entreno.acciones,
  ...datos.acciones,
  actualizar() {
    if (S.swNuevo) S.swNuevo.postMessage({ tipo: 'SKIP_WAITING' });
  },
};
const CAMBIOS = { ...entreno.cambios, ...datos.cambios };

let bloqueo = false;

// ---- Rutas -------------------------------------------------------------------
async function route() {
  clearInterval(S.temporizador);
  S.temporizador = null;
  liberarUrls();
  if (S.cierreModal) S.cierreModal(); // si había una ventana abierta, se cierra
  window.scrollTo(0, 0);
  const partes = location.hash.replace(/^#\/?/, '').split('/');
  let ruta = partes[0] || 'inicio';
  if (ruta === 'historial') ruta = 'cuaderno';
  const pantalla = RUTAS[ruta] || RUTAS.inicio;
  try {
    await pantalla(partes[1]);
  } catch (err) {
    console.error(err);
    pintar(`<main class="pantalla"><h1>Algo ha fallado</h1><p>${esc(err.message)}</p><a class="btn negro" href="#/">Volver al inicio</a></main>`);
  }
  await refrescarBanner();
}
S.route = route;

// ---- Aviso del entreno en curso -------------------------------------------------------
// Sale en todas las pantallas menos en las del propio entreno, con el tiempo en marcha.
async function refrescarBanner() {
  try {
    const [ruta, arg] = location.hash.replace(/^#\/?/, '').split('/');
    const enFlujo = ruta === 'entreno' || ruta === 'terminar' || (ruta === 'biblioteca' && (arg === 'anadir' || arg === 'cambiar'));
    const caja = $('banner-entreno');
    const w = enFlujo ? null : await entrenoEnCurso();
    if (!w) {
      caja.hidden = true;
      caja.innerHTML = '';
      document.body.classList.remove('con-banner');
      S.bannerInicio = null;
      return;
    }
    const rutina = w.routine_id ? await DB.get('routines', w.routine_id) : null;
    S.bannerInicio = new Date(w.inicio).getTime();
    S.bannerLargo = esEntrenoLargo(w.inicio);
    caja.hidden = false;
    caja.className = S.bannerLargo ? 'largo' : '';
    caja.innerHTML = `<div class="banner-dentro">
      <a class="banner-link" href="#/entreno" aria-label="Volver al entreno en curso">
        <span class="punto" aria-hidden="true"></span>
        <span class="banner-texto"><b>Entreno en curso</b><small>${esc(rutina ? rutina.nombre : 'Rutina rápida')}${S.bannerLargo ? ' · ¿Sigue en marcha?' : ''}</small></span>
        <span class="banner-tiempo" id="banner-tiempo">${tiempo((Date.now() - S.bannerInicio) / 1000)}</span>
      </a>
      ${S.bannerLargo ? '<button class="banner-terminar" data-act="terminar">Terminar</button>' : ''}
    </div>`;
    document.body.classList.add('con-banner');
  } catch (err) {
    console.warn('No se pudo mostrar el aviso del entreno:', err);
  }
}

function tictacBanner() {
  if (!S.bannerInicio) return;
  const t = $('banner-tiempo');
  if (t) t.textContent = tiempo((Date.now() - S.bannerInicio) / 1000);
  if ((Date.now() - S.bannerInicio >= 3 * 3600 * 1000) !== S.bannerLargo) refrescarBanner();
}

// ---- Eventos globales ------------------------------------------------------------
document.addEventListener('click', async (ev) => {
  if (!ev.target.closest('.borrar-serie')) {
    document.querySelectorAll('.fila-wrap.abierta').forEach((f) => f.classList.remove('abierta'));
  }
  const el = ev.target.closest('[data-act]');
  if (!el || bloqueo || el.disabled) return;
  const accion = ACCIONES[el.dataset.act];
  if (!accion) return;
  bloqueo = true;
  try {
    await accion(el);
  } catch (err) {
    console.error(err);
    toast(`Algo ha fallado: ${err.message}`);
  } finally {
    bloqueo = false;
  }
});

document.addEventListener('input', (ev) => {
  if (ev.target.id === 'bib-q') {
    S.filtro.q = ev.target.value;
    entreno.refrescarBiblioteca();
  } else if (ev.target.closest && ev.target.closest('.fila')) {
    entreno.registrarEscritura(ev.target); // lo que escribes no se pierde al guardar otra serie
  }
});

document.addEventListener('change', (ev) => {
  if (ev.target.closest && ev.target.dataset && ev.target.dataset.campo && ev.target.closest('.fila')) {
    entreno.persistirBorrador();
    return;
  }
  const manejar = CAMBIOS[ev.target.id];
  if (!manejar) return;
  const campo = ev.target;
  Promise.resolve(manejar(ev))
    .catch((err) => { console.error(err); toast(`Algo ha fallado: ${err.message}`); })
    .finally(() => { if (campo.type === 'file') campo.value = ''; });
});

// Arrastres: cambiar de ejercicio, enseñar "borrar" en una serie y cerrar el panel de configuración.
let toque = null;
document.addEventListener('touchstart', (ev) => {
  const t = ev.changedTouches && ev.changedTouches[0];
  toque = t ? { x0: t.clientX, y0: t.clientY, objetivo: ev.target } : null;
}, { passive: true });
document.addEventListener('touchend', (ev) => {
  const t = ev.changedTouches && ev.changedTouches[0];
  if (!toque || !t) return;
  const g = { ...toque, x1: t.clientX, y1: t.clientY };
  toque = null;
  alGesto(g).catch((err) => console.error(err));
}, { passive: true });

async function alGesto(g) {
  if (document.querySelector('.drawer.abierto')) {
    if (clasificarGesto(g.x1 - g.x0, g.y1 - g.y0, g.x0) === 'derecha') await ACCIONES.menuDatos();
    return;
  }
  await entreno.procesarGesto(g);
}

// El primer toque desbloquea el audio del navegador (hace falta para que suene el ping).
document.addEventListener('pointerdown', () => sonido.desbloquear(), { passive: true });

// Si una imagen de ejercicio no existe, se muestra un icono.
document.addEventListener('error', (ev) => {
  const t = ev.target;
  if (!t || t.tagName !== 'IMG' || !t.classList.contains('ej-img')) return;
  const ph = document.createElement('span');
  ph.className = 'ej-img ph';
  ph.setAttribute('aria-hidden', 'true');
  ph.innerHTML = PESA;
  t.replaceWith(ph);
}, true);

// ---- Actualizaciones, sin conexión y arranque ---------------------------------------
function mostrarAviso(html) {
  const a = $('aviso');
  a.hidden = false;
  a.innerHTML = html;
}

function avisoVersionNueva(sw) {
  S.swNuevo = sw;
  mostrarAviso('Hay una versión nueva. <button class="btn negro mini" data-act="actualizar">Actualizar</button>');
}

function registrarSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) avisoVersionNueva(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const nuevo = reg.installing;
      if (!nuevo) return;
      nuevo.addEventListener('statechange', () => {
        if (nuevo.state === 'installed' && navigator.serviceWorker.controller) avisoVersionNueva(nuevo);
      });
    });
  }).catch((e) => console.warn('Sin modo sin conexión:', e));
  let recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recargando) return;
    recargando = true;
    location.reload();
  });
}

/** Si no se cargó la hoja de estilos (por ejemplo, falta la carpeta css), lo dice claramente. */
function comprobarEstilos() {
  if (typeof getComputedStyle !== 'function') return;
  if (getComputedStyle(document.body).backgroundColor === 'rgb(246, 243, 236)') return;
  mostrarAviso('No se cargó el diseño (css/style.css). Comprueba que subiste la carpeta <b>css</b> y recarga.');
}

async function iniciar() {
  comprobarEstilos();
  if (!window.indexedDB) throw new Error('Este navegador no permite guardar datos.');
  await DB.abrir();
  await DB.sembrar(EJERCICIOS, RENOMBRES);
  await cargarEjercicios();
  sonido.configurar(await meta('sonido', true));
  registrarSW();
  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refrescarBanner(); });
  setInterval(tictacBanner, 1000);
  await route();
}

iniciar().catch((err) => {
  console.error(err);
  $('app').innerHTML = `<main class="pantalla"><h1>No se pudo abrir la app</h1><p>${esc(err.message)}</p><p class="apagado">Si estás en una pestaña privada, sal de ella: ahí no se puede guardar nada.</p></main>`;
});
