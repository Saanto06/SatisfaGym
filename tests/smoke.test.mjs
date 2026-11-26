// Prueba de humo: ejecuta app.js entera con un navegador y una IndexedDB simulados.
// Ejecutar con:  node tests/smoke.test.mjs
import assert from 'node:assert/strict';

// ---- IndexedDB simulada (en memoria) ----
const bases = new Map();
class Req { constructor() { this.onsuccess = null; this.onerror = null; this.result = undefined; } }
class Almacen {
  constructor(n, o) { this.n = n; this.kp = o.keyPath; this.auto = !!o.autoIncrement; this.filas = new Map(); this.sig = 1; this.idx = {}; }
  createIndex(n, kp) { this.idx[n] = kp; }
}
class Tx {
  constructor(db, nombres) { this.db = db; this.pend = 0; this.oncomplete = null; this.onerror = null; this.onabort = null; this.nombres = nombres; }
  objectStore(n) { return new Api(this, this.db.stores[n]); }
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
const clon = (v) => (v === undefined ? v : structuredClone(v));
class Api {
  constructor(tx, st) { this.tx = tx; this.st = st; }
  get(k) { return pedir(this.tx, () => clon(this.st.filas.get(k))); }
  getAll() { return pedir(this.tx, () => [...this.st.filas.entries()].sort((a, b) => a[0] - b[0]).map((e) => clon(e[1]))); }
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
globalThis.IDBKeyRange = { only: (v) => ({ only: v }) };
globalThis.indexedDB = {
  open(nombre) {
    const r = new Req();
    setTimeout(() => {
      let db = bases.get(nombre);
      if (!db) {
        db = { stores: {}, createObjectStore(n, o) { return (db.stores[n] = new Almacen(n, o)); },
               transaction(ns) { return new Tx(db, Array.isArray(ns) ? ns : [ns]); } };
        bases.set(nombre, db); r.result = db; if (r.onupgradeneeded) r.onupgradeneeded();
      } else r.result = db;
      if (r.onsuccess) r.onsuccess();
    }, 0);
    return r;
  },
};

// ---- Navegador simulado ----
const els = {}; const oyentes = {}; const oyentesVentana = {};
const stub = (id) => (els[id] ??= { id, innerHTML: '', textContent: '', hidden: false, value: '', scrollLeft: 0, clientWidth: 300,
  classList: { add() {}, remove() {}, toggle() {} }, querySelector: () => null, setAttribute() {}, click() {} });
globalThis.document = { getElementById: stub, addEventListener: (t, f) => (oyentes[t] ||= []).push(f), querySelectorAll: () => [],
  createElement: () => ({ click() {}, remove() {}, setAttribute() {} }), body: { appendChild() {} } };
globalThis.window = { scrollTo() {}, addEventListener: (t, f) => (oyentesVentana[t] = f), matchMedia: () => ({ matches: false }) };
let hash = '';
globalThis.location = { get hash() { return hash; }, set hash(v) { hash = v; setTimeout(() => oyentesVentana.hashchange && oyentesVentana.hashchange(), 0); } };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { storage: { persisted: async () => false, persist: async () => true }, vibrate: () => true } });
globalThis.confirm = () => true;

const esperar = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const html = () => els.app.innerHTML;
const ir = async (h) => { location.hash = h; await esperar(80); };
async function clic(act, datos = {}, filaInputs = null) {
  const el = { dataset: { act, ...datos }, disabled: false, closest: () => ({ querySelectorAll: () => filaInputs }) };
  for (const f of oyentes.click) await f({ target: { closest: () => el } });
  await esperar(80);
}

await import('../js/app.js');
await esperar(150);

// 1. Inicio
assert.match(html(), /Rutina rápida/);
assert.match(html(), /Tus datos solo están en este móvil/);

// 2. Empezar -> entreno vacío -> biblioteca
await clic('empezar');
assert.match(html(), /Añade el primer ejercicio/);
await ir('#/biblioteca/anadir');
assert.match(html(), /Press banca con barra/);

// búsqueda sin tildes
for (const f of oyentes.input) f({ target: { id: 'bib-q', value: 'biceps' } });
assert.match(els['bib-lista'].innerHTML, /Curl con barra/);
assert.doesNotMatch(els['bib-lista'].innerHTML, /Press banca/);
for (const f of oyentes.input) f({ target: { id: 'bib-q', value: '' } });

// 3. Elegir ejercicio -> pantalla de series
const idPress = Number(/data-id="(\d+)"/.exec(html())[1]);
await clic('elegir', { id: String(idPress) });
assert.match(html(), /Ejercicio 1 de 1/);
assert.match(html(), /Press banca con barra/);
assert.match(html(), /Kg total/);

// 4. Guardar una serie (y una inválida)
await clic('serie', { n: '1' }, [{ value: '60' }, { value: '8' }]);
assert.match(html(), /class="fila hecha" data-n="1"/);
await clic('serie', { n: '2' }, [{ value: '60' }, { value: '' }]);
assert.match(els.toast.textContent, /repeticiones/);
await clic('serie', { n: '2' }, [{ value: '60' }, { value: '7' }]);
assert.match(html(), /class="fila hecha" data-n="2"/);
await clic('serie', { n: '2' }, [{ value: '60' }, { value: '7' }]); // deshacer
assert.doesNotMatch(html(), /class="fila hecha" data-n="2"/);
await clic('masSerie');
assert.match(html(), /data-n="4"/);

// 5. Terminar y guardar
await ir('#/terminar');
assert.match(html(), /Entreno terminado/);
assert.match(html(), /value="Pecho"/);
stub('f-titulo').value = 'Pecho y tríceps'; stub('f-notas').value = 'Hombro molesta <b>'; stub('f-proxima').value = 'Subir a 62,5';
await clic('sens', { v: '4' });
await clic('guardarEntreno');
await esperar(100);
assert.match(html(), /Pecho y tríceps/);
const idEntrada = /#\/entrada\/(\d+)/.exec(html())[1];
await ir(`#/entrada/${idEntrada}`);
assert.match(html(), /Press banca con barra/);
assert.match(html(), /Primera vez/);
assert.match(html(), /Hombro molesta &lt;b&gt;/); // texto escapado

// 6. Segundo entreno: aparece "Anterior" y la comparación sube
await ir('#/');
await clic('empezar');
await ir('#/biblioteca/anadir');
await clic('elegir', { id: String(idPress) });
assert.match(html(), /60 × 8/); // columna Anterior
await clic('serie', { n: '1' }, [{ value: '62,5' }, { value: '8' }]);
await ir('#/terminar');
await clic('guardarEntreno');
await esperar(100);
const ids = [...html().matchAll(/#\/entrada\/(\d+)/g)].map((m) => m[1]);
assert.equal(ids.length, 2);
await ir(`#/entrada/${ids[0]}`);
assert.match(html(), /▲ \+4,2 %/);

// 7. Alternativas cuando ya hay series: se añade a continuación
await ir('#/');
await clic('empezar');
await ir('#/biblioteca/anadir');
await clic('elegir', { id: String(idPress) });
await clic('serie', { n: '1' }, [{ value: '60' }, { value: '8' }]);
await ir('#/biblioteca/cambiar');
assert.match(html(), /Mismo músculo que/);
const otro = [...html().matchAll(/data-id="(\d+)"/g)].map((m) => Number(m[1])).find((i) => i !== idPress);
await clic('elegir', { id: String(otro) });
assert.match(html(), /Ejercicio 2 de 2/);

// 8. Entreno vacío se descarta
await ir('#/terminar');
await clic('guardarEntreno');
await esperar(100);

// 9. Copia de seguridad: exportar -> vaciar -> importar
const DB = await import('../js/db.js');
const copia = await DB.exportarTodo();
assert.ok(copia.workouts.filter((w) => w.fin).length >= 3);
await DB.vaciar();
assert.equal((await DB.getAll('workouts')).length, 0);
await DB.importarTodo(copia);
assert.equal((await DB.getAll('sets')).length, copia.sets.length);
assert.equal((await DB.getAll('exercises')).length, 102);

// 10. Borrar un entreno borra sus series
const antes = (await DB.getAll('sets')).length;
const w0 = (await DB.getAll('workouts')).find((w) => w.fin);
const suyas = (await DB.porIndice('sets', 'workout', w0.id)).length;
await DB.borrarEntreno(w0.id);
assert.equal((await DB.getAll('sets')).length, antes - suyas);

// 11. Pantallas restantes se pintan sin errores
await ir('#/datos'); assert.match(html(), /Copia de seguridad/);
await ir('#/historial'); assert.match(html(), /Historial/);
await ir('#/'); assert.match(html(), /Entrenar/);

console.log('Prueba de humo superada.');
process.exit(0);
