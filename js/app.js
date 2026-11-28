// Arranque de la app: rutas, botones, actualizaciones y modo sin conexión.
import * as DB from './db.js';
import { EJERCICIOS, RENOMBRES } from './ejercicios.js';
import { S, $, esc, meta, toast, pintar, liberarUrls, cargarEjercicios, PESA } from './estado.js';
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
}
S.route = route;

// ---- Eventos globales ------------------------------------------------------------
document.addEventListener('click', async (ev) => {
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
  }
});

document.addEventListener('change', (ev) => {
  const manejar = CAMBIOS[ev.target.id];
  if (!manejar) return;
  const campo = ev.target;
  Promise.resolve(manejar(ev))
    .catch((err) => { console.error(err); toast(`Algo ha fallado: ${err.message}`); })
    .finally(() => { if (campo.type === 'file') campo.value = ''; });
});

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
  await route();
}

iniciar().catch((err) => {
  console.error(err);
  $('app').innerHTML = `<main class="pantalla"><h1>No se pudo abrir la app</h1><p>${esc(err.message)}</p><p class="apagado">Si estás en una pestaña privada, sal de ella: ahí no se puede guardar nada.</p></main>`;
});
