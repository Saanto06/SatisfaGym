// Prueba de humo: ejecuta la app entera con un navegador y una IndexedDB simulados.
// Ejecutar con:  node tests/smoke.test.mjs   (necesita Node 20 o superior)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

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
  v1.stores.workouts.sig = 2;
  v1.stores.sets.filas.set(1, { id: 1, workout_id: 1, exercise_id: 999, num_serie: 1, peso: 50, reps: 10, unidad: 'kg', fecha: '2026-10-01T10:10:00.000Z' });
  v1.stores.sets.sig = 2;
}

// ---- Navegador simulado ----
const els = {}; const oyentes = {}; const oyentesVentana = {};
const stub = (id) => (els[id] ??= { id, innerHTML: '', textContent: '', hidden: false, value: '', checked: false, scrollLeft: 0, clientWidth: 300,
  classList: { add() {}, remove() {}, toggle() {} }, querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, click() {}, onclick: null });
globalThis.document = { getElementById: stub, addEventListener: (t, f) => (oyentes[t] ||= []).push(f), querySelectorAll: () => [],
  createElement: () => ({ click() {}, remove() {}, setAttribute() {} }), body: { appendChild() {} } };
globalThis.window = { scrollTo() {}, indexedDB: globalThis.indexedDB, addEventListener: (t, f) => (oyentesVentana[t] = f), matchMedia: () => ({ matches: false }) };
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
await esperar(200);
const DB = await import('../js/db.js');

// 1. La migración 1 -> 2 conserva los datos y crea las tablas nuevas
assert.equal(bases.get('gym').version, 2);
for (const t of ['routines', 'measures', 'photos', 'media', 'keys']) assert.ok(bases.get('gym').stores[t], `falta ${t}`);
assert.equal((await DB.getAll('workouts')).length, 1);
assert.equal((await DB.getAll('exercises')).length, 102);
assert.match(html(), /Rutina rápida/);
assert.match(html(), /Aún no tienes rutinas/);
await ir('#/cuaderno');
assert.match(html(), /Entreno antiguo/);

// 2. Crear una rutina
await ir('#/rutina/nueva');
assert.match(html(), /Nueva rutina/);
stub('r-nombre').value = 'Pecho y tríceps';
await clic('rutinaAnadir');
assert.match(html(), /Añadir a la rutina/);
const [idPress, idMaq] = idsDe(/data-id="(\d+)"/g).map(Number);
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

// 3. Empezar la rutina y registrar series
await clic('empezarRutina', { id: String(idRutina) });
assert.match(html(), /Ejercicio 1 de 2/);
await clic('serie', { n: '1' }, [{ value: '60' }, { value: '8' }]);
assert.match(html(), /class="fila hecha" data-n="1"/);
await clic('serie', { n: '2' }, [{ value: '60' }, { value: '' }]);
assert.match(els.toast.textContent, /repeticiones/);

// 4. Cambiar un ejercicio de la rutina: se pregunta dónde guardarlo
await clic('ir', { i: '1' }); // vamos al segundo, que aún no tiene series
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

// 6. La nota "para la próxima vez" aparece al repetir la rutina
await ir('#/');
await clic('empezarRutina', { id: String(idRutina) });
assert.match(html(), /Para la próxima vez:<\/b> Subir a 62,5/);
assert.match(html(), /60 × 8/); // columna Anterior
await clic('serie', { n: '1' }, [{ value: '62,5' }, { value: '8' }]);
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

// 8. Un entreno vacío se descarta
await clic('empezar');
await ir('#/terminar');
assert.match(html(), /Descartar entreno/);
await clic('descartar');
assert.equal((await DB.getAll('workouts')).filter((w) => !w.fin).length, 0);

// 9. Cuaderno por ejercicio: gráfica, comparación y recomendación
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

// 10. Mis datos: perfil, medidas, fotos, PDF
await ir('#/datos');
assert.match(html(), /Datos generales/);
stub('d-nac').value = '2000-05-01'; stub('d-alt').value = '178'; stub('d-obj').value = 'Ganar músculo';
await clic('guardarPerfil');
assert.match(html(), /\d\d años/);
assert.match(html(), /value="178"/);
stub('d-alt').value = '50';
await clic('guardarPerfil');
assert.match(els.toast.textContent, /entre 100 y 250/);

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

await cambio('foto-in', [new File(['imagen-secreta'], 'yo.jpg', { type: 'image/jpeg' })]);
const fotos = await DB.getAll('photos');
assert.equal(fotos.length, 1);
assert.notEqual(Buffer.from(fotos[0].datos).toString('latin1'), 'imagen-secreta'); // está cifrada
assert.match(html(), /Ver foto del/);
lanzar('verFoto', { id: String(fotos[0].id) });
await esperar(150);
assert.match(els.modal.innerHTML, /media-grande/);
await pulsarModal(0);

await clic('pdf');
assert.ok(compartido, 'no se generó el PDF');
assert.equal(compartido.type, 'application/pdf');
writeFileSync('/tmp/gym-smoke.pdf', Buffer.from(await compartido.arrayBuffer()));

// 11. Copia de seguridad: exportar -> vaciar -> importar
compartido = null;
await clic('exportar');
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

// 12. Biblioteca: ver y crear ejercicios propios
await ir('#/biblioteca/ver');
assert.match(html(), /Biblioteca/);
for (const f of oyentes.input) f({ target: { id: 'bib-q', value: 'biceps' } });
assert.match(els['bib-lista'].innerHTML, /Curl con barra/);
assert.doesNotMatch(els['bib-lista'].innerHTML, /Press banca/);
for (const f of oyentes.input) f({ target: { id: 'bib-q', value: '' } });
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
for (const h of ['#/', '#/cuaderno', '#/cuaderno/ejercicios', '#/datos', '#/historial']) await ir(h);
await clic('borrarTodo');
assert.equal((await DB.getAll('workouts')).length, 0);
assert.equal((await DB.getAll('photos')).length, 0);
assert.equal((await DB.getAll('keys')).length, 0);
assert.equal((await DB.getAll('exercises')).length, 102);

console.log('Prueba de humo superada.');
process.exit(0);
