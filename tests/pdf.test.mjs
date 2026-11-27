// Prueba del generador de PDF. Ejecutar con:  node tests/pdf.test.mjs [ruta-de-salida.pdf]
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { crearPDF, aLatin1, informeBloques } from '../js/pdf.js';

assert.equal(aLatin1('▲ +5,3 % − 24×10 “hola” ñ á ✓'), '+ +5,3 % - 24x10 "hola" ñ á ?');

const bloques = [{ t: 'Título (con) paréntesis \\ y barra', tam: 20, negrita: true }];
for (let i = 0; i < 120; i++) bloques.push({ t: `Línea ${i}: Press banca con barra ñandú — 60 kg × 8 | 60 kg × 8 | 62,5 kg × 7`, sangria: i % 2 ? 14 : 0 });
const pdf = crearPDF(bloques);
const texto = Buffer.from(pdf).toString('latin1');
assert.ok(texto.startsWith('%PDF-1.4'));
assert.ok(texto.trimEnd().endsWith('%%EOF'));
const paginas = (texto.match(/\/Type \/Page /g) || []).length;
assert.ok(paginas >= 3, `se esperaban varias páginas, hay ${paginas}`);

// Cada entrada de la tabla xref apunta justo al inicio de su objeto
const inicioXref = Number(/startxref\n(\d+)/.exec(texto)[1]);
const filas = texto.slice(inicioXref).split('\n').slice(2).filter((l) => /^\d{10} 00000 n/.test(l));
filas.forEach((f, i) => {
  const pos = Number(f.slice(0, 10));
  assert.ok(texto.slice(pos).startsWith(`${i + 1} 0 obj`), `xref del objeto ${i + 1}`);
});

// Informe completo con datos de ejemplo
const porId = new Map([[1, { nombre: 'Press banca con barra' }], [2, { nombre: 'Curl con barra' }]]);
const entrenos = [
  { id: 1, inicio: '2026-11-20T10:00:00', fin: '2026-11-20T11:00:00', titulo: 'Pecho', sensacion: 4, molestias: 'leves', notas: 'Hombro molesta', nota_proxima: 'Subir a 62,5' },
  { id: 2, inicio: '2026-11-25T10:00:00', fin: '2026-11-25T10:45:00', titulo: null, sensacion: null, molestias: 'ninguna' },
];
const sets = [
  { workout_id: 1, exercise_id: 1, num_serie: 1, peso: 60, reps: 8, unidad: 'kg', id: 1 },
  { workout_id: 1, exercise_id: 1, num_serie: 2, peso: 60, reps: 7, unidad: 'kg', id: 2 },
  { workout_id: 2, exercise_id: 2, num_serie: 1, peso: 30, reps: 10, unidad: 'placas', id: 3 },
];
const medidas = [{ tipo: 'Peso', valor: 72.4, unidad: 'kg', fecha: '2026-11-20T08:00:00' }, { tipo: 'Peso', valor: 71.8, unidad: 'kg', fecha: '2026-11-26T08:00:00' }];
const informe = crearPDF(informeBloques({ perfil: { nacimiento: '2000-05-01', altura: 178, objetivo: 'Ganar músculo' }, medidas, entrenos, sets, porId }));
writeFileSync(process.argv[2] || '/tmp/informe-prueba.pdf', informe);
console.log('PDF correcto:', paginas, 'páginas en la prueba larga;', informe.length, 'bytes en el informe.');
