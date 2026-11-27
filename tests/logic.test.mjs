// Pruebas de las funciones puras. Ejecutar con:  node tests/logic.test.mjs
import assert from 'node:assert/strict';
import {
  epley, mejorRM, fmtNum, parseNum, mmss, tiempo, fmtFecha, pct, fmtPct, tipoPeso, norm, escapar,
  hace, edad, sesionesDeEjercicio, cambioSesion, recomendacion, filtrarPorRango, puntosGrafica, fmtFechaLarga, ordenarAlternativas,
} from '../js/logic.js';
import { EJERCICIOS } from '../js/ejercicios.js';

assert.equal(epley(24, 10), 32);
assert.equal(mejorRM([{ peso: 24, reps: 8 }, { peso: 22, reps: 10 }]), Math.max(24 * (1 + 8 / 30), 22 * (1 + 10 / 30)));
assert.equal(mejorRM([]), 0);
assert.equal(fmtNum(24), '24');
assert.equal(fmtNum(22.5), '22,5');
assert.equal(parseNum('22,5'), 22.5);
assert.equal(parseNum(' 10 '), 10);
assert.equal(parseNum(''), null);
assert.equal(parseNum('abc'), null);
assert.equal(parseNum(null), null);
assert.equal(mmss(75), '01:15');
assert.equal(mmss(-3), '00:00');
assert.equal(tiempo(2105), '35:05');
assert.equal(tiempo(4000), '1:06:40');
const ahora = new Date('2026-11-26T12:00:00');
assert.equal(fmtFecha('2026-11-26T08:00:00', ahora), 'Hoy');
assert.equal(fmtFecha('2026-11-03T08:00:00', ahora), '3 nov');
assert.equal(fmtFecha('2025-12-31T08:00:00', ahora), '31 dic 2025');
assert.equal(pct(33.6, 32).toFixed(1), '5.0');
assert.equal(pct(10, 0), null);
assert.equal(fmtPct(5.34), '+5,3 %');
assert.equal(fmtPct(-1.8), '−1,8 %');
assert.equal(tipoPeso({ equipo: 'Mancuernas', grupo: 'Pecho' }).cabecera, 'Kg c/u');
assert.equal(tipoPeso({ equipo: 'Máquina', grupo: 'Pecho' }).unidades, true);
assert.equal(tipoPeso({ equipo: 'Peso corporal', grupo: 'Pecho' }).opcional, true);
assert.equal(tipoPeso({ equipo: 'Máquina', grupo: 'Cardio' }).reps, 'Min');
assert.equal(norm('Bíceps'), 'biceps');
assert.equal(escapar('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');


// ---- Cuaderno ----
const ref = new Date('2026-11-26T12:00:00');
assert.equal(hace('2026-11-26T08:00:00', ref), 'hoy');
assert.equal(hace('2026-11-25T23:00:00', ref), 'ayer');
assert.equal(hace('2026-11-20T08:00:00', ref), 'hace 6 días');
assert.equal(edad('2000-11-27', ref), 25);
assert.equal(edad('2000-11-26', ref), 26);
assert.equal(edad(null, ref), null);
assert.equal(fmtFechaLarga('2026-03-05T10:00:00'), '05/03/2026');

const entrenos = new Map([
  [1, { id: 1, inicio: '2026-11-01T10:00:00', fin: '2026-11-01T11:00:00' }],
  [2, { id: 2, inicio: '2026-11-08T10:00:00', fin: '2026-11-08T11:00:00' }],
  [3, { id: 3, inicio: '2026-11-15T10:00:00', fin: '2026-11-15T11:00:00' }],
  [4, { id: 4, inicio: '2026-11-22T10:00:00', fin: null }],
]);
const sets = [
  { workout_id: 2, num_serie: 1, peso: 60, reps: 8 }, { workout_id: 1, num_serie: 2, peso: 60, reps: 8 },
  { workout_id: 1, num_serie: 1, peso: 60, reps: 8 }, { workout_id: 3, num_serie: 1, peso: 60, reps: 8 },
  { workout_id: 4, num_serie: 1, peso: 99, reps: 9 },
];
const ses = sesionesDeEjercicio(sets, entrenos);
assert.deepEqual(ses.map((x) => x.id), [1, 2, 3]); // ordenadas y sin el entreno sin terminar
assert.equal(ses[0].detalle, '60×8 · 60×8');
assert.equal(cambioSesion(ses, 0), null);
assert.equal(cambioSesion(ses, 1), 0);
assert.match(recomendacion(ses), /3 sesiones sin cambios/);
assert.equal(recomendacion(ses.slice(0, 2)), null);
const sube = sesionesDeEjercicio([...sets, { workout_id: 3, num_serie: 2, peso: 70, reps: 8 }], entrenos);
assert.equal(recomendacion(sube), null);
assert.equal(filtrarPorRango(ses, 'semana', ref).length, 0);
assert.equal(filtrarPorRango(ses, 'mes', ref).length, 3);
assert.equal(filtrarPorRango(ses, 'todo', ref).length, 3);
const pts = puntosGrafica([10, 20, 15]);
assert.equal(pts.length, 3);
assert.equal(pts[0][0], 0);
assert.equal(pts[2][0], 330);
assert.ok(pts[1][1] < pts[0][1], 'un valor mayor se dibuja más arriba');
assert.deepEqual(puntosGrafica([5]).length, 1);
const act = { nombre: 'Press con mancuernas', equipo: 'Mancuernas' };
const alts = ordenarAlternativas([
  { nombre: 'B', equipo: 'Mancuernas' }, { nombre: 'A', equipo: 'Mancuernas' }, { nombre: 'Z', equipo: 'Máquina' },
], act);
assert.deepEqual(alts.map((x) => x.nombre), ['Z', 'A', 'B']);

// Datos de ejercicios
assert.equal(EJERCICIOS.length, 102);
assert.equal(new Set(EJERCICIOS.map((e) => e[0])).size, 102, 'nombres repetidos');
assert.equal(new Set(EJERCICIOS.map((e) => e[4])).size, 102, 'archivos de imagen repetidos');
for (const e of EJERCICIOS) {
  assert.equal(e.length, 5);
  assert.ok(e.every((x) => typeof x === 'string' && x.length > 0), e[0]);
  assert.match(e[4], /^[a-z0-9-]+$/);
}
console.log('Todas las pruebas pasan.');
