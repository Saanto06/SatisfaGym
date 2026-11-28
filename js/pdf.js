// Generador mínimo de PDF (solo texto, fuente Helvetica). Sin librerías.

const ANCHO = 595;
const ALTO = 842;
const MARGEN = 50;

/** Deja solo caracteres que la fuente estándar del PDF sabe dibujar (Latin-1). */
export function aLatin1(t) {
  return String(t ?? '')
    .replace(/[−–—]/g, '-')
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[×·]/g, (c) => (c === '×' ? 'x' : '-'))
    .replace(/▲/g, '+')
    .replace(/▼/g, '-')
    .replace(/…/g, '...')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E\u00A1-\u00FF]/g, '?');
}

const escapar = (t) => t.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

function envolver(texto, max) {
  const lineas = [];
  let actual = '';
  for (let p of texto.split(' ')) {
    while (p.length > max) {
      if (actual) { lineas.push(actual); actual = ''; }
      lineas.push(p.slice(0, max));
      p = p.slice(max);
    }
    if (!actual) actual = p;
    else if (actual.length + 1 + p.length <= max) actual += ` ${p}`;
    else { lineas.push(actual); actual = p; }
  }
  lineas.push(actual);
  return lineas;
}

/**
 * bloques: [{ t: 'texto', tam: 11, negrita: false, antes: 0, sangria: 0 }]
 * Devuelve un Uint8Array con el PDF.
 */
export function crearPDF(bloques) {
  const paginas = [[]];
  let y = ALTO - MARGEN;
  for (const b of bloques) {
    const tam = b.tam || 11;
    const alto = tam * 1.4;
    const max = Math.max(10, Math.floor((ANCHO - 2 * MARGEN - (b.sangria || 0)) / (tam * (b.negrita ? 0.58 : 0.52))));
    y -= b.antes || 0;
    for (const linea of envolver(aLatin1(b.t), max)) {
      if (y - alto < MARGEN) {
        paginas.push([]);
        y = ALTO - MARGEN;
      }
      y -= alto;
      paginas[paginas.length - 1].push({ x: MARGEN + (b.sangria || 0), y: Math.round((y + tam * 0.3) * 10) / 10, tam, negrita: !!b.negrita, t: linea });
    }
  }

  let salida = '%PDF-1.4\n';
  const posiciones = [];
  const objeto = (n, cuerpo) => {
    posiciones[n] = salida.length;
    salida += `${n} 0 obj\n${cuerpo}\nendobj\n`;
  };

  const ids = paginas.map((_, i) => 5 + 2 * i);
  objeto(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objeto(2, `<< /Type /Pages /Kids [${ids.map((i) => `${i} 0 R`).join(' ')}] /Count ${paginas.length} >>`);
  objeto(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objeto(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  paginas.forEach((lineas, i) => {
    const contenido = lineas
      .map((l) => `BT /${l.negrita ? 'F2' : 'F1'} ${l.tam} Tf 1 0 0 1 ${l.x} ${l.y} Tm (${escapar(l.t)}) Tj ET`)
      .join('\n');
    objeto(5 + 2 * i, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + 2 * i} 0 R >>`);
    objeto(6 + 2 * i, `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`);
  });

  const total = 5 + 2 * paginas.length;
  const inicioXref = salida.length;
  salida += `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let n = 1; n < total; n++) salida += `${String(posiciones[n]).padStart(10, '0')} 00000 n \n`;
  salida += `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;

  const bytes = new Uint8Array(salida.length);
  for (let i = 0; i < salida.length; i++) bytes[i] = salida.charCodeAt(i) & 255;
  return bytes;
}

// ---- Contenido del informe -------------------------------------------------------
import { SENSACIONES, fmtNum, fmtFechaLarga, edad } from './logic.js';

/** Construye los bloques de texto del PDF "Mis datos de entrenamiento" (sin fotos). */
export function informeBloques({ perfil, medidas, entrenos, sets, porId }) {
  const b = [];
  b.push({ t: 'SatisfaGym - Mis datos de entrenamiento', tam: 20, negrita: true });
  b.push({ t: `Generado el ${fmtFechaLarga(new Date().toISOString())}`, tam: 10 });

  b.push({ t: 'Datos generales', tam: 14, negrita: true, antes: 16 });
  const anos = edad(perfil && perfil.nacimiento);
  b.push({ t: `Nombre: ${(perfil && perfil.nombre) || '-'}` });
  b.push({ t: `Fecha de nacimiento: ${perfil && perfil.nacimiento ? fmtFechaLarga(perfil.nacimiento) : '-'}${anos != null ? ` (${anos} años)` : ''}` });
  b.push({ t: `Altura: ${perfil && perfil.altura ? `${fmtNum(perfil.altura)} cm` : '-'}` });
  b.push({ t: `Objetivo: ${(perfil && perfil.objetivo) || '-'}` });

  b.push({ t: 'Medidas', tam: 14, negrita: true, antes: 16 });
  if (!medidas.length) b.push({ t: 'Sin medidas guardadas.' });
  const porTipo = new Map();
  for (const m of [...medidas].sort((x, y) => (x.fecha < y.fecha ? -1 : 1))) {
    if (!porTipo.has(m.tipo)) porTipo.set(m.tipo, []);
    porTipo.get(m.tipo).push(m);
  }
  for (const [tipo, lista] of porTipo) {
    b.push({ t: tipo, negrita: true, antes: 6 });
    for (const m of lista) b.push({ t: `${fmtFechaLarga(m.fecha)}: ${fmtNum(m.valor)} ${m.unidad}`, sangria: 14 });
  }

  b.push({ t: 'Entrenos', tam: 14, negrita: true, antes: 16 });
  const hechos = entrenos.filter((w) => w.fin).sort((x, y) => (x.inicio < y.inicio ? 1 : -1));
  if (!hechos.length) b.push({ t: 'Sin entrenos guardados.' });
  const setsPor = new Map();
  for (const s of sets) {
    if (!setsPor.has(s.workout_id)) setsPor.set(s.workout_id, []);
    setsPor.get(s.workout_id).push(s);
  }
  for (const w of hechos) {
    b.push({ t: `${fmtFechaLarga(w.inicio)} - ${w.titulo || 'Entreno'}`, negrita: true, antes: 8 });
    const mins = Math.max(1, Math.round((new Date(w.fin) - new Date(w.inicio)) / 60000));
    const partes = [`Duracion: ${mins} min`];
    if (w.sensacion) partes.push(`Sensaciones: ${SENSACIONES[w.sensacion - 1]}`);
    if (w.molestias && w.molestias !== 'ninguna') partes.push(`Molestias: ${w.molestias}`);
    b.push({ t: partes.join(' | '), tam: 10, sangria: 14 });
    if (w.notas) b.push({ t: `Notas: ${w.notas}`, tam: 10, sangria: 14 });
    if (w.nota_proxima) b.push({ t: `Para la proxima vez: ${w.nota_proxima}`, tam: 10, sangria: 14 });
    const porEj = new Map();
    for (const s of (setsPor.get(w.id) || []).sort((x, y) => x.id - y.id)) {
      if (!porEj.has(s.exercise_id)) porEj.set(s.exercise_id, []);
      porEj.get(s.exercise_id).push(s);
    }
    for (const [exId, lista] of porEj) {
      const e = porId.get(exId);
      lista.sort((x, y) => x.num_serie - y.num_serie);
      const series = lista.map((s) => (s.peso ? `${fmtNum(s.peso)}${s.unidad === 'placas' ? ' pl' : ' kg'} x ${s.reps}` : `${s.reps}`)).join(' | ');
      b.push({ t: `${e ? e.nombre : 'Ejercicio'}: ${series}`, tam: 10, sangria: 14 });
    }
  }
  return b;
}
