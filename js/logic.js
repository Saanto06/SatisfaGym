// Funciones puras: no tocan la pantalla ni la base de datos (se pueden probar solas).

export const SENSACIONES = ['Muy mal', 'Mal', 'Normal', 'Bien', 'Muy bien'];
export const MOLESTIAS = [
  ['ninguna', 'Ninguna'],
  ['leves', 'Leves'],
  ['importantes', 'Importantes'],
];

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Fuerza estimada (fórmula de Epley). */
export const epley = (peso, reps) => (peso || 0) * (1 + reps / 30);

/** Mejor fuerza estimada de una lista de series. */
export function mejorRM(series) {
  return series.reduce((m, s) => Math.max(m, epley(s.peso, s.reps)), 0);
}

/** 24 -> "24", 22.5 -> "22,5" */
export function fmtNum(n) {
  return String(Math.round(n * 10) / 10).replace('.', ',');
}

/** "22,5" -> 22.5 ; vacío o inválido -> null */
export function parseNum(texto) {
  const t = String(texto ?? '').trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** 75 -> "01:15" */
export function mmss(seg) {
  const s = Math.max(0, Math.round(seg));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Tiempo de entreno: 2105 -> "35:05"; 4000 -> "1:06:40" */
export function tiempo(seg) {
  const s = Math.max(0, Math.floor(seg));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const dos = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${dos(m)}:${dos(r)}` : `${dos(m)}:${dos(r)}`;
}

/** "Hoy" o "3 nov" (con año si no es el actual). */
export function fmtFecha(iso, ahora = new Date()) {
  const d = new Date(iso);
  if (d.toDateString() === ahora.toDateString()) return 'Hoy';
  const base = `${d.getDate()} ${MESES[d.getMonth()]}`;
  return d.getFullYear() === ahora.getFullYear() ? base : `${base} ${d.getFullYear()}`;
}

/** Cambio porcentual de nuevo respecto a viejo (null si no hay con qué comparar). */
export function pct(nuevo, viejo) {
  if (!viejo) return null;
  return ((nuevo - viejo) / viejo) * 100;
}

export function fmtPct(v) {
  const r = Math.round(Math.abs(v) * 10) / 10;
  return `${v >= 0 ? '+' : '−'}${String(r).replace('.', ',')} %`;
}

/** Cómo se anota el peso según el equipo del ejercicio. */
export function tipoPeso(ex) {
  const cardio = ex.grupo === 'Cardio';
  const base = { cabecera: 'Peso', nota: '', opcional: false, unidades: false, reps: cardio ? 'Min' : 'Reps' };
  if (cardio) {
    return { ...base, cabecera: 'Nivel', nota: 'Pon los minutos en la columna Min.', opcional: true };
  }
  switch (ex.equipo) {
    case 'Mancuernas':
      return { ...base, cabecera: 'Kg c/u', nota: 'Peso de cada mancuerna.' };
    case 'Barra':
      return { ...base, cabecera: 'Kg total', nota: 'Peso total, con la barra incluida.' };
    case 'Peso corporal':
      return { ...base, cabecera: '+ Kg', nota: 'Lastre extra. Déjalo vacío si no usas peso.', opcional: true };
    case 'Smith':
      return { ...base, cabecera: 'Kg discos', nota: 'Peso de los discos que añades; la barra de la Smith pesa distinto según la máquina.' };
    case 'Máquina':
    case 'Polea':
      return { ...base, nota: 'Elige kg o placas.', unidades: true };
    default:
      return { ...base, opcional: true };
  }
}

/** Minúsculas y sin tildes, para buscar "biceps" y encontrar "Bíceps". */
export function norm(t) {
  return String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function escapar(t) {
  return String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---- Cuaderno por ejercicio ---------------------------------------------------

/** "hoy", "ayer", "hace 3 días". */
export function hace(iso, ahora = new Date()) {
  const dias = Math.floor((new Date(ahora.toDateString()) - new Date(new Date(iso).toDateString())) / 86400000);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'ayer';
  return `hace ${dias} días`;
}

export function edad(fechaIso, ahora = new Date()) {
  if (!fechaIso) return null;
  const n = new Date(fechaIso);
  if (Number.isNaN(n.getTime())) return null;
  let e = ahora.getFullYear() - n.getFullYear();
  if (ahora.getMonth() < n.getMonth() || (ahora.getMonth() === n.getMonth() && ahora.getDate() < n.getDate())) e -= 1;
  return e;
}

/**
 * Agrupa las series de un ejercicio por entreno terminado.
 * Devuelve sesiones de la más antigua a la más reciente: { id, inicio, rm, detalle, series }.
 */
export function sesionesDeEjercicio(sets, entrenosPorId) {
  const por = new Map();
  for (const s of sets) {
    const w = entrenosPorId.get(s.workout_id);
    if (!w || !w.fin) continue;
    if (!por.has(w.id)) por.set(w.id, []);
    por.get(w.id).push(s);
  }
  return [...por.entries()]
    .map(([id, lista]) => {
      lista.sort((a, b) => a.num_serie - b.num_serie);
      const detalle = lista.map((s) => (s.peso ? `${fmtNum(s.peso)}${s.unidad === 'placas' ? ' pl' : ''}×${s.reps}` : `${s.reps}`)).join(' · ');
      return { id, inicio: entrenosPorId.get(id).inicio, rm: mejorRM(lista), detalle, series: lista };
    })
    .sort((a, b) => (a.inicio < b.inicio ? -1 : 1));
}

/** Cambio % de la sesión i frente a la anterior (null si es la primera). */
export function cambioSesion(sesiones, i) {
  if (i <= 0) return null;
  return pct(sesiones[i].rm, sesiones[i - 1].rm);
}

/** Aviso si las 3 últimas sesiones están casi iguales (±1 %). */
export function recomendacion(sesiones) {
  if (sesiones.length < 3) return null;
  const rms = sesiones.slice(-3).map((s) => s.rm);
  const max = Math.max(...rms);
  const min = Math.min(...rms);
  if (!max || (max - min) / max > 0.01) return null;
  return 'Llevas 3 sesiones sin cambios. Prueba a subir un poco el peso o una repetición.';
}

const DIAS_RANGO = { semana: 7, mes: 30, '3meses': 90, todo: Infinity };

export function filtrarPorRango(sesiones, rango, ahora = new Date()) {
  const dias = DIAS_RANGO[rango] ?? Infinity;
  if (dias === Infinity) return sesiones;
  const desde = ahora.getTime() - dias * 86400000;
  return sesiones.filter((s) => new Date(s.inicio).getTime() >= desde);
}

/** Puntos [x, y] para dibujar una línea en un SVG de w × h. */
export function puntosGrafica(vals, w = 330, h = 110, pad = 8) {
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const rango = max - min || 1;
  return vals.map((v, i) => [
    vals.length === 1 ? w / 2 : (w * i) / (vals.length - 1),
    h - pad - ((v - min) / rango) * (h - 2 * pad),
  ]);
}

export function fmtFechaLarga(iso) {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

/** Alternativas: primero los de otro equipo (si la máquina está ocupada, son los más útiles). */
export function ordenarAlternativas(lista, actual) {
  return [...lista].sort((a, b) => {
    const pa = a.equipo === actual.equipo ? 1 : 0;
    const pb = b.equipo === actual.equipo ? 1 : 0;
    return pa !== pb ? pa - pb : a.nombre.localeCompare(b.nombre, 'es');
  });
}

// ---- Búsqueda, sugerencias y comparación de periodos ---------------------------------

/** Todas las palabras de la búsqueda deben aparecer (sin tildes ni mayúsculas). */
export function coincide(texto, consulta) {
  const t = norm(texto);
  return norm(consulta).split(/\s+/).filter(Boolean).every((palabra) => t.includes(palabra));
}

/**
 * Sugerencia gratuita de doble progresión a partir de la última vez.
 * Si llegaste a 12 repeticiones con el peso más alto: sube el peso y vuelve a 8.
 * Si no: mismo peso y una repetición más. Es solo una guía.
 */
export function sugerencia(ant, ex) {
  if (!ant || !ant.length || ex.grupo === 'Cardio') return null;
  const pesoMax = Math.max(...ant.map((s) => s.peso || 0));
  const enTope = ant.filter((s) => (s.peso || 0) === pesoMax);
  const repsMin = Math.min(...enTope.map((s) => s.reps));
  const placas = ant[0].unidad === 'placas';
  const unidad = placas ? 'pl' : 'kg';
  const paso = placas ? 1 : ex.equipo === 'Mancuernas' ? 2 : 2.5;
  if (pesoMax === 0) { // peso corporal
    if (repsMin >= 20) return { peso: 0, reps: repsMin, texto: 'Añade un poco de lastre', motivo: 'Ya haces 20 o más repeticiones.' };
    return { peso: 0, reps: repsMin + 1, texto: `${repsMin + 1} repeticiones`, motivo: 'Una repetición más que la última vez.' };
  }
  if (repsMin >= 12) {
    return { peso: pesoMax + paso, reps: 8, texto: `${fmtNum(pesoMax + paso)} ${unidad} × 8`, motivo: 'Llegaste a 12 repeticiones: sube el peso y vuelve a 8.' };
  }
  return { peso: pesoMax, reps: repsMin + 1, texto: `${fmtNum(pesoMax)} ${unidad} × ${repsMin + 1}`, motivo: 'Mismo peso y una repetición más que la última vez.' };
}

export const PERIODOS = [
  ['sem0', 'Esta semana'], ['sem1', 'Semana pasada'], ['sem2', 'Hace 2 semanas'], ['sem3', 'Hace 3 semanas'],
  ['mes0', 'Este mes'], ['mes1', 'Mes pasado'],
];

function lunesDe(fecha) {
  const d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

/** [desde, hasta) de un periodo: semanas de lunes a domingo, o meses naturales. */
export function rangoPeriodo(clave, ahora = new Date()) {
  const n = Number(clave.slice(3));
  if (clave.startsWith('sem')) {
    const desde = lunesDe(ahora);
    desde.setDate(desde.getDate() - 7 * n);
    const hasta = new Date(desde);
    hasta.setDate(hasta.getDate() + 7);
    return [desde, hasta];
  }
  return [new Date(ahora.getFullYear(), ahora.getMonth() - n, 1), new Date(ahora.getFullYear(), ahora.getMonth() - n + 1, 1)];
}

/** Resumen de un periodo: nº de entrenos y, por ejercicio, mejor fuerza estimada, volumen y sesiones. */
export function resumenPeriodo(sets, entrenosPorId, [desde, hasta]) {
  const entrenos = new Set();
  const porEjercicio = new Map();
  for (const s of sets) {
    const w = entrenosPorId.get(s.workout_id);
    if (!w || !w.fin) continue;
    const t = new Date(w.inicio).getTime();
    if (t < desde.getTime() || t >= hasta.getTime()) continue;
    entrenos.add(w.id);
    let r = porEjercicio.get(s.exercise_id);
    if (!r) { r = { rm: 0, volumen: 0, ids: new Set() }; porEjercicio.set(s.exercise_id, r); }
    r.rm = Math.max(r.rm, epley(s.peso, s.reps));
    r.volumen += (s.peso || 0) * s.reps;
    r.ids.add(w.id);
  }
  for (const r of porEjercicio.values()) { r.sesiones = r.ids.size; delete r.ids; }
  return { entrenos: entrenos.size, porEjercicio };
}

/** Compara dos resúmenes. cambioRM y cambioVol son null si falta algún lado. */
export function compararPeriodos(a, b) {
  const ids = new Set([...a.porEjercicio.keys(), ...b.porEjercicio.keys()]);
  const filas = [...ids].map((id) => {
    const x = a.porEjercicio.get(id) || null;
    const y = b.porEjercicio.get(id) || null;
    return { id, a: x, b: y, cambioRM: x && y ? pct(x.rm, y.rm) : null, cambioVol: x && y ? pct(x.volumen, y.volumen) : null };
  });
  const cambios = filas.map((f) => f.cambioRM).filter((c) => c !== null);
  return { filas, mediaRM: cambios.length ? cambios.reduce((t, c) => t + c, 0) / cambios.length : null };
}

/**
 * Tu mejora de los últimos días: media del cambio de fuerza estimada entre la primera y la última
 * sesión de cada ejercicio con al menos 2 sesiones en el periodo. null si no hay datos.
 */
export function mejoraPeriodo(sets, entrenosPorId, dias = 30, ahora = new Date()) {
  const desde = ahora.getTime() - dias * 86400000;
  const porEj = new Map();
  for (const s of sets) {
    const w = entrenosPorId.get(s.workout_id);
    if (!w || !w.fin) continue;
    const t = new Date(w.inicio).getTime();
    if (t < desde) continue;
    if (!porEj.has(s.exercise_id)) porEj.set(s.exercise_id, new Map());
    const sesiones = porEj.get(s.exercise_id);
    const previa = sesiones.get(w.id) || { t, rm: 0 };
    previa.rm = Math.max(previa.rm, epley(s.peso, s.reps));
    sesiones.set(w.id, previa);
  }
  const cambios = [];
  for (const sesiones of porEj.values()) {
    if (sesiones.size < 2) continue;
    const lista = [...sesiones.values()].sort((a, b) => a.t - b.t);
    const c = pct(lista[lista.length - 1].rm, lista[0].rm);
    if (c !== null) cambios.push(c);
  }
  return cambios.length ? cambios.reduce((t, c) => t + c, 0) / cambios.length : null;
}

// ---- Series, estados y gestos (versión 0.4.0) ------------------------------------------

/**
 * Estado de un ejercicio dentro del entreno según sus series guardadas:
 * "falta" (ninguna), "parcial" (algunas) o "hecho" (todas las filas guardadas).
 */
export function estadoEjercicio(hechas, filas) {
  if (!hechas) return 'falta';
  return filas > 0 && hechas >= filas ? 'hecho' : 'parcial';
}

/** Filas que se muestran la primera vez que se abre un ejercicio. */
export function filasPorDefecto(longitudAnterior, maxHecha) {
  return Math.max(3, longitudAnterior, maxHecha);
}

/** Al borrar la fila n: ids de series a borrar y series posteriores que bajan un número. */
export function renumerarTrasBorrar(sets, n) {
  return {
    borrar: sets.filter((s) => s.num_serie === n).map((s) => s.id),
    cambiar: sets.filter((s) => s.num_serie > n).map((s) => ({ id: s.id, num_serie: s.num_serie - 1 })),
  };
}

/** Lo escrito sin guardar ({ n: { peso, reps } }) también se desplaza al borrar la fila n. */
export function desplazarBorrador(borrador, n) {
  const nuevo = {};
  for (const [k, v] of Object.entries(borrador || {})) {
    const i = Number(k);
    if (i < n) nuevo[i] = v;
    else if (i > n) nuevo[i - 1] = v;
  }
  return nuevo;
}

/** true si el entreno lleva más de "horas" horas en marcha (para avisar de que sigue abierto). */
export function esEntrenoLargo(inicioIso, ahora = Date.now(), horas = 3) {
  return ahora - new Date(inicioIso).getTime() >= horas * 3600 * 1000;
}

/**
 * Interpreta un arrastre del dedo: 'izquierda', 'derecha' o null.
 * Tiene que ser sobre todo horizontal y de al menos 70 px; se ignora el borde izquierdo (gesto de atrás del sistema).
 */
export function clasificarGesto(dx, dy, inicioX = 100) {
  if (Math.abs(dx) < 70 || Math.abs(dy) > 60 || Math.abs(dx) < 1.5 * Math.abs(dy)) return null;
  if (dx > 0 && inicioX < 20) return null;
  return dx < 0 ? 'izquierda' : 'derecha';
}
