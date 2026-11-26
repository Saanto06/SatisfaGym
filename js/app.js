import * as DB from './db.js';
import { EJERCICIOS } from './ejercicios.js';
import {
  SENSACIONES, MOLESTIAS, mejorRM, fmtNum, parseNum, mmss, tiempo, fmtFecha,
  pct, fmtPct, tipoPeso, norm, escapar as esc,
} from './logic.js';

const VERSION = '0.1.0'; // cambia también VERSION en sw.js al publicar una versión nueva
const SIETE_DIAS = 7 * 24 * 3600 * 1000;

const $app = document.getElementById('app');
const $aviso = document.getElementById('aviso');
const $toast = document.getElementById('toast');

const CHECK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
const CHECK_MINI = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
const PESA = '<svg viewBox="0 0 24 24" width="55%" height="55%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 8v8M3 10v4M18 8v8M21 10v4M6 12h12"/></svg>';
const CANDADO = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#14432C" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

// ---- Estado en memoria ---------------------------------------------------
let ejercicios = [];
let porId = new Map();
let wActual = null;          // entreno en curso mostrado ahora
let temporizador = null;
let swNuevo = null;
let modoBib = 'anadir';      // 'anadir' | 'cambiar'
let bloqueo = false;
let filasVisibles = 3;       // filas de la tabla en pantalla (para "+ Añadir serie")
const filasExtra = {};       // "entreno-ejercicio" -> filas añadidas con "+ Añadir serie"
const filtro = { q: '', g: null };
let form = { sensacion: null, molestias: 'ninguna' };

// ---- Utilidades ------------------------------------------------------------
function toast(msg) {
  $toast.textContent = msg;
  $toast.classList.add('visible');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $toast.classList.remove('visible'), 3500);
}

function ir(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

const meta = async (k, def = null) => {
  const r = await DB.get('meta', k);
  return r ? r.v : def;
};
const setMeta = (k, v) => DB.put('meta', { k, v });

async function cargarEjercicios() {
  ejercicios = await DB.getAll('exercises');
  porId = new Map(ejercicios.map((e) => [e.id, e]));
}

const entrenoEnCurso = async () => (await DB.getAll('workouts')).find((w) => !w.fin) || null;

/** Series de la última vez que se hizo este ejercicio, antes de este entreno. */
async function anteriorDe(exId, w) {
  const [sets, entrenos] = await Promise.all([DB.porIndice('sets', 'exercise', exId), DB.getAll('workouts')]);
  const validos = new Map();
  for (const x of entrenos) if (x.fin && x.id !== w.id && x.inicio < w.inicio) validos.set(x.id, x);
  const porEntreno = new Map();
  for (const s of sets) {
    if (!validos.has(s.workout_id)) continue;
    if (!porEntreno.has(s.workout_id)) porEntreno.set(s.workout_id, []);
    porEntreno.get(s.workout_id).push(s);
  }
  let mejor = null;
  for (const id of porEntreno.keys()) {
    if (mejor === null || validos.get(id).inicio > validos.get(mejor).inicio) mejor = id;
  }
  return mejor === null ? [] : porEntreno.get(mejor).sort((a, b) => a.num_serie - b.num_serie);
}

function img(e, tam) {
  return `<div class="img-caja" style="width:${tam}px;height:${tam}px"><img class="ej-img" src="${esc(e.imagen)}" alt="" loading="lazy"></div>`;
}

function tabbar(activa) {
  const t = [['inicio', '#/', 'Entrenar'], ['historial', '#/historial', 'Historial'], ['datos', '#/datos', 'Mis datos']];
  return `<nav class="tabbar" aria-label="Secciones">${t
    .map(([k, h, n]) => `<a href="${h}" class="${k === activa ? 'activa' : ''}"${k === activa ? ' aria-current="page"' : ''}>${n}</a>`)
    .join('')}</nav>`;
}

const pintar = (html) => { $app.innerHTML = html; };

const privacidad = `<p class="privacidad">${CANDADO}<span><b>Tus datos son privados.</b> Se guardan solo en este móvil.</span></p>`;

// ---- Rutas -----------------------------------------------------------------
async function route() {
  clearInterval(temporizador);
  temporizador = null;
  window.scrollTo(0, 0);
  const [ruta, arg] = location.hash.replace(/^#\/?/, '').split('/');
  try {
    switch (ruta) {
      case 'entreno': return await pantallaEntreno();
      case 'biblioteca': return await pantallaBiblioteca(arg);
      case 'terminar': return await pantallaTerminar();
      case 'historial': return await pantallaHistorial();
      case 'entrada': return await pantallaEntrada(Number(arg));
      case 'datos': return await pantallaDatos();
      default: return await pantallaInicio();
    }
  } catch (err) {
    console.error(err);
    pintar(`<main class="pantalla"><h1>Algo ha fallado</h1><p>${esc(err.message)}</p><a class="btn negro" href="#/">Volver al inicio</a></main>`);
  }
}

// ---- Inicio ----------------------------------------------------------------
async function pantallaInicio() {
  wActual = null;
  const [en, ocultoHasta, ultimaCopia, entrenos] = await Promise.all([
    entrenoEnCurso(), meta('aviso_cuenta_hasta', 0), meta('ultima_copia', 0), DB.getAll('workouts'),
  ]);
  const hayHistorial = entrenos.some((w) => w.fin);
  const avisoCuenta = Date.now() > ocultoHasta
    ? `<div class="nota"><b>Tus datos solo están en este móvil.</b> Inicia sesión con Google para guardarlos y no perderlos.
        <div class="acciones"><button class="btn negro mini" data-act="google">Iniciar sesión con Google</button><button class="enlace" data-act="ahoraNo">Ahora no</button></div></div>`
    : '';
  const avisoCopia = hayHistorial && Date.now() - ultimaCopia > SIETE_DIAS
    ? `<div class="nota amarilla">${ultimaCopia ? 'Hace más de una semana que no haces copia de seguridad.' : 'Aún no has hecho ninguna copia de seguridad.'} <a href="#/datos">Hacerla ahora</a></div>`
    : '';
  pintar(`<main class="pantalla">
    <header class="cab"><h1>Entrenar</h1></header>
    ${avisoCuenta}${avisoCopia}
    <section class="negra">
      <h2>Rutina rápida</h2>
      <p>Empieza vacía: añade ejercicios sobre la marcha.</p>
      <button class="btn claro" data-act="empezar">${en ? 'Continuar entreno' : 'Empezar'}</button>
    </section>
    <h3>Mis rutinas guardadas</h3>
    <p class="apagado">Próximamente (versión 0.2).</p>
    ${privacidad}
  </main>${tabbar('inicio')}`);
}

// ---- Entreno en curso (registrar series) ------------------------------------
async function pantallaEntreno() {
  const w = await entrenoEnCurso();
  if (!w) return ir('#/');
  wActual = w;

  if (!w.ejercicios.length) {
    pintar(`<main class="pantalla">
      <header class="cab"><div><a class="atras" href="#/">‹ Inicio</a><h1>Rutina rápida</h1></div></header>
      <p class="apagado">Añade el primer ejercicio para empezar.</p>
      <a class="btn negro" href="#/biblioteca/anadir">+ Añadir ejercicio</a>
    </main>`);
    return;
  }

  w.idx = Math.min(Math.max(w.idx || 0, 0), w.ejercicios.length - 1);
  const ex = porId.get(w.ejercicios[w.idx]);
  if (!ex) {
    w.ejercicios.splice(w.idx, 1);
    await DB.put('workouts', w);
    return pantallaEntreno();
  }

  const todas = await DB.porIndice('sets', 'workout', w.id);
  const hoy = todas.filter((s) => s.exercise_id === ex.id).sort((a, b) => a.num_serie - b.num_serie);
  const ant = await anteriorDe(ex.id, w);
  const tp = tipoPeso(ex);
  const unidad = (w.unidades || {})[ex.id] || 'kg';
  const nFilas = Math.max(3, ant.length, hoy.reduce((m, s) => Math.max(m, s.num_serie), 0), filasExtra[`${w.id}-${ex.id}`] || 0);
  filasVisibles = nFilas;
  const ultimoPeso = hoy.length ? hoy[hoy.length - 1].peso : null;

  let filas = '';
  let marcada = false;
  for (let n = 1; n <= nFilas; n++) {
    const hecha = hoy.find((s) => s.num_serie === n);
    const a = ant[n - 1];
    let clase = 'fila';
    if (hecha) clase += ' hecha';
    else if (!marcada) { clase += ' actual'; marcada = true; }
    const pesoBase = hecha ? hecha.peso : (ultimoPeso ?? (a ? a.peso : null));
    const pesoTxt = pesoBase == null || (tp.opcional && pesoBase === 0) ? '' : fmtNum(pesoBase);
    const antTxt = a ? (a.peso ? `${fmtNum(a.peso)} × ${a.reps}` : `${a.reps}`) : '—';
    const ro = hecha ? ' readonly' : '';
    filas += `<div class="${clase}" data-n="${n}">
      <div class="n">${n}</div>
      <div class="ant">${antTxt}</div>
      <input inputmode="decimal" autocomplete="off" aria-label="Peso, serie ${n}" value="${pesoTxt}" placeholder="${a && a.peso ? fmtNum(a.peso) : ''}"${ro}>
      <input inputmode="numeric" autocomplete="off" aria-label="${tp.reps === 'Min' ? 'Minutos' : 'Repeticiones'}, serie ${n}" value="${hecha ? hecha.reps : ''}" placeholder="${a ? a.reps : ''}"${ro}>
      <button class="ok" data-act="serie" data-n="${n}" aria-label="${hecha ? `Deshacer serie ${n}` : `Guardar serie ${n}`}">${CHECK}</button>
    </div>`;
  }

  const conteo = new Map();
  for (const s of todas) conteo.set(s.exercise_id, (conteo.get(s.exercise_id) || 0) + 1);
  const hechos = w.ejercicios.filter((id) => conteo.get(id)).length;
  const n = w.ejercicios.length;
  const tiles = w.ejercicios.map((id, i) => {
    const e = porId.get(id);
    const estado = i === w.idx ? 'ahora' : (conteo.get(id) ? 'hecho' : 'falta');
    const etiqueta = { ahora: 'Ahora', hecho: 'Hecho', falta: 'Falta' }[estado];
    return `<div class="casilla"><button class="tile ${estado}" data-act="ir" data-i="${i}" aria-label="Ejercicio ${i + 1}, ${esc(e ? e.nombre : '')}, ${etiqueta.toLowerCase()}">
      ${e ? `<img class="ej-img" src="${esc(e.imagen)}" alt="">` : ''}<span class="num-ej">${i + 1}</span>${estado === 'hecho' ? `<span class="visto">${CHECK_MINI}</span>` : ''}</button>
      <span class="est ${estado}">${etiqueta}</span></div>`;
  }).join('');

  const descansoActivo = w.descansoFin && w.descansoFin > Date.now();
  const unidadesHtml = tp.unidades
    ? `<div class="chips"><span class="apagado chico">Medir en</span>${[['kg', 'kg'], ['placas', 'Placas']]
        .map(([u, t]) => `<button class="chip ${u === unidad ? 'on' : ''}" data-act="unidad" data-u="${u}" aria-pressed="${u === unidad}">${t}</button>`).join('')}</div>`
    : '';
  const cabPeso = tp.unidades && unidad === 'placas' ? 'Placa' : tp.cabecera;

  pintar(`<main class="pantalla entreno">
    <header class="cab">
      <div><a class="atras" href="#/">‹ Inicio</a><h1>${esc(ex.nombre)}</h1></div>
      <div class="tiempo"><small>Tiempo</small><b id="tiempo">00:00</b><br><button class="enlace" data-act="terminar">Terminar</button></div>
    </header>
    <div class="fila-ej">
      <div class="img-caja" style="width:56px;height:56px">${`<img class="ej-img" src="${esc(ex.imagen)}" alt="">`}</div>
      <div class="txt"><span class="etiqueta">${esc(ex.equipo)}</span><div class="apagado chico">${esc(tp.nota)}</div></div>
      <a class="btn mini" href="#/biblioteca/cambiar">Alternativas</a>
    </div>
    ${ex.consejo ? `<div class="nota"><b>Consejo:</b> ${esc(ex.consejo)}</div>` : ''}
    ${unidadesHtml}
    <div class="tabla">
      <div class="cab-t"><span>Serie</span><span>Anterior</span><span>${esc(cabPeso)}</span><span>${tp.reps}</span><span></span></div>
      ${filas}
      <button class="mas-serie" data-act="masSerie">+ Añadir serie</button>
    </div>
    <div class="descanso" id="descanso"${descansoActivo ? '' : ' hidden'}>
      <span>Descanso</span><b id="desc">${descansoActivo ? mmss((w.descansoFin - Date.now()) / 1000) : '00:00'}</b><span class="sep"></span>
      <button class="borde" data-act="mas30">+30 s</button><button data-act="saltar">Saltar</button>
    </div>
  </main>
  <div class="barra-ej">
    <div class="barra-cab"><span><b>Ejercicio ${w.idx + 1} de ${n}</b> · ${esc(ex.nombre)}</span><span>${hechos} hecho${hechos === 1 ? '' : 's'}</span></div>
    <div class="barra-fila">
      <button class="flecha" data-act="prev" aria-label="Ejercicio anterior"${w.idx === 0 ? ' disabled' : ''}>‹</button>
      <div class="tiles" id="tiles">${tiles}<div class="casilla"><a class="tile" href="#/biblioteca/anadir" aria-label="Añadir ejercicio">+</a><span class="est">Añadir</span></div></div>
      <button class="flecha" data-act="next" aria-label="Ejercicio siguiente"${w.idx === n - 1 ? ' disabled' : ''}>›</button>
    </div>
  </div>`);

  arrancarTemporizador();
  const caja = document.getElementById('tiles');
  const actual = caja && caja.querySelector('.tile.ahora');
  if (caja && actual) caja.scrollLeft = actual.parentElement.offsetLeft - caja.clientWidth / 2 + 24;
}

function arrancarTemporizador() {
  clearInterval(temporizador);
  const refrescar = () => {
    const w = wActual;
    if (!w) return;
    const $t = document.getElementById('tiempo');
    if ($t) $t.textContent = tiempo((Date.now() - new Date(w.inicio).getTime()) / 1000);
    if (w.descansoFin) {
      const resta = (w.descansoFin - Date.now()) / 1000;
      if (resta <= 0) {
        w.descansoFin = null;
        DB.put('workouts', w);
        const $b = document.getElementById('descanso');
        if ($b) $b.hidden = true;
        if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
        toast('Descanso terminado');
      } else {
        const $d = document.getElementById('desc');
        if ($d) $d.textContent = mmss(resta);
      }
    }
  };
  refrescar();
  temporizador = setInterval(refrescar, 500);
}

// ---- Biblioteca ---------------------------------------------------------------
function gruposEnOrden() {
  return [...new Set(ejercicios.map((e) => e.grupo))];
}

function htmlBiblioteca() {
  const q = norm(filtro.q.trim());
  const lista = ejercicios.filter((e) => (!filtro.g || e.grupo === filtro.g) && (!q || norm(`${e.nombre} ${e.grupo} ${e.equipo}`).includes(q)));
  const chips = `<button class="chip ${!filtro.g ? 'on' : ''}" data-act="grupo" data-g="">Todos</button>${gruposEnOrden()
    .map((g) => `<button class="chip ${filtro.g === g ? 'on' : ''}" data-act="grupo" data-g="${esc(g)}">${esc(g)}</button>`).join('')}`;
  const items = lista.length
    ? lista.map((e) => `<button class="item-ej" data-act="elegir" data-id="${e.id}">${img(e, 56)}<span class="txt"><b>${esc(e.nombre)}</b><small>${esc(e.equipo)} · ${esc(e.grupo)}</small></span></button>`).join('')
    : '<p class="apagado">No hay ejercicios con ese filtro.</p>';
  return { chips, items };
}

async function pantallaBiblioteca(modo) {
  const w = await entrenoEnCurso();
  if (!w) return ir('#/');
  wActual = w;
  modoBib = modo === 'cambiar' ? 'cambiar' : 'anadir';
  filtro.q = '';
  const actual = porId.get(w.ejercicios[w.idx]);
  filtro.g = modoBib === 'cambiar' && actual ? actual.grupo : null;
  const { chips, items } = htmlBiblioteca();
  pintar(`<main class="pantalla">
    <header class="cab"><div><a class="atras" href="#/entreno">‹ Volver</a><h1>${modoBib === 'cambiar' ? 'Alternativas' : 'Añadir ejercicio'}</h1></div></header>
    ${modoBib === 'cambiar' && actual ? `<div class="nota">Mismo músculo que <b>${esc(actual.nombre)}</b>. Si ya tenías series en él, el nuevo se añade a continuación.</div>` : ''}
    <input id="bib-q" class="buscar" type="search" placeholder="Buscar ejercicio" aria-label="Buscar ejercicio" autocomplete="off">
    <div class="chips" id="bib-chips">${chips}</div>
    <div id="bib-lista">${items}</div>
  </main>`);
}

function refrescarBiblioteca() {
  const { chips, items } = htmlBiblioteca();
  const c = document.getElementById('bib-chips');
  const l = document.getElementById('bib-lista');
  if (c) c.innerHTML = chips;
  if (l) l.innerHTML = items;
}

// ---- Terminar entreno --------------------------------------------------------
async function pantallaTerminar() {
  const w = await entrenoEnCurso();
  if (!w) return ir('#/');
  wActual = w;
  const sets = await DB.porIndice('sets', 'workout', w.id);
  if (!sets.length) {
    pintar(`<main class="pantalla">
      <header class="cab"><div><a class="atras" href="#/entreno">‹ Volver</a><h1>Terminar entreno</h1></div></header>
      <p>No has registrado ninguna serie. Si terminas ahora, el entreno se descarta.</p>
      <button class="btn peligro" data-act="descartar">Descartar entreno</button>
      <a class="btn" href="#/entreno">Seguir entrenando</a>
    </main>`);
    return;
  }
  const mins = Math.max(1, Math.round((Date.now() - new Date(w.inicio).getTime()) / 60000));
  const cuenta = {};
  for (const s of sets) {
    const e = porId.get(s.exercise_id);
    if (e) cuenta[e.grupo] = (cuenta[e.grupo] || 0) + 1;
  }
  const sugerido = Object.entries(cuenta).sort((a, b) => b[1] - a[1]).slice(0, 2).map((x) => x[0]).join(' y ');
  const nEj = new Set(sets.map((s) => s.exercise_id)).size;
  form = { sensacion: w.sensacion ?? null, molestias: w.molestias || 'ninguna' };
  pintar(`<main class="pantalla">
    <header class="cab"><div><a class="atras" href="#/entreno">‹ Volver</a><h1>Entreno terminado</h1></div></header>
    <p class="apagado">${mins} min · ${nEj} ejercicio${nEj === 1 ? '' : 's'} · ${sets.length} serie${sets.length === 1 ? '' : 's'}</p>
    <label class="campo">Día<input id="f-titulo" type="text" value="${esc(w.titulo || sugerido)}" maxlength="60" autocomplete="off"></label>
    <div class="grupo-etiqueta">Sensaciones</div>
    <div class="chips">${SENSACIONES.map((t, i) => `<button class="chip ${form.sensacion === i + 1 ? 'on' : ''}" data-act="sens" data-v="${i + 1}" aria-pressed="${form.sensacion === i + 1}">${t}</button>`).join('')}</div>
    <div class="grupo-etiqueta">Molestias o dolor</div>
    <div class="chips">${MOLESTIAS.map(([k, t]) => `<button class="chip ${form.molestias === k ? 'on' : ''}" data-act="molest" data-v="${k}" aria-pressed="${form.molestias === k}">${t}</button>`).join('')}</div>
    <label class="campo">Algo a tener en cuenta<textarea id="f-notas" maxlength="500" placeholder="Ej. molestia en el hombro izquierdo, dormí poco…">${esc(w.notas || '')}</textarea></label>
    <label class="campo">Para la próxima vez<textarea id="f-proxima" maxlength="300" placeholder="Ej. subir a 26 kg en el press">${esc(w.nota_proxima || '')}</textarea></label>
    <div style="margin-top:16px"><button class="btn negro" data-act="guardarEntreno">Guardar entreno</button><a class="btn" href="#/entreno">Seguir entrenando</a></div>
  </main>`);
}

// ---- Historial -------------------------------------------------------------
async function pantallaHistorial() {
  wActual = null;
  const [entrenos, sets] = await Promise.all([DB.getAll('workouts'), DB.getAll('sets')]);
  const cuenta = new Map();
  for (const s of sets) cuenta.set(s.workout_id, (cuenta.get(s.workout_id) || 0) + 1);
  const hechos = entrenos.filter((w) => w.fin).sort((a, b) => (a.inicio < b.inicio ? 1 : -1));
  const lista = hechos.length
    ? `<div class="lista">${hechos.map((w) => {
        const n = cuenta.get(w.id) || 0;
        const partes = [fmtFecha(w.inicio), `${n} serie${n === 1 ? '' : 's'}`];
        if (w.sensacion) partes.push(SENSACIONES[w.sensacion - 1]);
        if (w.molestias && w.molestias !== 'ninguna') partes.push(`molestias ${w.molestias}`);
        return `<a href="#/entrada/${w.id}"><b>${esc(w.titulo || 'Entreno')}</b><small>${esc(partes.join(' · '))}</small></a>`;
      }).join('')}</div>`
    : '<p class="apagado" style="margin-top:12px">Aún no tienes entrenos guardados. Cuando termines uno, aparecerá aquí.</p>';
  pintar(`<main class="pantalla"><header class="cab"><h1>Historial</h1></header>${lista}</main>${tabbar('historial')}`);
}

async function pantallaEntrada(id) {
  wActual = null;
  const w = await DB.get('workouts', id);
  if (!w || !w.fin) return ir('#/historial');
  const sets = (await DB.porIndice('sets', 'workout', id)).sort((a, b) => a.id - b.id);
  const grupos = new Map();
  for (const s of sets) {
    if (!grupos.has(s.exercise_id)) grupos.set(s.exercise_id, []);
    grupos.get(s.exercise_id).push(s);
  }
  let bloques = '';
  for (const [exId, lista] of grupos) {
    lista.sort((a, b) => a.num_serie - b.num_serie);
    const e = porId.get(exId);
    const ant = await anteriorDe(exId, w);
    const cambio = ant.length ? pct(mejorRM(lista), mejorRM(ant)) : null;
    let ins = '<span class="apagado chico">Primera vez</span>';
    if (cambio !== null) {
      ins = Math.abs(cambio) < 0.05 ? '<span class="apagado chico">= igual</span>'
        : cambio > 0 ? `<span class="sube">▲ ${fmtPct(cambio)}</span>` : `<span class="baja">▼ ${fmtPct(cambio)}</span>`;
    }
    const series = lista.map((s) => (s.peso ? `${fmtNum(s.peso)}${s.unidad === 'placas' ? ' pl' : ''} × ${s.reps}` : `${s.reps}`)).join(' · ');
    bloques += `<div class="elem"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(e ? e.nombre : 'Ejercicio')}</b>${ins}</div><small>${esc(series)}</small></div>`;
  }
  const mins = Math.max(1, Math.round((new Date(w.fin) - new Date(w.inicio)) / 60000));
  pintar(`<main class="pantalla">
    <header class="cab"><div><a class="atras" href="#/historial">‹ Historial</a><h1>${esc(w.titulo || 'Entreno')}</h1></div></header>
    <p class="apagado">${fmtFecha(w.inicio)} · ${mins} min${w.sensacion ? ' · ' + SENSACIONES[w.sensacion - 1] : ''}${w.molestias && w.molestias !== 'ninguna' ? ' · molestias ' + esc(w.molestias) : ''}</p>
    ${w.notas ? `<div class="tarjeta"><b>A tener en cuenta</b><br>${esc(w.notas)}</div>` : ''}
    ${w.nota_proxima ? `<div class="nota"><b>Para la próxima vez:</b> ${esc(w.nota_proxima)}</div>` : ''}
    <div class="lista">${bloques}</div>
    <div style="margin-top:20px"><button class="btn peligro" data-act="borrarEntrada" data-id="${w.id}">Borrar este entreno</button></div>
  </main>`);
}

// ---- Mis datos -------------------------------------------------------------
async function pantallaDatos() {
  wActual = null;
  const [ultima, descanso, protegido] = await Promise.all([
    meta('ultima_copia', 0), meta('descanso', 90),
    navigator.storage && navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(null),
  ]);
  const instalada = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const dias = ultima ? Math.floor((Date.now() - ultima) / 86400000) : null;
  const estadoCopia = ultima ? `Última copia: ${dias === 0 ? 'hoy' : `hace ${dias} día${dias === 1 ? '' : 's'}`}.` : 'Aún no has hecho ninguna copia.';
  pintar(`<main class="pantalla">
    <header class="cab"><h1>Mis datos</h1></header>
    ${privacidad}
    <h3>Copia de seguridad</h3>
    <div class="tarjeta">
      <p>Tus entrenos solo están en este móvil. Haz una copia cada semana y guárdala en Archivos o Drive.</p>
      <p class="apagado chico">${estadoCopia}</p>
      <button class="btn negro" data-act="exportar">Guardar copia de seguridad</button>
      <button class="btn" data-act="importar">Restaurar desde una copia</button>
      <input id="archivo" type="file" accept="application/json,.json" hidden>
    </div>
    <h3>Protección contra borrados</h3>
    <div class="tarjeta">
      <p class="chico">${protegido === null ? 'Tu navegador no permite comprobarlo.' : protegido ? 'Activada: el navegador no debería borrar tus datos.' : 'No activada: el navegador podría borrar los datos si no usas la app durante semanas.'}</p>
      <p class="chico apagado">${instalada ? 'La app está instalada en la pantalla de inicio.' : 'Instálala: en iPhone, Compartir › Añadir a pantalla de inicio. En Android, menú › Instalar app.'}</p>
      ${protegido ? '' : '<button class="btn" data-act="proteger">Pedir protección</button>'}
    </div>
    <h3>Descanso entre series</h3>
    <div class="tarjeta">
      <label class="campo" style="margin-top:0">Segundos<input id="descanso-seg" type="number" inputmode="numeric" min="10" max="600" value="${descanso}"></label>
      <button class="btn" style="margin-top:10px" data-act="guardarDescanso">Guardar</button>
    </div>
    <h3>Cuenta y amigos</h3>
    <div class="tarjeta"><p class="apagado chico">El inicio de sesión con Google y los amigos llegarán en versiones próximas.</p></div>
    <h3>Borrar</h3>
    <button class="btn peligro" data-act="borrarTodo">Borrar todos mis datos</button>
    <p class="apagado chico" style="margin-top:16px">Gym · versión ${VERSION}</p>
  </main>${tabbar('datos')}`);
}

function descargar(archivo) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(archivo);
  a.download = archivo.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function exportar() {
  const datos = { formato: 'gym-copia', version: 1, app: VERSION, fecha: new Date().toISOString(), ...(await DB.exportarTodo()) };
  const archivo = new File([JSON.stringify(datos)], `gym-copia-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
  let compartido = false;
  try {
    if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
      await navigator.share({ files: [archivo], title: 'Copia de seguridad de Gym' });
      compartido = true;
    }
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  if (!compartido) descargar(archivo);
  await setMeta('ultima_copia', Date.now());
  toast('Copia guardada');
  await pantallaDatos();
}

async function importarArchivo(archivo) {
  let datos;
  try {
    datos = JSON.parse(await archivo.text());
  } catch (e) {
    return toast('Ese archivo no es una copia válida');
  }
  const ok = datos && datos.formato === 'gym-copia' && ['exercises', 'workouts', 'sets'].every((k) => Array.isArray(datos[k]));
  if (!ok) return toast('Ese archivo no es una copia de Gym');
  const n = datos.workouts.filter((w) => w.fin).length;
  if (!confirm(`Esto reemplaza todos los datos de este móvil por los de la copia (${n} entrenos). ¿Continuar?`)) return;
  await DB.importarTodo(datos);
  await DB.sembrar(EJERCICIOS);
  await cargarEjercicios();
  toast('Copia restaurada');
  await pantallaDatos();
}

// ---- Acciones (botones con data-act) ------------------------------------------
const ACCIONES = {
  async empezar() {
    if (!(await entrenoEnCurso())) {
      await DB.add('workouts', {
        inicio: new Date().toISOString(), fin: null, ejercicios: [], idx: 0, descansoFin: null,
        descanso: await meta('descanso', 90), unidades: {}, titulo: null, sensacion: null,
        molestias: null, notas: null, nota_proxima: null,
      });
    }
    ir('#/entreno');
  },

  google() {
    toast('El inicio de sesión llegará en una versión próxima. Mientras, haz copia de seguridad en Mis datos.');
  },

  async ahoraNo() {
    await setMeta('aviso_cuenta_hasta', Date.now() + SIETE_DIAS);
    await pantallaInicio();
  },

  async serie(el) {
    const w = wActual;
    const ex = porId.get(w.ejercicios[w.idx]);
    const n = Number(el.dataset.n);
    const todas = await DB.porIndice('sets', 'workout', w.id);
    const existente = todas.find((s) => s.exercise_id === ex.id && s.num_serie === n);
    if (existente) {
      await DB.del('sets', existente.id); // deshacer
    } else {
      const tp = tipoPeso(ex);
      const [inPeso, inReps] = el.closest('.fila').querySelectorAll('input');
      let peso = parseNum(inPeso.value);
      const reps = parseNum(inReps.value);
      if (peso === null) {
        if (tp.opcional) peso = 0;
        else return toast('Escribe el peso');
      }
      if (peso < 0) return toast('El peso no puede ser negativo');
      if (reps === null || reps <= 0 || !Number.isInteger(reps)) return toast(tp.reps === 'Min' ? 'Escribe los minutos' : 'Escribe las repeticiones');
      await DB.add('sets', {
        workout_id: w.id, exercise_id: ex.id, num_serie: n, peso, reps,
        unidad: (w.unidades || {})[ex.id] || 'kg', fecha: new Date().toISOString(),
      });
      w.descansoFin = Date.now() + (w.descanso || 90) * 1000;
      await DB.put('workouts', w);
    }
    await pantallaEntreno();
  },

  async masSerie() {
    const w = wActual;
    const ex = porId.get(w.ejercicios[w.idx]);
    filasExtra[`${w.id}-${ex.id}`] = filasVisibles + 1;
    await pantallaEntreno();
  },

  async unidad(el) {
    const w = wActual;
    const ex = porId.get(w.ejercicios[w.idx]);
    w.unidades = { ...(w.unidades || {}), [ex.id]: el.dataset.u };
    await DB.put('workouts', w);
    await pantallaEntreno();
  },

  async mas30() {
    const w = wActual;
    w.descansoFin = Math.max(w.descansoFin || 0, Date.now()) + 30000;
    await DB.put('workouts', w);
    await pantallaEntreno();
  },

  async saltar() {
    const w = wActual;
    w.descansoFin = null;
    await DB.put('workouts', w);
    await pantallaEntreno();
  },

  async ir(el) {
    wActual.idx = Number(el.dataset.i);
    await DB.put('workouts', wActual);
    await pantallaEntreno();
  },

  async prev() {
    if (wActual.idx > 0) { wActual.idx -= 1; await DB.put('workouts', wActual); }
    await pantallaEntreno();
  },

  async next() {
    if (wActual.idx < wActual.ejercicios.length - 1) { wActual.idx += 1; await DB.put('workouts', wActual); }
    await pantallaEntreno();
  },

  terminar() {
    ir('#/terminar');
  },

  grupo(el) {
    filtro.g = el.dataset.g || null;
    refrescarBiblioteca();
  },

  async elegir(el) {
    const w = wActual;
    const id = Number(el.dataset.id);
    const ya = w.ejercicios.indexOf(id);
    if (ya >= 0) {
      w.idx = ya;
      toast('Ese ejercicio ya estaba en el entreno');
    } else if (modoBib === 'cambiar') {
      const actualId = w.ejercicios[w.idx];
      const tieneSeries = (await DB.porIndice('sets', 'workout', w.id)).some((s) => s.exercise_id === actualId);
      if (tieneSeries) {
        w.ejercicios.splice(w.idx + 1, 0, id);
        w.idx += 1;
        toast('Ya tenías series en el anterior: añadí este a continuación');
      } else {
        w.ejercicios[w.idx] = id;
      }
    } else {
      w.ejercicios.push(id);
      w.idx = w.ejercicios.length - 1;
    }
    await DB.put('workouts', w);
    ir('#/entreno');
  },

  sens(el) {
    form.sensacion = Number(el.dataset.v);
    document.querySelectorAll('[data-act="sens"]').forEach((b) => {
      const on = Number(b.dataset.v) === form.sensacion;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  },

  molest(el) {
    form.molestias = el.dataset.v;
    document.querySelectorAll('[data-act="molest"]').forEach((b) => {
      const on = b.dataset.v === form.molestias;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  },

  async guardarEntreno() {
    const w = await entrenoEnCurso();
    if (!w) return ir('#/');
    const valor = (id) => document.getElementById(id).value.trim() || null;
    Object.assign(w, {
      fin: new Date().toISOString(), titulo: valor('f-titulo'), sensacion: form.sensacion,
      molestias: form.molestias, notas: valor('f-notas'), nota_proxima: valor('f-proxima'), descansoFin: null,
    });
    await DB.put('workouts', w);
    wActual = null;
    toast('Entreno guardado');
    ir('#/historial');
  },

  async descartar() {
    const w = await entrenoEnCurso();
    if (w) await DB.borrarEntreno(w.id);
    wActual = null;
    ir('#/');
  },

  async borrarEntrada(el) {
    if (!confirm('¿Borrar este entreno y todas sus series?')) return;
    await DB.borrarEntreno(Number(el.dataset.id));
    toast('Entreno borrado');
    ir('#/historial');
  },

  exportar,

  importar() {
    document.getElementById('archivo').click();
  },

  async proteger() {
    const ok = navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false;
    toast(ok ? 'Protección activada' : 'El navegador no lo ha permitido. Instala la app y haz copias.');
    await pantallaDatos();
  },

  async guardarDescanso() {
    const v = parseNum(document.getElementById('descanso-seg').value);
    if (v === null || v < 10 || v > 600) return toast('Pon entre 10 y 600 segundos');
    await setMeta('descanso', Math.round(v));
    toast('Guardado');
  },

  async borrarTodo() {
    if (!confirm('Se borrarán TODOS tus entrenos y datos de este móvil. No se puede deshacer. ¿Seguro?')) return;
    await DB.vaciar();
    await DB.sembrar(EJERCICIOS);
    await cargarEjercicios();
    wActual = null;
    toast('Datos borrados');
    ir('#/');
  },

  actualizar() {
    if (swNuevo) swNuevo.postMessage({ tipo: 'SKIP_WAITING' });
  },
};

document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el || bloqueo || el.disabled) return;
  const accion = ACCIONES[el.dataset.act];
  if (!accion) return;
  bloqueo = true;
  try {
    await accion(el);
  } catch (err) {
    console.error(err);
    toast(`Algo ha fallado: ${err.message}`);
  } finally {
    bloqueo = false;
  }
});

document.addEventListener('input', (ev) => {
  if (ev.target.id === 'bib-q') {
    filtro.q = ev.target.value;
    refrescarBiblioteca();
  }
});

document.addEventListener('change', (ev) => {
  if (ev.target.id === 'archivo' && ev.target.files && ev.target.files[0]) {
    importarArchivo(ev.target.files[0]).catch((e) => toast(`Algo ha fallado: ${e.message}`));
    ev.target.value = '';
  }
});

// Si una imagen de ejercicio no existe, se muestra un icono.
document.addEventListener('error', (ev) => {
  const t = ev.target;
  if (!t || t.tagName !== 'IMG' || !t.classList.contains('ej-img')) return;
  const ph = document.createElement('span');
  ph.className = 'ej-img ph';
  ph.setAttribute('aria-hidden', 'true');
  ph.innerHTML = PESA;
  t.replaceWith(ph);
}, true);

// ---- Actualizaciones y arranque -------------------------------------------------
function mostrarAviso(sw) {
  swNuevo = sw;
  $aviso.hidden = false;
  $aviso.innerHTML = 'Hay una versión nueva. <button class="btn negro mini" data-act="actualizar">Actualizar</button>';
}

function registrarSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) mostrarAviso(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const nuevo = reg.installing;
      if (!nuevo) return;
      nuevo.addEventListener('statechange', () => {
        if (nuevo.state === 'installed' && navigator.serviceWorker.controller) mostrarAviso(nuevo);
      });
    });
  }).catch((e) => console.warn('Sin modo sin conexión:', e));
  let recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recargando) return;
    recargando = true;
    location.reload();
  });
}

async function iniciar() {
  await DB.abrir();
  await DB.sembrar(EJERCICIOS);
  await cargarEjercicios();
  registrarSW();
  window.addEventListener('hashchange', route);
  await route();
}

iniciar().catch((err) => {
  console.error(err);
  $app.innerHTML = `<main class="pantalla"><h1>No se pudo abrir la base de datos</h1><p>${esc(err.message)}</p><p class="apagado">Si estás en una pestaña privada, sal de ella: ahí no se puede guardar nada.</p></main>`;
});
