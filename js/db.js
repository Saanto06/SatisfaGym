// Base de datos del navegador (IndexedDB). Los datos se quedan en el móvil.

const NOMBRE = 'gym';
const VERSION_BD = 2; // súbela cuando cambies las tablas y añade la migración en onupgradeneeded

// Tablas que entran en la copia de seguridad (JSON). Las fotos, los vídeos y la clave no.
const TABLAS_COPIA = ['exercises', 'workouts', 'sets', 'meta', 'routines', 'measures'];
const TABLAS_TODAS = [...TABLAS_COPIA, 'photos', 'media', 'keys'];

let promesa = null;

export function abrir() {
  if (promesa) return promesa;
  promesa = new Promise((resolve, reject) => {
    const req = indexedDB.open(NOMBRE, VERSION_BD);
    req.onupgradeneeded = (ev) => {
      const db = req.result;
      const antes = (ev && ev.oldVersion) || 0;
      if (antes < 1) {
        const ej = db.createObjectStore('exercises', { keyPath: 'id', autoIncrement: true });
        ej.createIndex('nombre', 'nombre');
        const w = db.createObjectStore('workouts', { keyPath: 'id', autoIncrement: true });
        w.createIndex('inicio', 'inicio');
        const s = db.createObjectStore('sets', { keyPath: 'id', autoIncrement: true });
        s.createIndex('workout', 'workout_id');
        s.createIndex('exercise', 'exercise_id');
        db.createObjectStore('meta', { keyPath: 'k' });
      }
      if (antes < 2) {
        db.createObjectStore('routines', { keyPath: 'id', autoIncrement: true });
        const m = db.createObjectStore('measures', { keyPath: 'id', autoIncrement: true });
        m.createIndex('tipo', 'tipo');
        db.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
        const md = db.createObjectStore('media', { keyPath: 'id', autoIncrement: true });
        md.createIndex('workout', 'workout_id');
        db.createObjectStore('keys', { keyPath: 'id' });
      }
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

/**
 * Crea los ejercicios de serie que falten, actualiza los de serie existentes y aplica los renombres
 * (el ejercicio renombrado conserva su id y, por tanto, todo su historial).
 */
export async function sembrar(seed, renombres = []) {
  const existentes = await getAll('exercises');
  const porNombre = new Map(existentes.map((e) => [e.nombre, e]));
  await transaccion('exercises', 'readwrite', (t) => {
    const st = t.objectStore('exercises');
    for (const [viejo, nuevo] of renombres) {
      const e = porNombre.get(viejo);
      if (e && !e.personalizado && !porNombre.has(nuevo)) {
        const renombrado = { ...e, nombre: nuevo };
        st.put(renombrado);
        porNombre.delete(viejo);
        porNombre.set(nuevo, renombrado);
      }
    }
    for (const [nombre, grupo, equipo, consejo, slug] of seed) {
      const base = { nombre, grupo, equipo, consejo, imagen: `img/ejercicios/${slug}.png`, personalizado: false };
      const ya = porNombre.get(nombre);
      st.put(ya ? { ...ya, ...base } : base);
    }
  });
}

/** Borra un entreno con sus series y sus fotos y vídeos. */
export async function borrarEntreno(id) {
  await transaccion(['workouts', 'sets', 'media'], 'readwrite', (t) => {
    t.objectStore('workouts').delete(id);
    for (const nombre of ['sets', 'media']) {
      const st = t.objectStore(nombre);
      const cursor = st.index('workout').openKeyCursor(IDBKeyRange.only(id));
      cursor.onsuccess = () => {
        const c = cursor.result;
        if (c) {
          st.delete(c.primaryKey);
          c.continue();
        }
      };
    }
  });
}

export async function exportarTodo() {
  const salida = {};
  for (const n of TABLAS_COPIA) salida[n] = await getAll(n);
  return salida;
}

/** Sustituye los datos de la copia. Los vídeos y fotos de entrenos se borran (no van en la copia). */
export async function importarTodo(datos) {
  await transaccion([...TABLAS_COPIA, 'media'], 'readwrite', (t) => {
    for (const n of TABLAS_COPIA) {
      const st = t.objectStore(n);
      st.clear();
      for (const fila of datos[n] || []) st.put(fila);
    }
    t.objectStore('media').clear();
  });
}

/** Borra absolutamente todo (incluidas las fotos y la clave de cifrado). */
export async function vaciar() {
  await transaccion(TABLAS_TODAS, 'readwrite', (t) => {
    for (const n of TABLAS_TODAS) t.objectStore(n).clear();
  });
}
