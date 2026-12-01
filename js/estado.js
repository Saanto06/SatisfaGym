// Estado en memoria y utilidades que usan todas las pantallas.
import * as DB from './db.js';
import { escapar, fmtNum } from './logic.js';

export const APP = 'NotesGym';
export const VERSION = '0.4.0'; // cambia también VERSION en sw.js al publicar una versión nueva
export const SIETE_DIAS = 7 * 24 * 3600 * 1000;
export const esc = escapar;
export const $ = (id) => document.getElementById(id);

export const S = {
  ejercicios: [],
  porId: new Map(),
  wActual: null,            // entreno en curso mostrado ahora
  modoBib: 'anadir',        // anadir | cambiar | ver | rutina
  filtro: { q: '', g: null },
  form: null,               // borrador del formulario de "Terminar entreno"
  formW: null,
  borrador: null,           // rutina que se está creando o editando
  rango: 'mes',             // rango de la gráfica del cuaderno
  menuDatos: false,         // desplegable de configuración de Mis datos
  cmp: { a: 'sem0', b: 'sem1' }, // periodos que se comparan en el cuaderno
  destello: null,           // serie recién guardada (para el destello verde)
  urls: [],                 // URLs de fotos/vídeos que hay que liberar al cambiar de pantalla
  temporizador: null,
  swNuevo: null,
  filasVisibles: 3,
  bannerInicio: null,       // hora de inicio del entreno que muestra el aviso superior
  bannerLargo: false,       // el aviso ya está en modo "llevas más de 3 horas"
  route: null,
  cierreModal: null,        // cierra la ventana abierta (la usa el router)
};

export const CHECK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
export const CHECK_MINI = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
export const PESA = '<svg viewBox="0 0 24 24" width="55%" height="55%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 8v8M3 10v4M18 8v8M21 10v4M6 12h12"/></svg>';
export const CANDADO = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#14432C" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

export function toast(msg, ms = 3500) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('visible');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('visible'), ms);
}

export const pintar = (html) => { $('app').innerHTML = html; };

export function ir(hash) {
  if (location.hash === hash) S.route();
  else location.hash = hash;
}

export function liberarUrls() {
  for (const u of S.urls) URL.revokeObjectURL(u);
  S.urls = [];
}

/** Crea una URL temporal para una foto o vídeo y la apunta para liberarla después. */
export function urlDe(blob) {
  const u = URL.createObjectURL(blob);
  S.urls.push(u);
  return u;
}

export const meta = async (k, def = null) => {
  const r = await DB.get('meta', k);
  return r ? r.v : def;
};
export const setMeta = (k, v) => DB.put('meta', { k, v });

export async function cargarEjercicios() {
  S.ejercicios = await DB.getAll('exercises');
  S.porId = new Map(S.ejercicios.map((e) => [e.id, e]));
}

export const entrenoEnCurso = async () => (await DB.getAll('workouts')).find((w) => !w.fin) || null;

export async function nuevoEntreno(routineId = null, ejercicios = []) {
  return DB.add('workouts', {
    inicio: new Date().toISOString(), fin: null, ejercicios, idx: 0, descansoFin: null,
    descanso: await meta('descanso', 90), unidades: {}, sustituciones: {}, routine_id: routineId,
    titulo: null, sensacion: null, molestias: null, notas: null, nota_proxima: null,
  });
}

/** Series de la última vez que se hizo este ejercicio, antes de este entreno. */
export async function anteriorDe(exId, w) {
  const [sets, entrenos] = await Promise.all([DB.porIndice('sets', 'exercise', exId), DB.getAll('workouts')]);
  const validos = new Map();
  for (const x of entrenos) if (x.fin && x.id !== w.id && x.inicio < w.inicio) validos.set(x.id, x);
  const porEntreno = new Map();
  for (const s of sets) {
    if (!validos.has(s.workout_id)) continue;
    if (!porEntreno.has(s.workout_id)) porEntreno.set(s.workout_id, []);
    porEntreno.get(s.workout_id).push(s);
  }
  let mejor = null;
  for (const id of porEntreno.keys()) {
    if (mejor === null || validos.get(id).inicio > validos.get(mejor).inicio) mejor = id;
  }
  return mejor === null ? [] : porEntreno.get(mejor).sort((a, b) => a.num_serie - b.num_serie);
}

/** Texto de la primera serie de la última vez, por ejercicio: "24 × 10". */
export async function ultimasSeries() {
  const [sets, entrenos] = await Promise.all([DB.getAll('sets'), DB.getAll('workouts')]);
  const fin = new Map(entrenos.filter((w) => w.fin).map((w) => [w.id, w]));
  const mejor = new Map();
  for (const s of sets) {
    const w = fin.get(s.workout_id);
    if (!w) continue;
    const m = mejor.get(s.exercise_id);
    if (!m || w.inicio > m.inicio) mejor.set(s.exercise_id, { inicio: w.inicio, id: w.id, sets: [s] });
    else if (m.id === w.id) m.sets.push(s);
  }
  const res = new Map();
  for (const [id, m] of mejor) {
    m.sets.sort((a, b) => a.num_serie - b.num_serie);
    const s = m.sets[0];
    res.set(id, s.peso ? `${fmtNum(s.peso)} × ${s.reps}` : `${s.reps} reps`);
  }
  return res;
}

/** Imagen del ejercicio en una caja cuadrada; si no hay imagen, un icono. */
export function img(e, tam) {
  const dentro = e && e.imagen
    ? `<img class="ej-img" src="${esc(e.imagen)}" alt="" loading="lazy">`
    : `<span class="ej-img ph" aria-hidden="true">${PESA}</span>`;
  return `<div class="img-caja" style="width:${tam}px;height:${tam}px">${dentro}</div>`;
}

export function tabbar(activa) {
  const t = [['inicio', '#/', 'Entrenar'], ['cuaderno', '#/cuaderno', 'Cuaderno'], ['datos', '#/datos', 'Mis datos']];
  return `<nav class="tabbar" aria-label="Secciones">${t
    .map(([k, h, n]) => `<a href="${h}" class="${k === activa ? 'activa' : ''}"${k === activa ? ' aria-current="page"' : ''}>${n}</a>`)
    .join('')}</nav>`;
}

export const privacidad = (texto = 'Se guardan solo en este móvil.') =>
  `<p class="privacidad">${CANDADO}<span><b>Tus datos son privados.</b> ${texto}</span></p>`;

/**
 * Ventana emergente. Devuelve { valor, valores } del botón pulsado, o null si se cierra tocando fuera.
 * Los campos con atributo name se recogen en "valores".
 */
export function modal({ titulo, contenido = '', botones }) {
  return new Promise((resolve) => {
    const $m = $('modal');
    $m.hidden = false;
    $m.innerHTML = `<div class="modal-fondo" data-modal-cerrar></div>
      <div class="modal-caja" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
        <h2>${esc(titulo)}</h2>${contenido}
        <div class="modal-botones">${botones.map((b, i) => `<button class="btn ${b.clase || ''}" data-modal="${i}">${esc(b.texto)}</button>`).join('')}</div>
      </div>`;
    const cerrar = (resultado) => {
      $m.hidden = true;
      $m.innerHTML = '';
      $m.onclick = null;
      S.cierreModal = null;
      resolve(resultado);
    };
    S.cierreModal = () => cerrar(null);
    $m.onclick = (ev) => {
      const b = ev.target.closest('[data-modal]');
      if (b) {
        const valores = {};
        $m.querySelectorAll('[name]').forEach((c) => { valores[c.name] = c.type === 'checkbox' ? c.checked : c.value; });
        return cerrar({ valor: botones[Number(b.dataset.modal)].valor, valores });
      }
      if (ev.target.closest('[data-modal-cerrar]')) cerrar(null);
    };
  });
}

/** Comparte un archivo (hoja de compartir) o lo descarga. Devuelve false si se cancela. */
export async function entregarArchivo(archivo, titulo) {
  try {
    if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
      await navigator.share({ files: [archivo], title: titulo });
      return true;
    }
  } catch (e) {
    if (e.name === 'AbortError') return false;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(archivo);
  a.download = archivo.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return true;
}
