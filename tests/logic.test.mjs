// Pruebas de las funciones puras. Ejecutar con:  node tests/logic.test.mjs
import assert from 'node:assert/strict';
import { epley, mejorRM, fmtNum, parseNum, mmss, tiempo, fmtFecha, pct, fmtPct, tipoPeso, norm, escapar } from '../js/logic.js';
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
