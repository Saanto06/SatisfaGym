// Base de datos del navegador (IndexedDB). Los datos se quedan en el móvil.

const NOMBRE = 'gym';
const VERSION_BD = 1; // súbela cuando cambies las tablas y añade la migración en onupgradeneeded
const TABLAS = ['exercises', 'workouts', 'sets', 'meta'];

let promesa = null;

export function abrir() {
  if (promesa) return promesa;
  promesa = new Promise((resolve, reject) => {
    const req = indexedDB.open(NOMBRE, VERSION_BD);
    req.onupgradeneeded = () => {
      const db = req.result;
      const ej = db.createObjectStore('exercises', { keyPath: 'id', autoIncrement: true });
      ej.createIndex('nombre', 'nombre');
      const w = db.createObjectStore('workouts', { keyPath: 'id', autoIncrement: true });
      w.createIndex('inicio', 'inicio');
      const s = db.createObjectStore('sets', { keyPath: 'id', autoIncrement: true });
      s.createIndex('workout', 'workout_id');
      s.createIndex('exercise', 'exercise_id');
      db.createObjectStore('meta', { keyPath: 'k' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return promesa;
}

const pedir = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

async function tabla(nombre, modo = 'readonly') {
  const db = await abrir();
  return db.transaction(nombre, modo).objectStore(nombre);
}

export async function getAll(nombre) {
  return pedir((await tabla(nombre)).getAll());
}

export async function get(nombre, clave) {
  return pedir((await tabla(nombre)).get(clave));
}

/** Guarda (crea o reemplaza). Devuelve la clave. */
export async function put(nombre, objeto) {
  return pedir((await tabla(nombre, 'readwrite')).put(objeto));
}

/** Crea un registro nuevo. Devuelve el id asignado. */
export async function add(nombre, objeto) {
  return pedir((await tabla(nombre, 'readwrite')).add(objeto));
}

export async function del(nombre, clave) {
  return pedir((await tabla(nombre, 'readwrite')).delete(clave));
}

export async function porIndice(nombre, indice, valor) {
  return pedir((await tabla(nombre)).index(indice).getAll(valor));
}

/** Ejecuta varias operaciones en una sola transacción y espera a que terminen. */
async function transaccion(nombres, modo, trabajo) {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const t = db.transaction(nombres, modo);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
    trabajo(t);
  });
}

/** Crea los ejercicios de serie que falten y actualiza los de serie existentes. */
export async function sembrar(seed) {
  const existentes = await getAll('exercises');
  const porNombre = new Map(existentes.map((e) => [e.nombre, e]));
  await transaccion('exercises', 'readwrite', (t) => {
    const st = t.objectStore('exercises');
    for (const [nombre, grupo, equipo, consejo, slug] of seed) {
      const base = { nombre, grupo, equipo, consejo, imagen: `img/ejercicios/${slug}.png`, personalizado: false };
      const ya = porNombre.get(nombre);
      st.put(ya ? { ...ya, ...base } : base);
    }
  });
}

/** Borra un entreno y todas sus series. */
export async function borrarEntreno(id) {
  await transaccion(['workouts', 'sets'], 'readwrite', (t) => {
    t.objectStore('workouts').delete(id);
    const sets = t.objectStore('sets');
    const cursor = sets.index('workout').openKeyCursor(IDBKeyRange.only(id));
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (c) {
        sets.delete(c.primaryKey);
        c.continue();
      }
    };
  });
}

export async function exportarTodo() {
  const salida = {};
  for (const n of TABLAS) salida[n] = await getAll(n);
  return salida;
}

/** Sustituye TODOS los datos por los de una copia de seguridad. */
export async function importarTodo(datos) {
  await transaccion(TABLAS, 'readwrite', (t) => {
    for (const n of TABLAS) {
      const st = t.objectStore(n);
      st.clear();
      for (const fila of datos[n] || []) st.put(fila);
    }
  });
}

export async function vaciar() {
  await transaccion(TABLAS, 'readwrite', (t) => {
    for (const n of TABLAS) t.objectStore(n).clear();
  });
}
