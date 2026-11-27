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
