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
