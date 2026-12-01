// Pruebas de las funciones puras. Ejecutar con:  node tests/logic.test.mjs
import assert from 'node:assert/strict';
import {
  epley, mejorRM, fmtNum, parseNum, mmss, tiempo, fmtFecha, pct, fmtPct, tipoPeso, norm, escapar,
  hace, edad, sesionesDeEjercicio, cambioSesion, recomendacion, filtrarPorRango, puntosGrafica, fmtFechaLarga, ordenarAlternativas,
  coincide, sugerencia, rangoPeriodo, resumenPeriodo, compararPeriodos, mejoraPeriodo,
  estadoEjercicio, filasPorDefecto, renumerarTrasBorrar, desplazarBorrador, esEntrenoLargo, clasificarGesto,
} from '../js/logic.js';
import { EJERCICIOS, RENOMBRES } from '../js/ejercicios.js';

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

// ---- Búsqueda, sugerencias y periodos ----
assert.equal(coincide('Press inclinado en máquina', 'press inclinado maquina'), true);
assert.equal(coincide('Press inclinado en máquina', 'declinado'), false);
assert.equal(coincide('Curl con barra Bíceps Barra', 'biceps'), true);
assert.equal(coincide('x', ''), true);
assert.equal(tipoPeso({ equipo: 'Smith', grupo: 'Pecho' }).cabecera, 'Kg discos');

const press = { equipo: 'Barra', grupo: 'Pecho' };
assert.deepEqual(sugerencia([{ peso: 60, reps: 8 }, { peso: 60, reps: 9 }], press), { peso: 60, reps: 9, texto: '60 kg × 9', motivo: 'Mismo peso y una repetición más que la última vez.' });
assert.equal(sugerencia([{ peso: 60, reps: 12 }, { peso: 60, reps: 12 }], press).texto, '62,5 kg × 8');
assert.equal(sugerencia([{ peso: 24, reps: 12 }], { equipo: 'Mancuernas', grupo: 'Pecho' }).texto, '26 kg × 8');
assert.equal(sugerencia([{ peso: 40, reps: 12, unidad: 'placas' }], { equipo: 'Máquina', grupo: 'Pecho' }).texto, '41 pl × 8');
assert.equal(sugerencia([{ peso: 0, reps: 10 }], { equipo: 'Peso corporal', grupo: 'Pecho' }).texto, '11 repeticiones');
assert.equal(sugerencia([], press), null);
assert.equal(sugerencia([{ peso: 0, reps: 20 }], { equipo: 'Máquina', grupo: 'Cardio' }), null);

const hoyRef = new Date('2026-11-26T12:00:00'); // jueves
const [s0d, s0h] = rangoPeriodo('sem0', hoyRef);
assert.equal(s0d.getDay(), 1); // lunes
assert.equal(s0d.getDate(), 23);
assert.equal(s0h.getDate(), 30);
assert.equal(rangoPeriodo('sem1', hoyRef)[0].getDate(), 16);
assert.equal(rangoPeriodo('mes0', hoyRef)[0].getMonth(), 10);
assert.equal(rangoPeriodo('mes1', hoyRef)[0].getMonth(), 9);

const ents = new Map([
  [1, { id: 1, inicio: '2026-11-17T10:00:00', fin: 'x' }], // semana pasada
  [2, { id: 2, inicio: '2026-11-24T10:00:00', fin: 'x' }], // esta semana
  [3, { id: 3, inicio: '2026-11-25T10:00:00', fin: 'x' }], // esta semana
]);
const setsC = [
  { workout_id: 1, exercise_id: 7, peso: 60, reps: 8 }, { workout_id: 2, exercise_id: 7, peso: 62.5, reps: 8 },
  { workout_id: 3, exercise_id: 7, peso: 60, reps: 8 }, { workout_id: 2, exercise_id: 9, peso: 20, reps: 10 },
];
const A = resumenPeriodo(setsC, ents, rangoPeriodo('sem0', hoyRef));
const B = resumenPeriodo(setsC, ents, rangoPeriodo('sem1', hoyRef));
assert.equal(A.entrenos, 2);
assert.equal(B.entrenos, 1);
assert.equal(A.porEjercicio.get(7).sesiones, 2);
assert.equal(A.porEjercicio.get(7).volumen, 62.5 * 8 + 60 * 8);
const cmp = compararPeriodos(A, B);
assert.equal(cmp.filas.length, 2);
assert.equal(cmp.filas.find((f) => f.id === 9).cambioRM, null); // solo está en un periodo
assert.equal(cmp.filas.find((f) => f.id === 7).cambioRM.toFixed(1), '4.2');
assert.equal(cmp.mediaRM.toFixed(1), '4.2');
const hoyMej = new Date('2026-11-26T12:00:00');
assert.equal(mejoraPeriodo(setsC, ents, 30, hoyMej).toFixed(1), '0.0'); // 60x8 -> 60x8 (primera y última sesión)
assert.equal(mejoraPeriodo([setsC[0]], ents, 30, hoyMej), null);

// ---- Series, estados y gestos ----
assert.equal(estadoEjercicio(0, 3), 'falta');
assert.equal(estadoEjercicio(1, 3), 'parcial');
assert.equal(estadoEjercicio(2, 3), 'parcial');
assert.equal(estadoEjercicio(3, 3), 'hecho');
assert.equal(estadoEjercicio(4, 3), 'hecho');
assert.equal(filasPorDefecto(0, 0), 3);
assert.equal(filasPorDefecto(5, 2), 5);
assert.equal(filasPorDefecto(2, 6), 6);
const seriesDe = [{ id: 10, num_serie: 1 }, { id: 11, num_serie: 2 }, { id: 12, num_serie: 3 }];
assert.deepEqual(renumerarTrasBorrar(seriesDe, 2), { borrar: [11], cambiar: [{ id: 12, num_serie: 2 }] });
assert.deepEqual(renumerarTrasBorrar(seriesDe, 3), { borrar: [12], cambiar: [] });
assert.deepEqual(renumerarTrasBorrar(seriesDe, 5), { borrar: [], cambiar: [] });
assert.deepEqual(desplazarBorrador({ 1: { peso: '60' }, 2: { peso: '55' }, 3: { peso: '50' } }, 2), { 1: { peso: '60' }, 2: { peso: '50' } });
assert.deepEqual(desplazarBorrador(undefined, 1), {});
const ahoraMs = new Date('2026-11-26T20:00:00').getTime();
assert.equal(esEntrenoLargo('2026-11-26T19:00:00', ahoraMs), false);
assert.equal(esEntrenoLargo('2026-11-26T16:59:00', ahoraMs), true);
assert.equal(esEntrenoLargo('2026-11-26T15:00:00', ahoraMs), true); // llevas 5 horas
assert.equal(clasificarGesto(-120, 10, 300), 'izquierda');
assert.equal(clasificarGesto(120, -10, 100), 'derecha');
assert.equal(clasificarGesto(-40, 0, 300), null); // demasiado corto
assert.equal(clasificarGesto(-120, 90, 300), null); // casi vertical
assert.equal(clasificarGesto(-100, 70, 300), null);
assert.equal(clasificarGesto(120, 0, 5), null); // borde izquierdo: gesto de atrás del sistema
assert.equal(clasificarGesto(-120, 0, 5), 'izquierda');

// Datos de ejercicios
const nombres = new Set(EJERCICIOS.map((e) => e[0]));
assert.ok(EJERCICIOS.length >= 250, `solo hay ${EJERCICIOS.length} ejercicios`);
assert.equal(nombres.size, EJERCICIOS.length, 'nombres repetidos');
assert.equal(new Set(EJERCICIOS.map((e) => e[4])).size, EJERCICIOS.length, 'archivos de imagen repetidos');
for (const e of EJERCICIOS) {
  assert.equal(e.length, 5);
  assert.ok(e.every((x) => typeof x === 'string' && x.length > 0), e[0]);
  assert.match(e[4], /^[a-z0-9-]+$/);
}
for (const [viejo, nuevo] of RENOMBRES) {
  assert.ok(nombres.has(nuevo), `falta el nombre nuevo ${nuevo}`);
  assert.ok(!nombres.has(viejo), `el nombre viejo ${viejo} sigue en la lista`);
}
// Variantes que pidió el usuario
for (const n of [
  'Press de pecho en máquina (horizontal)', 'Press inclinado en máquina', 'Press declinado en máquina',
  'Press militar de pie con barra', 'Press militar sentado con barra', 'Press militar con mancuernas de pie', 'Press de hombros con mancuernas (sentado)',
  'Curl predicador con barra', 'Curl predicador con barra Z', 'Curl predicador con mancuerna', 'Curl predicador en máquina', 'Curl predicador en polea',
]) assert.ok(nombres.has(n), `falta ${n}`);
console.log('Todas las pruebas pasan.');
