// Prueba de humo: ejecuta la app entera con un navegador y una IndexedDB simulados.
// Ejecutar con:  node tests/smoke.test.mjs   (necesita Node 20 o superior)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { EJERCICIOS } from '../js/ejercicios.js';

// ---- IndexedDB simulada (en memoria, con versiones) ----
const bases = new Map();
class Req { constructor() { this.onsuccess = null; this.onerror = null; this.result = undefined; } }
class Almacen {
  constructor(n, o) { this.n = n; this.kp = o.keyPath; this.auto = !!o.autoIncrement; this.filas = new Map(); this.sig = 1; this.idx = {}; }
  createIndex(n, kp) { this.idx[n] = kp; }
}
class Tx {
  constructor(db) { this.db = db; this.pend = 0; this.oncomplete = null; this.onerror = null; this.onabort = null; }
  objectStore(n) { if (!this.db.stores[n]) throw new Error(`No existe la tabla ${n}`); return new Api(this, this.db.stores[n]); }
  fin() { if (this.pend === 0) setTimeout(() => { if (this.pend === 0 && this.oncomplete) this.oncomplete(); }, 0); }
}
function pedir(tx, fn) {
  const r = new Req(); tx.pend++;
  setTimeout(() => {
    try { r.result = fn(); } catch (e) { r.error = e; tx.pend--; if (r.onerror) r.onerror(); return; }
    tx.pend--; if (r.onsuccess) r.onsuccess(); tx.fin();
  }, 0);
  return r;
}
const clon = (v) => { if (v === undefined) return v; try { return structuredClone(v); } catch (e) { return v; } };
const orden = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
class Api {
  constructor(tx, st) { this.tx = tx; this.st = st; }
  get(k) { return pedir(this.tx, () => clon(this.st.filas.get(k))); }
  getAll() { return pedir(this.tx, () => [...this.st.filas.entries()].sort(orden).map((e) => clon(e[1]))); }
  _guardar(obj, soloNuevo) {
    const o = clon(obj); let k = o[this.st.kp];
    if (k === undefined) { if (!this.st.auto) throw new Error('sin clave'); k = this.st.sig++; o[this.st.kp] = k; }
    else if (typeof k === 'number' && k >= this.st.sig) this.st.sig = k + 1;
    if (soloNuevo && this.st.filas.has(k)) throw new Error('clave repetida');
    this.st.filas.set(k, o); return k;
  }
  put(o) { return pedir(this.tx, () => this._guardar(o, false)); }
  add(o) { return pedir(this.tx, () => this._guardar(o, true)); }
  delete(k) { return pedir(this.tx, () => { this.st.filas.delete(k); }); }
  clear() { return pedir(this.tx, () => { this.st.filas.clear(); }); }
  index(nombre) {
    const kp = this.st.idx[nombre]; const st = this.st; const tx = this.tx;
    if (!kp) throw new Error(`No existe el índice ${nombre}`);
    return {
      getAll: (v) => pedir(tx, () => [...st.filas.values()].filter((f) => f[kp] === v).map(clon)),
      openKeyCursor: (rango) => {
        const r = new Req(); tx.pend++;
        const claves = [...st.filas.entries()].filter(([, f]) => f[kp] === rango.only).map(([k]) => k);
        let i = 0;
        const paso = () => setTimeout(() => {
          r.result = i < claves.length ? { primaryKey: claves[i++], continue: () => { tx.pend++; paso(); } } : null;
          tx.pend--; if (r.onsuccess) r.onsuccess(); tx.fin();
        }, 0);
        paso(); return r;
      },
    };
  }
}
function crearBase(version = 0) {
  const db = { version, stores: {}, createObjectStore(n, o) { return (db.stores[n] = new Almacen(n, o)); },
    transaction(ns) { return new Tx(db, Array.isArray(ns) ? ns : [ns]); } };
  return db;
}
globalThis.IDBKeyRange = { only: (v) => ({ only: v }) };
globalThis.indexedDB = {
  open(nombre, version) {
    const r = new Req();
    setTimeout(() => {
      let db = bases.get(nombre);
      const antes = db ? db.version : 0;
      if (!db) { db = crearBase(); bases.set(nombre, db); }
      r.result = db;
      if (antes < version) { db.version = version; if (r.onupgradeneeded) r.onupgradeneeded({ oldVersion: antes }); }
      if (r.onsuccess) r.onsuccess();
    }, 0);
    return r;
  },
};

// Una base de la versión 1 con un entreno antiguo, para probar la migración a la versión 2.
{
  const v1 = crearBase(1); bases.set('gym', v1);
  for (const [n, kp, auto] of [['exercises', 'id', true], ['workouts', 'id', true], ['sets', 'id', true], ['meta', 'k', false]]) v1.createObjectStore(n, { keyPath: kp, autoIncrement: auto });
  v1.stores.sets.createIndex('workout', 'workout_id'); v1.stores.sets.createIndex('exercise', 'exercise_id');
  v1.stores.workouts.filas.set(1, { id: 1, inicio: '2026-10-01T10:00:00.000Z', fin: '2026-10-01T11:00:00.000Z', ejercicios: [], idx: 0, titulo: 'Entreno antiguo', sensacion: 3, molestias: 'ninguna', notas: null, nota_proxima: null });
  v1.stores.exercises.filas.set(999, { id: 999, nombre: 'Press en máquina', grupo: 'Pecho', equipo: 'Máquina', consejo: 'x', imagen: null, personalizado: false });
  v1.stores.exercises.sig = 1000;
  v1.stores.workouts.sig = 2;
  v1.stores.sets.filas.set(1, { id: 1, workout_id: 1, exercise_id: 999, num_serie: 1, peso: 50, reps: 10, unidad: 'kg', fecha: '2026-10-01T10:10:00.000Z' });
  v1.stores.sets.sig = 2;
}

// ---- Navegador simulado ----
const els = {}; const oyentes = {}; const oyentesVentana = {};
const stub = (id) => (els[id] ??= { id, innerHTML: '', textContent: '', hidden: false, value: '', checked: false, scrollLeft: 0, clientWidth: 300,
  classList: { add() {}, remove() {}, toggle() {} }, querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, click() {}, onclick: null });
globalThis.document = { getElementById: stub, addEventListener: (t, f) => (oyentes[t] ||= []).push(f), querySelectorAll: () => [], querySelector: () => null,
  createElement: () => ({ click() {}, remove() {}, setAttribute() {} }), body: { appendChild() {}, classList: { add() {}, remove() {}, toggle() {} } } };
const audio = { contextos: 0, tonos: 0 };
class AudioFalso {
  constructor() { audio.contextos += 1; this.state = 'running'; this.destination = {}; this.currentTime = 0; }
  resume() {}
  createOscillator() { audio.tonos += 1; return { frequency: {}, connect() {}, start() {}, stop() {} }; }
  createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
}
globalThis.window = { AudioContext: AudioFalso, scrollTo() {}, indexedDB: globalThis.indexedDB, addEventListener: (t, f) => (oyentesVentana[t] = f), matchMedia: () => ({ matches: false }) };
let hash = '';
globalThis.location = { get hash() { return hash; }, set hash(v) { hash = v; setTimeout(() => oyentesVentana.hashchange && oyentesVentana.hashchange(), 0); } };
let compartido = null;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {
  storage: { persisted: async () => false, persist: async () => true }, vibrate: () => true,
  canShare: () => true, share: async ({ files }) => { compartido = files[0]; },
} });
globalThis.confirm = () => true;

const esperar = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const html = () => els.app.innerHTML;
const ir = async (h) => { location.hash = h; await esperar(100); };
const crearEl = (act, datos, filas) => ({ dataset: { act, ...datos }, disabled: false, closest: () => ({ querySelectorAll: () => filas }) });
async function clic(act, datos = {}, filas = null) {
  const el = crearEl(act, datos, filas);
  for (const f of oyentes.click) await f({ target: { closest: () => el } });
  await esperar(100);
}
function lanzar(act, datos = {}) { // para acciones que abren una ventana y esperan
  const el = crearEl(act, datos, null);
  for (const f of oyentes.click) f({ target: { closest: () => el } });
}
const pulsarModal = async (i) => { await els.modal.onclick({ target: { closest: (s) => (s === '[data-modal]' ? { dataset: { modal: String(i) } } : null) } }); await esperar(120); };
const cerrarFuera = async () => { await els.modal.onclick({ target: { closest: (s) => (s === '[data-modal-cerrar]' ? {} : null) } }); await esperar(120); };
const campos = (lista) => { els.modal.querySelectorAll = () => lista; };
const cambio = async (id, files) => { for (const f of oyentes.change) f({ target: { id, files, value: 'x' } }); await esperar(250); };
const idsDe = (patron) => [...html().matchAll(patron)].map((m) => m[1]);

await import('../js/app.js');
await esperar(250);
const DB = await import('../js/db.js');
const idsPorNombre = async () => Object.fromEntries((await DB.getAll('exercises')).map((e) => [e.nombre, e.id]));
let ids = await idsPorNombre();
const idPress = ids['Press banca con barra'];
const idMaq = ids['Press inclinado con barra'];

// 1. La migración 1 -> 2 conserva los datos; los ejercicios renombrados conservan su id e historial
assert.equal(bases.get('gym').version, 2);
for (const t of ['routines', 'measures', 'photos', 'media', 'keys']) assert.ok(bases.get('gym').stores[t], `falta ${t}`);
assert.equal((await DB.getAll('workouts')).length, 1);
assert.equal((await DB.getAll('exercises')).length, EJERCICIOS.length, 'hay ejercicios duplicados tras renombrar');
assert.equal((await DB.get('exercises', 999)).nombre, 'Press de pecho en máquina (horizontal)');
assert.equal((await DB.porIndice('sets', 'exercise', 999)).length, 1); // el historial sigue ahí
assert.match(html(), /NotesGym/);
assert.match(html(), /Compárate contigo mismo/);
assert.match(html(), /Rutina rápida/);
assert.match(html(), /Aún no tienes rutinas/);
await ir('#/cuaderno');
assert.match(html(), /Entreno antiguo/);
assert.match(html(), /Cada día que entrenaste/); // texto de ayuda de la pestaña
await ir('#/cuaderno/ejercicios');
assert.match(html(), /Cómo evoluciona cada ejercicio/);

// 2. Crear una rutina
await ir('#/rutina/nueva');
assert.match(html(), /Nueva rutina/);
stub('r-nombre').value = 'Pecho y tríceps';
await clic('rutinaAnadir');
assert.match(html(), /Añadir a la rutina/);
await clic('elegir', { id: String(idPress) });
assert.match(html(), /Press banca con barra/);
assert.match(html(), /Pecho y tríceps/); // el nombre no se pierde al ir a la biblioteca
await clic('rutinaAnadir');
await clic('elegir', { id: String(idMaq) });
await clic('rutinaBajar', { i: '0' }); // el segundo pasa a ser el primero
assert.ok(html().indexOf('Press inclinado con barra') < html().indexOf('Press banca con barra'));
await clic('rutinaGuardar');
assert.match(html(), /Pecho y tríceps/);
assert.match(html(), /2 ejercicios · sin hacer/);
const idRutina = Number(/data-act="empezarRutina" data-id="(\d+)"/.exec(html())[1]);

// 3. Empezar la rutina y registrar series (con ping)
await clic('empezarRutina', { id: String(idRutina) });
assert.match(html(), /Ejercicio 1 de 2/);
let tonos = audio.tonos;
await clic('serie', { n: '1' }, [{ value: '60' }, { value: '8' }]);
assert.match(html(), /class="fila hecha nueva" data-n="1"/); // destello de la serie recién guardada
assert.equal(audio.tonos, tonos + 2, 'tenía que sonar el ping');
assert.match(els.toast.textContent, /Serie 1 guardada/);
tonos = audio.tonos;
await clic('serie', { n: '2' }, [{ value: '60' }, { value: '' }]);
assert.match(els.toast.textContent, /repeticiones/);
assert.equal(audio.tonos, tonos, 'no debe sonar si la serie no es válida');

// 3b. Aviso del entreno en curso en el resto de pantallas
assert.equal(els['banner-entreno'].hidden, true); // dentro del entreno no se muestra
await ir('#/');
assert.equal(els['banner-entreno'].hidden, false);
assert.match(els['banner-entreno'].innerHTML, /Entreno en curso/);
assert.match(els['banner-entreno'].innerHTML, /Pecho y tríceps/);
assert.match(els['banner-entreno'].innerHTML, /\d\d:\d\d/);
assert.doesNotMatch(els['banner-entreno'].innerHTML, /¿Sigue en marcha\?/);
await ir('#/cuaderno');
assert.equal(els['banner-entreno'].hidden, false);
await ir('#/datos');
assert.equal(els['banner-entreno'].hidden, false);
{
  const w = (await DB.getAll('workouts')).find((x) => !x.fin);
  const original = w.inicio;
  w.inicio = new Date(Date.now() - 4 * 3600 * 1000).toISOString(); // lleva 4 horas abierto
  await DB.put('workouts', w);
  await ir('#/');
  assert.match(els['banner-entreno'].innerHTML, /¿Sigue en marcha\?/);
  assert.match(els['banner-entreno'].innerHTML, /banner-terminar/);
  assert.match(els['banner-entreno'].innerHTML, /[34]:\d\d:\d\d/);
  w.inicio = original;
  await DB.put('workouts', w);
  await ir('#/entreno');
  assert.equal(els['banner-entreno'].hidden, true);
}

// 4. Cambiar un ejercicio de la rutina: se pregunta dónde guardarlo
await clic('ir', { i: '1' });
await ir('#/biblioteca/cambiar');
assert.match(html(), /Mismo músculo que/);
const alternativas = idsDe(/data-id="(\d+)"/g).map(Number);
const idNuevo = alternativas.find((i) => i !== idPress && i !== idMaq);
lanzar('elegir', { id: String(idNuevo) });
await esperar(150);
assert.equal(els.modal.hidden, false);
assert.match(els.modal.innerHTML, /¿Dónde quieres guardar este cambio\?/);
await cerrarFuera(); // cerrar tocando fuera cancela
assert.deepEqual((await DB.get('routines', idRutina)).ejercicios, [idMaq, idPress]);
await ir('#/entreno');
assert.equal((await DB.getAll('workouts')).find((w) => !w.fin).ejercicios.includes(idNuevo), false);
await ir('#/biblioteca/cambiar');
lanzar('elegir', { id: String(idNuevo) });
await esperar(150);
await pulsarModal(0); // solo para hoy
assert.deepEqual((await DB.get('routines', idRutina)).ejercicios, [idMaq, idPress]);
let enCurso = (await DB.getAll('workouts')).find((w) => !w.fin);
assert.equal(enCurso.sustituciones[idNuevo], idPress);
await ir('#/biblioteca/cambiar');
const otro = idsDe(/data-id="(\d+)"/g).map(Number).find((i) => ![idPress, idMaq, idNuevo].includes(i));
lanzar('elegir', { id: String(otro) });
await esperar(150);
await pulsarModal(1); // guardar en mi rutina
assert.ok((await DB.get('routines', idRutina)).ejercicios.includes(otro));

// 5. Terminar con fotos, vídeos y notas
await clic('serie', { n: '1' }, [{ value: '30' }, { value: '10' }]);
await ir('#/terminar');
assert.match(html(), /Entreno terminado/);
assert.doesNotMatch(html(), /Guardar estos ejercicios como rutina nueva/); // ya viene de una rutina
stub('f-titulo').value = 'Pecho'; stub('f-notas').value = 'Hombro molesta <b>'; stub('f-proxima').value = 'Subir a 62,5';
await cambio('media-in', [new File(['abc'], 'foto.png', { type: 'image/png' }), new File(['video'], 'v.mp4', { type: 'video/mp4' })]);
assert.equal((await DB.getAll('media')).length, 2);
assert.match(html(), /Quitar foto/);
assert.match(html(), /value="Pecho"/); // lo escrito no se pierde al añadir archivos
await clic('sens', { v: '4' });
await clic('guardarEntreno');
assert.match(html(), /Entrenos/);
assert.match(html(), /2 foto\/vídeo/);
const entradas = idsDe(/#\/entrada\/(\d+)/g);
await ir(`#/entrada/${entradas[0]}`);
assert.match(html(), /Hombro molesta &lt;b&gt;/);
assert.match(html(), /Fotos y vídeos/);
assert.match(html(), /Para la próxima vez:<\/b> Subir a 62,5/);

// 6. Repetir la rutina: nota de la vez anterior y sugerencia gratuita
await ir('#/');
await clic('empezarRutina', { id: String(idRutina) });
assert.match(html(), /Para la próxima vez:<\/b> Subir a 62,5/);
assert.match(html(), /Sugerencia de hoy: 60 kg × 9/);
assert.match(html(), /60 × 8/); // columna Anterior
const campoEl = (n, campo, value) => ({ value, dataset: { campo }, closest: (sel) => (sel === '.fila' ? { dataset: { n: String(n) } } : null) });
for (const f of oyentes.input) { f({ target: campoEl(2, 'peso', '55') }); f({ target: campoEl(2, 'reps', '9') }); f({ target: campoEl(3, 'peso', '50') }); }
for (const f of oyentes.change) f({ target: campoEl(3, 'peso', '50') }); // al salir del campo se guarda en la base de datos
await esperar(100);
assert.equal((await DB.getAll('workouts')).find((w) => !w.fin).borr[idMaq][2].peso, '55');
await clic('serie', { n: '1' }, [{ value: '62,5' }, { value: '8' }]);
assert.match(html(), /data-n="2"[\s\S]*?value="55"/); // lo que escribiste se queda
assert.match(html(), /data-n="3"[\s\S]*?value="50"/);
assert.doesNotMatch(html(), /data-n="3"[\s\S]{0,400}value="62,5"/); // no se pisa con el peso de la serie guardada

// Un ejercicio con series a medias no se marca como hecho
await clic('ir', { i: '1' });
assert.match(html(), /class="tile parcial"/);
assert.match(html(), />1\/3<\/span>/);
assert.match(html(), /0 hechos/);
await clic('ir', { i: '0' });
await clic('serie', { n: '2' }, [{ value: '55' }, { value: '9' }]);
await clic('serie', { n: '3' }, [{ value: '50' }, { value: '10' }]);
await clic('ir', { i: '1' });
assert.match(html(), /class="tile hecho"/);
assert.match(html(), /1 hecho/);

// Borrar una serie: las siguientes se renumeran
await clic('ir', { i: '0' });
await clic('borrarSerie', { n: '2' });
assert.doesNotMatch(html(), /data-n="3"/);
assert.match(els.toast.textContent, /Serie 2 borrada/);
{
  const actual = (await DB.getAll('workouts')).find((w) => !w.fin);
  const delEj = (await DB.porIndice('sets', 'workout', actual.id)).filter((x) => x.exercise_id === idMaq).sort((a, b) => a.num_serie - b.num_serie);
  assert.deepEqual(delEj.map((x) => x.num_serie), [1, 2]);
  assert.equal(delEj[1].peso, 50); // la antigua serie 3 es ahora la 2
}
await clic('masSerie');
assert.match(html(), /data-n="3"/);

// Gestos: arrastrar para cambiar de ejercicio y enseñar "borrar"
const entrenoMod = await import('../js/entreno.js');
const idxActual = async () => (await DB.getAll('workouts')).find((w) => !w.fin).idx;
const fila = { classList: { puestas: [], add(c) { this.puestas.push(c); }, remove() {} } };
const sobreFila = { closest: (sel) => (sel === '.fila-wrap' ? fila : null) };
const nada = { closest: () => null };
assert.equal(await entrenoMod.procesarGesto({ x0: 300, y0: 400, x1: 150, y1: 410, objetivo: sobreFila }), true);
assert.deepEqual(fila.classList.puestas, ['abierta']);
assert.equal(await idxActual(), 0); // arrastrar sobre una serie no cambia de ejercicio
{ // empezando sobre un cuadro de peso o repeticiones de la serie, también enseña "borrar"
  const f2 = { classList: { puestas: [], add(c) { this.puestas.push(c); }, remove() {} } };
  const sobreInputDeFila = { closest: (sel) => (sel === 'input' ? {} : sel === '.fila-wrap' ? f2 : null) };
  assert.equal(await entrenoMod.procesarGesto({ x0: 300, y0: 400, x1: 150, y1: 405, objetivo: sobreInputDeFila }), true);
  assert.deepEqual(f2.classList.puestas, ['abierta']);
  assert.equal(await idxActual(), 0);
  // un cuadro de texto suelto (fuera de las series) no cuenta como gesto
  assert.equal(await entrenoMod.procesarGesto({ x0: 300, y0: 400, x1: 150, y1: 405, objetivo: { closest: (sel) => (sel === 'input' ? {} : null) } }), false);
}
assert.equal(await entrenoMod.procesarGesto({ x0: 300, y0: 100, x1: 150, y1: 105, objetivo: nada }), true);
assert.equal(await idxActual(), 1);
assert.equal(await entrenoMod.procesarGesto({ x0: 300, y0: 100, x1: 150, y1: 105, objetivo: nada }), false); // no hay más ejercicios
assert.equal(await entrenoMod.procesarGesto({ x0: 100, y0: 100, x1: 250, y1: 105, objetivo: nada }), true);
assert.equal(await idxActual(), 0);
assert.equal(await entrenoMod.procesarGesto({ x0: 300, y0: 100, x1: 150, y1: 105, objetivo: { closest: (sel) => (sel.includes('.tiles') ? {} : null) } }), false);
assert.equal(await entrenoMod.procesarGesto({ x0: 300, y0: 100, x1: 290, y1: 105, objetivo: nada }), false); // muy corto
assert.equal(await entrenoMod.procesarGesto({ x0: 300, y0: 100, x1: 150, y1: 300, objetivo: nada }), false); // vertical
{
  const cerradas = [];
  const abierta = { classList: { remove: (c) => cerradas.push(c), add() {} } };
  const original = document.querySelectorAll;
  document.querySelectorAll = () => [abierta];
  assert.equal(await entrenoMod.procesarGesto({ x0: 100, y0: 100, x1: 250, y1: 100, objetivo: nada }), true);
  document.querySelectorAll = original;
  assert.deepEqual(cerradas, ['abierta']); // a la derecha con una serie abierta: la cierra
  assert.equal(await idxActual(), 0);
}
oyentes.touchstart[0]({ changedTouches: [{ clientX: 300, clientY: 100 }], target: nada }); // los eventos táctiles llegan hasta ahí
oyentes.touchend[0]({ changedTouches: [{ clientX: 150, clientY: 105 }] });
await esperar(200);
assert.equal(await idxActual(), 1);
await clic('ir', { i: '0' });

await ir('#/terminar');
await clic('guardarEntreno');

// 7. Rutina rápida guardada como rutina nueva
await ir('#/');
await clic('empezar');
await ir('#/biblioteca/anadir');
await clic('elegir', { id: String(idPress) });
await clic('serie', { n: '1' }, [{ value: '50' }, { value: '10' }]);
await ir('#/terminar');
assert.match(html(), /Guardar estos ejercicios como rutina nueva/);
stub('f-titulo').value = 'Mi pecho rápido'; stub('f-rutina').checked = true; stub('f-notas').value = ''; stub('f-proxima').value = '';
await clic('guardarEntreno');
assert.equal((await DB.getAll('routines')).length, 2);
await ir('#/');
assert.match(html(), /Mi pecho rápido/);
stub('f-rutina').checked = false;

// 7b. Máquina: marca opcional y unidades
await clic('empezar');
await ir('#/biblioteca/anadir');
await clic('elegir', { id: String(ids['Press inclinado en máquina']) });
assert.match(html(), /Marca de la máquina/);
assert.match(html(), /Medir en/);
stub('marca').value = 'Technogym';
await clic('serie', { n: '1' }, [{ value: '40' }, { value: '10' }]);
assert.equal((await DB.getAll('sets')).find((s) => s.exercise_id === ids['Press inclinado en máquina']).marca, 'Technogym');
for (const f of oyentes.change) f({ target: { id: 'marca', value: 'Matrix', type: 'text' } });
await esperar(100);
assert.equal((await DB.getAll('workouts')).find((w) => !w.fin).marcas[ids['Press inclinado en máquina']], 'Matrix');
await ir('#/terminar');
stub('f-titulo').value = ''; stub('f-notas').value = ''; stub('f-proxima').value = '';
await clic('guardarEntreno');

// 8. Un entreno vacío se descarta
await ir('#/');
await clic('empezar');
await ir('#/terminar');
assert.match(html(), /Descartar entreno/);
await clic('descartar');
assert.equal((await DB.getAll('workouts')).filter((w) => !w.fin).length, 0);

// 8b. Descartar un entreno con series: no se guarda nada
await ir('#/');
await clic('empezar');
await ir('#/biblioteca/anadir');
await clic('elegir', { id: String(idPress) });
await clic('serie', { n: '1' }, [{ value: '50' }, { value: '10' }]);
const terminadosAntes = (await DB.getAll('workouts')).filter((w) => w.fin).length;
await ir('#/terminar');
assert.match(html(), /Descartar entreno \(no se guarda\)/);
await clic('descartarConfirmado');
assert.equal((await DB.getAll('workouts')).filter((w) => !w.fin).length, 0);
assert.equal((await DB.getAll('workouts')).filter((w) => w.fin).length, terminadosAntes);
assert.match(els.toast.textContent, /descartado/);

// 9. Cuaderno por ejercicio: gráfica, comparación, recomendación y comparar semanas
await ir('#/cuaderno/ejercicios');
assert.match(html(), /Press inclinado con barra/);
await ir(`#/ejercicio/${idMaq}`); // dos sesiones: 60 x 8 y 62,5 x 8
assert.match(html(), /Fuerza estimada/);
assert.match(html(), /<svg/);
assert.match(html(), /▲ \+4,2 %/);
await clic('rango', { v: 'semana' });
assert.match(html(), /aria-pressed="true">Semana/);
await clic('rango', { v: 'todo' });
const usados = [idPress, idMaq, idNuevo, otro];
const idFresco = alternativas.find((i) => !usados.includes(i));
for (let i = 0; i < 3; i++) { // tres sesiones iguales seguidas
  const w = await DB.add('workouts', { inicio: `2026-11-2${i}T10:00:00.000Z`, fin: `2026-11-2${i}T11:00:00.000Z`, ejercicios: [idFresco], titulo: null });
  await DB.add('sets', { workout_id: w, exercise_id: idFresco, num_serie: 1, peso: 40, reps: 10, unidad: 'kg', fecha: new Date().toISOString() });
}
await ir(`#/ejercicio/${idFresco}`);
assert.match(html(), /Llevas 3 sesiones sin cambios/);

const hace7 = new Date(Date.now() - 7 * 86400000).toISOString();
const wPas = await DB.add('workouts', { inicio: hace7, fin: hace7, ejercicios: [idMaq], titulo: null });
await DB.add('sets', { workout_id: wPas, exercise_id: idMaq, num_serie: 1, peso: 60, reps: 8, unidad: 'kg', fecha: hace7 });
await ir('#/cuaderno/comparar');
assert.match(html(), /Compara dos periodos/);
assert.match(html(), /<option value="sem0" selected>Esta semana/);
assert.match(html(), /<option value="sem1" selected>Semana pasada/);
assert.match(html(), /Press inclinado con barra/);
assert.match(html(), /▲ \+4,2 %/);
for (const f of oyentes.change) f({ target: { id: 'cmp-b', value: 'sem2', type: 'select-one' } });
await esperar(150);
assert.match(html(), /<option value="sem2" selected>Hace 2 semanas/);

// 10. Mis datos: pantalla principal y desplegable de configuración
await ir('#/datos');
assert.match(html(), /Tu progreso/);
assert.match(html(), /Mejora de fuerza \(30 días\)/);
assert.match(html(), /▲ \+\d,\d %/);
assert.match(html(), /Tus datos son privados/);
assert.match(html(), /aria-expanded="false"/);
assert.doesNotMatch(html(), /class="drawer abierto"/);
await clic('menuDatos');
assert.match(html(), /aria-expanded="true"/);
assert.match(html(), /class="drawer abierto"/); // panel lateral derecho
assert.match(html(), /class="drawer-fondo"/);
for (const texto of ['Medidas', 'Fotos privadas', 'Descargar mis datos', 'Copia de seguridad', 'Ajustes', 'Privacidad', 'Cuenta y amigos', 'Borrar todos mis datos', 'menu-privacidad']) {
  assert.ok(html().includes(texto), `falta "${texto}" en el panel de configuración`);
}
{ // arrastrar el panel hacia la derecha lo cierra
  const original = document.querySelector;
  document.querySelector = (sel) => (sel === '.drawer.abierto' ? {} : null);
  oyentes.touchstart[0]({ changedTouches: [{ clientX: 100, clientY: 300 }], target: { closest: () => null } });
  oyentes.touchend[0]({ changedTouches: [{ clientX: 260, clientY: 305 }] });
  await esperar(150);
  document.querySelector = original;
  assert.doesNotMatch(html(), /class="drawer abierto"/);
}
await clic('menuDatos'); // y se vuelve a abrir
assert.match(html(), /class="drawer abierto"/);

await ir('#/datos/editar');
stub('d-nom').value = 'Ana'; stub('d-nac').value = '2000-05-01'; stub('d-alt').value = '178'; stub('d-obj').value = 'Ganar músculo';
stub('d-alt').value = '50';
await clic('guardarPerfil');
assert.match(els.toast.textContent, /entre 100 y 250/);
stub('d-alt').value = '178';
await clic('guardarPerfil');
assert.match(html(), /<h2>Ana<\/h2>/);
assert.match(html(), /\d\d años/);
assert.match(html(), /178 cm/);
assert.match(html(), /Ganar músculo/);
assert.match(html(), /class="drawer abierto"/); // tras editar, el panel de configuración sigue abierto
await ir('#/');
assert.match(html(), /Hola, Ana/);

await ir('#/datos/medidas');
assert.match(html(), /Toca una para ver su historial/);
lanzar('medidaNueva');
await esperar(150);
campos([{ name: 'tipo', value: 'Peso', type: 'select-one' }, { name: 'valor', value: '72,4', type: 'text' }]);
await pulsarModal(1);
assert.match(html(), /72,4 kg/);
lanzar('medidaNueva');
await esperar(150);
campos([{ name: 'tipo', value: 'Peso', type: 'select-one' }, { name: 'valor', value: '71,8', type: 'text' }]);
await pulsarModal(1);
assert.match(html(), /71,8 kg/);
assert.match(html(), /▼ −0,6/);
lanzar('medidaNueva');
await esperar(150);
campos([{ name: 'tipo', value: 'Peso', type: 'select-one' }, { name: 'valor', value: 'abc', type: 'text' }]);
await pulsarModal(1);
assert.match(els.toast.textContent, /valor válido/);
await ir('#/medida/Peso');
assert.match(html(), /72,4 kg/);
await ir('#/datos');
assert.match(html(), /71,8 kg/); // peso actual en la pantalla principal

await ir('#/datos/fotos');
await cambio('foto-in', [new File(['imagen-secreta'], 'yo.jpg', { type: 'image/jpeg' })]);
const fotos = await DB.getAll('photos');
assert.equal(fotos.length, 1);
assert.notEqual(Buffer.from(fotos[0].datos).toString('latin1'), 'imagen-secreta'); // está cifrada
assert.match(html(), /Ver foto del/);
lanzar('verFoto', { id: String(fotos[0].id) });
await esperar(150);
assert.match(els.modal.innerHTML, /media-grande/);
await pulsarModal(0);

await ir('#/datos/ajustes');
assert.match(html(), /Sonido y vibración: activado/);
tonos = audio.tonos;
await clic('probarSonido');
assert.equal(audio.tonos, tonos + 2);
await clic('alternarSonido'); // desactivar
assert.match(html(), /Sonido y vibración: desactivado/);
assert.equal((await DB.get('meta', 'sonido')).v, false);
await ir('#/');
await clic('empezar');
await ir('#/biblioteca/anadir');
await clic('elegir', { id: String(idFresco) });
tonos = audio.tonos;
await clic('serie', { n: '1' }, [{ value: '40' }, { value: '10' }]);
assert.equal(audio.tonos, tonos, 'con el sonido desactivado no debe sonar');
await ir('#/terminar'); stub('f-titulo').value = ''; await clic('guardarEntreno');
await ir('#/datos/ajustes');
await clic('alternarSonido'); // volver a activar
assert.match(html(), /Sonido y vibración: activado/);

await ir('#/datos/privacidad');
assert.match(html(), /Dónde están tus datos/);
await ir('#/datos/cuenta');
assert.match(html(), /Google/);

await ir('#/datos');
compartido = null;
await clic('pdf');
assert.ok(compartido, 'no se generó el PDF');
assert.equal(compartido.type, 'application/pdf');
assert.match(compartido.name, /^notesgym-datos-/);
writeFileSync('/tmp/gym-smoke.pdf', Buffer.from(await compartido.arrayBuffer()));

// 11. Copia de seguridad: exportar -> vaciar -> importar
await ir('#/datos/copia');
compartido = null;
await clic('exportar');
assert.match(compartido.name, /^notesgym-copia-/);
const copia = JSON.parse(await compartido.text());
assert.equal(copia.formato, 'gym-copia');
assert.ok(copia.routines.length === 2 && copia.measures.length === 2);
assert.equal(copia.photos, undefined); // las fotos no van en la copia
await DB.vaciar();
assert.equal((await DB.getAll('workouts')).length, 0);
await cambio('archivo', [new File([JSON.stringify(copia)], 'copia.json', { type: 'application/json' })]);
assert.equal((await DB.getAll('routines')).length, 2);
assert.equal((await DB.getAll('measures')).length, 2);
assert.equal((await DB.getAll('media')).length, 0); // los medios de entrenos no van en la copia
assert.equal((await DB.getAll('exercises')).length, EJERCICIOS.length);

// 12. Biblioteca: variantes, búsqueda y ejercicios propios
await ir('#/biblioteca/ver');
assert.match(html(), /Biblioteca/);
const buscar = async (q) => { for (const f of oyentes.input) f({ target: { id: 'bib-q', value: q } }); return els['bib-lista'].innerHTML; };
let r = await buscar('biceps');
assert.match(r, /Curl con barra/);
assert.doesNotMatch(r, /Press banca/);
r = await buscar('press inclinado maquina'); // las palabras pueden ir en cualquier sitio
assert.match(r, /Press inclinado en máquina/);
assert.doesNotMatch(r, /Press inclinado con barra/);
r = await buscar('press declinado');
for (const n of ['en máquina', 'con barra', 'con mancuernas', 'en Smith', 'en polea']) assert.ok(r.includes(`Press declinado ${n}`), `falta Press declinado ${n}`);
r = await buscar('predicador');
for (const n of ['con barra', 'con barra Z', 'con mancuerna', 'en máquina', 'en polea']) assert.ok(r.includes(`Curl predicador ${n}`), `falta Curl predicador ${n}`);
r = await buscar('press militar');
for (const n of ['de pie con barra', 'sentado con barra', 'con mancuernas de pie']) assert.ok(r.includes(`Press militar ${n}`), `falta Press militar ${n}`);
await buscar('');
lanzar('crearEjercicio');
await esperar(150);
campos([{ name: 'nombre', value: 'Mi remo raro', type: 'text' }, { name: 'grupo', value: 'Espalda', type: 'select-one' }, { name: 'equipo', value: 'Polea', type: 'select-one' }, { name: 'consejo', value: 'Con calma', type: 'textarea' }]);
await pulsarModal(1);
assert.match(els['bib-lista'].innerHTML, /Mi remo raro/);
assert.match(els['bib-lista'].innerHTML, /· mío/);
lanzar('crearEjercicio');
await esperar(150);
campos([{ name: 'nombre', value: 'mi REMO raro', type: 'text' }, { name: 'grupo', value: 'Espalda', type: 'select-one' }, { name: 'equipo', value: 'Polea', type: 'select-one' }, { name: 'consejo', value: '', type: 'textarea' }]);
await pulsarModal(1);
assert.match(els.toast.textContent, /Ya existe/);

// 13. Borrar un entreno borra sus series y medios
await DB.add('media', { workout_id: 1, tipo: 'foto', blob: new Blob(['x']), nombre: 'x', fecha: 'x' });
const setsAntes = (await DB.porIndice('sets', 'workout', 1)).length;
assert.ok(setsAntes >= 1);
await DB.borrarEntreno(1);
assert.equal((await DB.porIndice('sets', 'workout', 1)).length, 0);
assert.equal((await DB.porIndice('media', 'workout', 1)).length, 0);

// 14. Pantallas restantes y borrado total
for (const h of ['#/', '#/cuaderno', '#/cuaderno/ejercicios', '#/cuaderno/comparar', '#/datos', '#/datos/editar', '#/datos/medidas',
  '#/datos/fotos', '#/datos/copia', '#/datos/ajustes', '#/datos/privacidad', '#/datos/cuenta', '#/historial']) {
  await ir(h);
  assert.doesNotMatch(html(), /Algo ha fallado/, `falló la pantalla ${h}`);
}
await ir('#/datos');
await clic('borrarTodo');
assert.equal((await DB.getAll('workouts')).length, 0);
assert.equal((await DB.getAll('photos')).length, 0);
assert.equal((await DB.getAll('keys')).length, 0);
assert.equal((await DB.getAll('exercises')).length, EJERCICIOS.length);

console.log('Prueba de humo superada.');
process.exit(0);
