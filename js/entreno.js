// Entrenar: inicio con rutinas, entreno en curso, biblioteca, terminar y editor de rutinas.
import * as DB from './db.js';
import {
  S, $, esc, APP, toast, pintar, ir, urlDe, meta, setMeta, cargarEjercicios, entrenoEnCurso, nuevoEntreno,
  anteriorDe, ultimasSeries, img, tabbar, privacidad, modal, CHECK, CHECK_MINI, PESA, SIETE_DIAS,
} from './estado.js';
import {
  SENSACIONES, MOLESTIAS, fmtNum, parseNum, mmss, tiempo, hace, tipoPeso, norm, ordenarAlternativas, coincide, sugerencia,
  estadoEjercicio, filasPorDefecto, renumerarTrasBorrar, desplazarBorrador, clasificarGesto,
} from './logic.js';
import { ping, pingDescanso } from './sonido.js';
import { comprimirImagen, TAM_MAX_VIDEO } from './fotos.js';

const TRASH = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/></svg>';
const EQUIPOS = ['Barra', 'Mancuernas', 'Máquina', 'Smith', 'Polea', 'Peso corporal', 'Banco', 'Banda', 'Cuerda', 'Rueda'];
const MARCAS = ['Technogym', 'Matrix', 'Life Fitness', 'Hammer Strength', 'Panatta', 'Gymleco', 'Salter', 'Otra'];

// ---- Inicio ------------------------------------------------------------------
async function inicio() {
  S.wActual = null;
  const [en, ocultoHasta, ultimaCopia, entrenos, rutinas, perfil] = await Promise.all([
    entrenoEnCurso(), meta('aviso_cuenta_hasta', 0), meta('ultima_copia', 0), DB.getAll('workouts'), DB.getAll('routines'), meta('perfil', {}),
  ]);
  const hayHistorial = entrenos.some((w) => w.fin);
  const ultimaPor = new Map();
  for (const w of entrenos) {
    if (!w.fin || !w.routine_id) continue;
    const prev = ultimaPor.get(w.routine_id);
    if (!prev || w.inicio > prev) ultimaPor.set(w.routine_id, w.inicio);
  }
  const avisoCuenta = Date.now() > ocultoHasta
    ? `<div class="nota"><b>Tus datos solo están en este móvil.</b> Inicia sesión con Google para guardarlos y no perderlos.
        <div class="acciones"><button class="btn negro mini" data-act="google">Iniciar sesión con Google</button><button class="enlace" data-act="ahoraNo">Ahora no</button></div></div>`
    : '';
  const avisoCopia = hayHistorial && Date.now() - ultimaCopia > SIETE_DIAS
    ? `<div class="nota amarilla">${ultimaCopia ? 'Hace más de una semana que no haces copia de seguridad.' : 'Aún no has hecho ninguna copia de seguridad.'} <a href="#/datos">Hacerla ahora</a></div>`
    : '';
  const lista = [...rutinas].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const htmlRutinas = lista.length
    ? `<div class="lista">${lista.map((r) => {
        const ult = ultimaPor.get(r.id);
        const n = r.ejercicios.length;
        return `<div class="elem fila-rutina"><div><b>${esc(r.nombre)}</b><small>${n} ejercicio${n === 1 ? '' : 's'} · ${ult ? hace(ult) : 'sin hacer'}</small></div>
          <div class="acc"><a class="enlace" href="#/rutina/${r.id}">Editar</a><button class="btn negro mini" data-act="empezarRutina" data-id="${r.id}">Empezar</button></div></div>`;
      }).join('')}</div>`
    : '<p class="apagado">Aún no tienes rutinas. Crea una con “+ Nueva rutina” o termina una rutina rápida y guárdala.</p>';
  pintar(`<main class="pantalla">
    <header class="cab"><div><p class="marca">${APP}</p><h1>${perfil.nombre ? `Hola, ${esc(perfil.nombre)}` : 'Entrenar'}</h1><p class="lema">Compárate contigo mismo</p></div><a class="btn mini" href="#/rutina/nueva">+ Nueva rutina</a></header>
    ${avisoCuenta}${avisoCopia}
    <section class="negra">
      <h2>Rutina rápida</h2>
      <p>Empieza vacía: añade ejercicios sobre la marcha. No se guarda salvo que tú quieras.</p>
      <button class="btn claro" data-act="empezar">${en && !en.routine_id ? 'Continuar entreno' : 'Empezar'}</button>
    </section>
    ${en && en.routine_id ? '<div class="nota amarilla">Tienes un entreno en curso. <a href="#/entreno">Continuar</a></div>' : ''}
    <h3>Mis rutinas guardadas</h3>
    ${htmlRutinas}
    <p style="margin-top:16px"><a class="btn" href="#/biblioteca/ver">Biblioteca de ejercicios</a></p>
    ${privacidad()}
  </main>${tabbar('inicio')}`);
}

// ---- Entreno en curso ---------------------------------------------------------
async function notaProxima(w) {
  if (!w.routine_id) return null;
  const todos = await DB.getAll('workouts');
  const previos = todos
    .filter((x) => x.fin && x.id !== w.id && x.routine_id === w.routine_id && x.nota_proxima)
    .sort((a, b) => (a.inicio < b.inicio ? 1 : -1));
  return previos.length ? previos[0].nota_proxima : null;
}

async function entreno() {
  const w = await entrenoEnCurso();
  if (!w) return ir('#/');
  S.wActual = w;
  const rutina = w.routine_id ? await DB.get('routines', w.routine_id) : null;
  const nombreEntreno = rutina ? rutina.nombre : 'Rutina rápida';

  if (!w.ejercicios.length) {
    pintar(`<main class="pantalla">
      <header class="cab"><div><a class="atras" href="#/">‹ Inicio</a><h1>${esc(nombreEntreno)}</h1></div></header>
      <p class="apagado">Añade el primer ejercicio para empezar.</p>
      <a class="btn negro" href="#/biblioteca/anadir">+ Añadir ejercicio</a>
    </main>`);
    return;
  }

  w.idx = Math.min(Math.max(w.idx || 0, 0), w.ejercicios.length - 1);
  const ex = S.porId.get(w.ejercicios[w.idx]);
  if (!ex) {
    w.ejercicios.splice(w.idx, 1);
    await DB.put('workouts', w);
    return entreno();
  }

  const [todas, ant, nota] = await Promise.all([DB.porIndice('sets', 'workout', w.id), anteriorDe(ex.id, w), notaProxima(w)]);
  const hoy = todas.filter((s) => s.exercise_id === ex.id).sort((a, b) => a.num_serie - b.num_serie);
  const tp = tipoPeso(ex);
  const unidad = (w.unidades || {})[ex.id] || 'kg';
  const maxHecha = hoy.reduce((m, x) => Math.max(m, x.num_serie), 0);
  if (!w.filas) w.filas = {};
  if (!w.borr) w.borr = {};
  if (w.filas[ex.id] === undefined) { // número de filas de este ejercicio: se guarda para poder quitar y añadir
    w.filas[ex.id] = filasPorDefecto(ant.length, maxHecha);
    await DB.put('workouts', w);
  }
  const nFilas = Math.max(w.filas[ex.id], maxHecha);
  S.filasVisibles = nFilas;
  const borr = w.borr[ex.id] || {};
  const ultimoPeso = hoy.length ? hoy[hoy.length - 1].peso : null;
  const campoPeso = (p) => (p == null || (tp.opcional && p === 0) ? '' : fmtNum(p));

  let filas = '';
  let marcada = false;
  for (let n = 1; n <= nFilas; n++) {
    const hecha = hoy.find((x) => x.num_serie === n);
    const a = ant[n - 1];
    const escrito = borr[n] || {};
    let clase = 'fila';
    if (hecha) clase += n === S.destello ? ' hecha nueva' : ' hecha';
    else if (!marcada) { clase += ' actual'; marcada = true; }
    // Lo que escribes tú manda: solo se sugiere el peso si no hay nada escrito.
    const sugerido = ultimoPeso ?? (a ? a.peso : null);
    const pesoTxt = hecha ? campoPeso(hecha.peso) : (escrito.peso !== undefined ? escrito.peso : campoPeso(sugerido));
    const repsTxt = hecha ? String(hecha.reps) : (escrito.reps !== undefined ? escrito.reps : '');
    const antTxt = a ? (a.peso ? `${fmtNum(a.peso)} × ${a.reps}` : `${a.reps}`) : '—';
    const ro = hecha ? ' readonly' : '';
    filas += `<div class="fila-wrap" data-n="${n}">
      <div class="${clase}" data-n="${n}">
        <div class="n">${n}</div>
        <div class="ant">${antTxt}</div>
        <input data-campo="peso" inputmode="decimal" autocomplete="off" aria-label="Peso, serie ${n}" value="${esc(pesoTxt)}" placeholder="${a && a.peso ? fmtNum(a.peso) : ''}"${ro}>
        <input data-campo="reps" inputmode="numeric" autocomplete="off" aria-label="${tp.reps === 'Min' ? 'Minutos' : 'Repeticiones'}, serie ${n}" value="${esc(repsTxt)}" placeholder="${a ? a.reps : ''}"${ro}>
        <button class="ok" data-act="serie" data-n="${n}" aria-label="${hecha ? `Deshacer serie ${n}` : `Guardar serie ${n}`}">${CHECK}</button>
      </div>
      <button class="borrar-serie" data-act="borrarSerie" data-n="${n}" aria-label="Borrar serie ${n}">${TRASH}</button>
    </div>`;
  }

  const conteo = new Map();
  for (const x of todas) conteo.set(x.exercise_id, (conteo.get(x.exercise_id) || 0) + 1);
  const totalDe = (id) => (w.filas || {})[id] ?? Math.max(3, conteo.get(id) || 0);
  const estadoDe = (id) => estadoEjercicio(conteo.get(id) || 0, totalDe(id));
  const hechos = w.ejercicios.filter((id) => estadoDe(id) === 'hecho').length; // solo cuenta si están TODAS las series
  const n = w.ejercicios.length;
  const tiles = w.ejercicios.map((id, i) => {
    const e = S.porId.get(id);
    const real = estadoDe(id);
    const estado = i === w.idx ? 'ahora' : real;
    const etiqueta = estado === 'parcial' ? `${conteo.get(id)}/${totalDe(id)}` : { ahora: 'Ahora', hecho: 'Hecho', falta: 'Falta' }[estado];
    const nombreEstado = estado === 'parcial' ? `parcial, ${conteo.get(id)} de ${totalDe(id)} series` : etiqueta.toLowerCase();
    const dentro = e && e.imagen ? `<img class="ej-img" src="${esc(e.imagen)}" alt="">` : `<span class="ej-img ph" aria-hidden="true">${PESA}</span>`;
    return `<div class="casilla"><button class="tile ${estado}" data-act="ir" data-i="${i}" aria-label="Ejercicio ${i + 1}, ${esc(e ? e.nombre : '')}, ${nombreEstado}">
      ${dentro}<span class="num-ej">${i + 1}</span>${real === 'hecho' ? `<span class="visto">${CHECK_MINI}</span>` : ''}</button>
      <span class="est ${estado}">${etiqueta}</span></div>`;
  }).join('');

  const descansoActivo = w.descansoFin && w.descansoFin > Date.now();
  const unidadesHtml = tp.unidades
    ? `<div class="chips"><span class="apagado chico">Medir en</span>${[['kg', 'kg'], ['placas', 'Placas']]
        .map(([u, t]) => `<button class="chip ${u === unidad ? 'on' : ''}" data-act="unidad" data-u="${u}" aria-pressed="${u === unidad}">${t}</button>`).join('')}</div>`
    : '';
  const cabPeso = tp.unidades && unidad === 'placas' ? 'Placa' : tp.cabecera;
  const sug = sugerencia(ant, ex);
  const marca = (w.marcas || {})[ex.id] ?? (ant.find((s) => s.marca) || {}).marca ?? '';
  const marcaHtml = tp.unidades
    ? `<label class="campo">Marca de la máquina (opcional)<input id="marca" type="text" list="marcas" maxlength="30" value="${esc(marca)}" placeholder="Ej. Technogym" autocomplete="off"></label><datalist id="marcas">${MARCAS.map((m) => `<option value="${m}">`).join('')}</datalist>`
    : '';
  const destello = S.destello;
  S.destello = null;

  pintar(`<main class="pantalla entreno">
    <header class="cab">
      <div><a class="atras" href="#/">‹ ${esc(nombreEntreno)}</a><h1>${esc(ex.nombre)}</h1></div>
      <div class="tiempo"><small>Tiempo</small><b id="tiempo">00:00</b><br><button class="enlace" data-act="terminar">Terminar</button></div>
    </header>
    <p class="pista">‹ Desliza para cambiar de ejercicio ›</p>
    ${nota ? `<div class="nota"><b>Para la próxima vez:</b> ${esc(nota)}</div>` : ''}
    <div class="fila-ej">
      ${img(ex, 56)}
      <div class="txt"><span class="etiqueta">${esc(ex.equipo)}</span><div class="apagado chico">${esc(tp.nota)}</div></div>
      <a class="btn mini" href="#/biblioteca/cambiar">Alternativas</a>
    </div>
    ${sug ? `<div class="sugerencia"><b>Sugerencia de hoy: ${esc(sug.texto)}</b><small>${esc(sug.motivo)}</small></div>` : ''}
    ${ex.consejo ? `<div class="nota"><b>Consejo:</b> ${esc(ex.consejo)}</div>` : ''}
    ${unidadesHtml}${marcaHtml}
    <div class="tabla">
      <div class="cab-t"><span>Serie</span><span>Anterior</span><span>${esc(cabPeso)}</span><span>${tp.reps}</span><span></span></div>
      ${filas}
      <button class="mas-serie" data-act="masSerie">+ Añadir serie</button>
    </div>
    <div class="descanso" id="descanso"${descansoActivo ? '' : ' hidden'}>
      <span>Descanso</span><b id="desc">${descansoActivo ? mmss((w.descansoFin - Date.now()) / 1000) : '00:00'}</b><span class="sep"></span>
      <button class="borde" data-act="mas30">+30 s</button><button data-act="saltar">Saltar</button>
    </div>
    ${privacidad()}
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
  const caja = $('tiles');
  const actual = caja && caja.querySelector('.tile.ahora');
  if (caja && actual) caja.scrollLeft = actual.parentElement.offsetLeft - caja.clientWidth / 2 + 24;
}

function arrancarTemporizador() {
  clearInterval(S.temporizador);
  const refrescar = () => {
    const w = S.wActual;
    if (!w) return;
    const $t = $('tiempo');
    if ($t) $t.textContent = tiempo((Date.now() - new Date(w.inicio).getTime()) / 1000);
    if (w.descansoFin) {
      const resta = (w.descansoFin - Date.now()) / 1000;
      if (resta <= 0) {
        w.descansoFin = null;
        DB.put('workouts', w);
        const $b = $('descanso');
        if ($b) $b.hidden = true;
        pingDescanso();
        toast('Descanso terminado');
      } else {
        const $d = $('desc');
        if ($d) $d.textContent = mmss(resta);
      }
    }
  };
  refrescar();
  S.temporizador = setInterval(refrescar, 500);
}

// ---- Biblioteca -----------------------------------------------------------------
const gruposEnOrden = () => [...new Set(S.ejercicios.map((e) => e.grupo))];
let ultimas = new Map();

function htmlBiblioteca() {
  const q = norm(S.filtro.q.trim());
  const w = S.wActual;
  const actual = w ? S.porId.get(w.ejercicios[w.idx]) : null;
  let lista = S.ejercicios.filter((e) => (!S.filtro.g || e.grupo === S.filtro.g)
    && (!q || coincide(`${e.nombre} ${e.grupo} ${e.equipo}`, q)));
  const ordenGrupos = gruposEnOrden();
  lista.sort((a, b) => ordenGrupos.indexOf(a.grupo) - ordenGrupos.indexOf(b.grupo) || a.nombre.localeCompare(b.nombre, 'es'));
  if (S.modoBib === 'cambiar' && actual) lista = ordenarAlternativas(lista.filter((e) => e.id !== actual.id), actual);
  const chips = `<button class="chip ${!S.filtro.g ? 'on' : ''}" data-act="grupo" data-g="">Todos</button>${gruposEnOrden()
    .map((g) => `<button class="chip ${S.filtro.g === g ? 'on' : ''}" data-act="grupo" data-g="${esc(g)}">${esc(g)}</button>`).join('')}`;
  const items = lista.length
    ? lista.map((e) => {
        const u = ultimas.get(e.id);
        return `<button class="item-ej" data-act="elegir" data-id="${e.id}">${img(e, 56)}<span class="txt"><b>${esc(e.nombre)}</b>
          <small>${esc(e.equipo)} · ${esc(e.grupo)}${e.personalizado ? ' · mío' : ''}${u ? ` · última vez: ${esc(u)}` : ''}</small></span></button>`;
      }).join('')
    : '<p class="apagado">No hay ejercicios con ese filtro. ¿No está? Toca “+ Crear” arriba y añádelo.</p>';
  return { chips, items };
}

async function biblioteca(modo) {
  S.modoBib = ['cambiar', 'ver', 'rutina'].includes(modo) ? modo : 'anadir';
  let w = null;
  if (S.modoBib === 'anadir' || S.modoBib === 'cambiar') {
    w = await entrenoEnCurso();
    if (!w) return ir('#/');
  }
  S.wActual = w;
  if (S.modoBib === 'rutina' && !S.borrador) return ir('#/');
  ultimas = await ultimasSeries();
  S.filtro.q = '';
  const actual = w ? S.porId.get(w.ejercicios[w.idx]) : null;
  S.filtro.g = S.modoBib === 'cambiar' && actual ? actual.grupo : null;
  const { chips, items } = htmlBiblioteca();
  const titulos = { anadir: 'Añadir ejercicio', cambiar: 'Alternativas', ver: 'Biblioteca', rutina: 'Añadir a la rutina' };
  const atras = { anadir: '#/entreno', cambiar: '#/entreno', ver: '#/', rutina: `#/rutina/${S.borrador ? S.borrador.clave : 'nueva'}` }[S.modoBib];
  pintar(`<main class="pantalla">
    <header class="cab"><div><a class="atras" href="${atras}">‹ Volver</a><h1>${titulos[S.modoBib]}</h1></div><button class="btn mini" data-act="crearEjercicio">+ Crear</button></header>
    ${S.modoBib === 'cambiar' && actual ? `<div class="nota">Mismo músculo que <b>${esc(actual.nombre)}</b>. Los de otro equipo salen primero. Al elegir, te preguntaremos si lo guardas en tu rutina o solo hoy.</div>` : ''}
    <input id="bib-q" class="buscar" type="search" placeholder="Buscar ejercicio" aria-label="Buscar ejercicio" autocomplete="off">
    <div class="chips" id="bib-chips">${chips}</div>
    <div id="bib-lista">${items}</div>
  </main>`);
}

function refrescarBiblioteca() {
  const { chips, items } = htmlBiblioteca();
  const c = $('bib-chips');
  const l = $('bib-lista');
  if (c) c.innerHTML = chips;
  if (l) l.innerHTML = items;
}

// ---- Terminar entreno --------------------------------------------------------
function leerForm() {
  if (!S.form) return;
  const valor = (id) => { const e = $(id); return e ? e.value : undefined; };
  const t = valor('f-titulo'); if (t !== undefined) S.form.titulo = t;
  const n = valor('f-notas'); if (n !== undefined) S.form.notas = n;
  const p = valor('f-proxima'); if (p !== undefined) S.form.proxima = p;
  const c = $('f-rutina'); if (c) S.form.comoRutina = !!c.checked;
}

async function terminar() {
  const w = await entrenoEnCurso();
  if (!w) return ir('#/');
  S.wActual = w;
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
    const e = S.porId.get(s.exercise_id);
    if (e) cuenta[e.grupo] = (cuenta[e.grupo] || 0) + 1;
  }
  const sugerido = Object.entries(cuenta).sort((a, b) => b[1] - a[1]).slice(0, 2).map((x) => x[0]).join(' y ');
  const nEj = new Set(sets.map((s) => s.exercise_id)).size;
  if (S.formW !== w.id || !S.form) {
    S.formW = w.id;
    S.form = { sensacion: w.sensacion ?? null, molestias: w.molestias || 'ninguna', titulo: w.titulo || sugerido, notas: w.notas || '', proxima: w.nota_proxima || '', comoRutina: false };
  }
  const f = S.form;
  const medios = await DB.porIndice('media', 'workout', w.id);
  const miniaturas = medios.map((m) => {
    const u = urlDe(m.blob);
    const dentro = m.tipo === 'video'
      ? `<video src="${u}#t=0.1" preload="metadata" muted playsinline></video>`
      : `<img src="${u}" alt="Foto del entreno">`;
    return `<div class="miniatura">${dentro}<button class="x" data-act="borrarMedia" data-id="${m.id}" aria-label="Quitar ${m.tipo === 'video' ? 'vídeo' : 'foto'}">×</button></div>`;
  }).join('');
  pintar(`<main class="pantalla">
    <header class="cab"><div><a class="atras" href="#/entreno">‹ Volver</a><h1>Entreno terminado</h1></div></header>
    <p class="apagado">${mins} min · ${nEj} ejercicio${nEj === 1 ? '' : 's'} · ${sets.length} serie${sets.length === 1 ? '' : 's'}</p>
    <label class="campo">Día<input id="f-titulo" type="text" value="${esc(f.titulo)}" maxlength="60" autocomplete="off"></label>
    <div class="grupo-etiqueta">Sensaciones</div>
    <div class="chips">${SENSACIONES.map((t, i) => `<button class="chip ${f.sensacion === i + 1 ? 'on' : ''}" data-act="sens" data-v="${i + 1}" aria-pressed="${f.sensacion === i + 1}">${t}</button>`).join('')}</div>
    <div class="grupo-etiqueta">Molestias o dolor</div>
    <div class="chips">${MOLESTIAS.map(([k, t]) => `<button class="chip ${f.molestias === k ? 'on' : ''}" data-act="molest" data-v="${k}" aria-pressed="${f.molestias === k}">${t}</button>`).join('')}</div>
    <label class="campo">Algo a tener en cuenta<textarea id="f-notas" maxlength="500" placeholder="Ej. molestia en el hombro izquierdo, dormí poco…">${esc(f.notas)}</textarea></label>
    <label class="campo">Para la próxima vez<textarea id="f-proxima" maxlength="300" placeholder="Ej. subir a 26 kg en el press">${esc(f.proxima)}</textarea></label>
    <div class="grupo-etiqueta">Fotos y vídeos del día <span class="apagado">· solo en tu móvil</span></div>
    <div class="miniaturas">${miniaturas}<button class="miniatura mas" data-act="anadirMedia" aria-label="Añadir foto o vídeo">+</button></div>
    <input id="media-in" type="file" accept="image/*,video/*" multiple hidden>
    ${w.routine_id ? '' : `<label class="check"><input type="checkbox" id="f-rutina"${f.comoRutina ? ' checked' : ''}> Guardar estos ejercicios como rutina nueva</label>`}
    <div style="margin-top:16px"><button class="btn negro" data-act="guardarEntreno">Guardar entreno</button><a class="btn" href="#/entreno">Seguir entrenando</a>
      <button class="btn peligro" data-act="descartarConfirmado">Descartar entreno (no se guarda)</button>
      <p class="apagado chico" style="margin-top:6px">Descartar borra este entreno y sus series: no queda nada en el cuaderno.</p></div>
  </main>`);
}

// ---- Editor de rutinas ----------------------------------------------------------
function leerNombreRutina() {
  const e = $('r-nombre');
  if (e && S.borrador) S.borrador.nombre = e.value;
}

async function rutina(arg) {
  const clave = arg || 'nueva';
  if (!S.borrador || S.borrador.clave !== clave) {
    if (clave === 'nueva') {
      S.borrador = { clave, id: null, nombre: '', ejercicios: [] };
    } else {
      const r = await DB.get('routines', Number(clave));
      if (!r) return ir('#/');
      S.borrador = { clave, id: r.id, nombre: r.nombre, ejercicios: [...r.ejercicios] };
    }
  }
  const b = S.borrador;
  const filas = b.ejercicios.map((id, i) => {
    const e = S.porId.get(id);
    if (!e) return '';
    return `<div class="item-ej" style="cursor:default">${img(e, 48)}<span class="txt"><b>${esc(e.nombre)}</b><small>${esc(e.equipo)} · ${esc(e.grupo)}</small></span>
      <span class="acc"><button class="icono" data-act="rutinaSubir" data-i="${i}" aria-label="Subir"${i === 0 ? ' disabled' : ''}>↑</button>
      <button class="icono" data-act="rutinaBajar" data-i="${i}" aria-label="Bajar"${i === b.ejercicios.length - 1 ? ' disabled' : ''}>↓</button>
      <button class="icono" data-act="rutinaQuitar" data-i="${i}" aria-label="Quitar de la rutina">×</button></span></div>`;
  }).join('');
  pintar(`<main class="pantalla">
    <header class="cab"><div><button class="atras enlace" data-act="rutinaCancelar" style="padding:0">‹ Volver</button><h1>${b.id ? 'Editar rutina' : 'Nueva rutina'}</h1></div></header>
    <label class="campo">Nombre<input id="r-nombre" type="text" value="${esc(b.nombre)}" maxlength="40" placeholder="Ej. Pecho y tríceps" autocomplete="off"></label>
    <h3>Ejercicios</h3>
    ${filas || '<p class="apagado">Aún no hay ejercicios.</p>'}
    <button class="btn" style="margin-top:12px" data-act="rutinaAnadir">+ Añadir ejercicio</button>
    <div style="margin-top:20px"><button class="btn negro" data-act="rutinaGuardar">Guardar rutina</button>
    ${b.id ? '<button class="btn peligro" data-act="rutinaBorrar">Borrar rutina</button>' : ''}</div>
  </main>`);
}

// ---- Acciones --------------------------------------------------------------------
const acciones = {
  google() {
    toast('El inicio de sesión llegará en una versión próxima. Mientras, haz copia de seguridad en Mis datos.');
  },

  async ahoraNo() {
    await setMeta('aviso_cuenta_hasta', Date.now() + SIETE_DIAS);
    await inicio();
  },

  async empezar() {
    const en = await entrenoEnCurso();
    if (en && en.routine_id) {
      toast('Ya tienes una rutina en curso. Termínala o descártala primero.');
      return ir('#/entreno');
    }
    if (!en) await nuevoEntreno();
    ir('#/entreno');
  },

  async empezarRutina(el) {
    const r = await DB.get('routines', Number(el.dataset.id));
    if (!r) return toast('No encuentro esa rutina');
    const en = await entrenoEnCurso();
    if (en) {
      toast('Ya tienes un entreno en curso. Termínalo o descártalo primero.');
      return ir('#/entreno');
    }
    await nuevoEntreno(r.id, r.ejercicios.filter((id) => S.porId.has(id)));
    ir('#/entreno');
  },

  async serie(el) {
    const w = S.wActual;
    const ex = S.porId.get(w.ejercicios[w.idx]);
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
      ping(); // sonido y vibración al guardar la serie
      const campoMarca = tp.unidades ? $('marca') : null;
      const marca = campoMarca ? (campoMarca.value || '').trim() : '';
      if (marca) w.marcas = { ...(w.marcas || {}), [ex.id]: marca };
      await DB.add('sets', {
        workout_id: w.id, exercise_id: ex.id, num_serie: n, peso, reps,
        unidad: (w.unidades || {})[ex.id] || 'kg', sustituye_a: (w.sustituciones || {})[ex.id] ?? null,
        marca: marca || null, fecha: new Date().toISOString(),
      });
      w.descansoFin = Date.now() + (w.descanso || 90) * 1000;
      if (w.borr && w.borr[ex.id]) delete w.borr[ex.id][n]; // lo escrito en esa fila ya está guardado
      await DB.put('workouts', w);
      S.destello = n;
      toast(`Serie ${n} guardada`, 1400);
    }
    await entreno();
  },

  async masSerie() {
    const w = S.wActual;
    const ex = S.porId.get(w.ejercicios[w.idx]);
    w.filas = { ...(w.filas || {}), [ex.id]: S.filasVisibles + 1 };
    await DB.put('workouts', w);
    await entreno();
  },

  async borrarSerie(el) {
    const w = S.wActual;
    const ex = S.porId.get(w.ejercicios[w.idx]);
    const n = Number(el.dataset.n);
    const filas = (w.filas || {})[ex.id] ?? S.filasVisibles;
    if (filas <= 1) return toast('Tiene que quedar al menos una serie');
    const delEjercicio = (await DB.porIndice('sets', 'workout', w.id)).filter((x) => x.exercise_id === ex.id);
    const { borrar, cambiar } = renumerarTrasBorrar(delEjercicio, n);
    for (const id of borrar) await DB.del('sets', id);
    for (const c of cambiar) await DB.put('sets', { ...delEjercicio.find((x) => x.id === c.id), num_serie: c.num_serie });
    w.filas = { ...(w.filas || {}), [ex.id]: filas - 1 };
    w.borr = { ...(w.borr || {}), [ex.id]: desplazarBorrador((w.borr || {})[ex.id], n) };
    await DB.put('workouts', w);
    toast(`Serie ${n} borrada`, 1400);
    await entreno();
  },

  async unidad(el) {
    const w = S.wActual;
    const ex = S.porId.get(w.ejercicios[w.idx]);
    w.unidades = { ...(w.unidades || {}), [ex.id]: el.dataset.u };
    await DB.put('workouts', w);
    await entreno();
  },

  async mas30() {
    const w = S.wActual;
    w.descansoFin = Math.max(w.descansoFin || 0, Date.now()) + 30000;
    await DB.put('workouts', w);
    await entreno();
  },

  async saltar() {
    const w = S.wActual;
    w.descansoFin = null;
    await DB.put('workouts', w);
    await entreno();
  },

  async ir(el) {
    S.wActual.idx = Number(el.dataset.i);
    await DB.put('workouts', S.wActual);
    await entreno();
  },

  async prev() {
    if (S.wActual.idx > 0) { S.wActual.idx -= 1; await DB.put('workouts', S.wActual); }
    await entreno();
  },

  async next() {
    if (S.wActual.idx < S.wActual.ejercicios.length - 1) { S.wActual.idx += 1; await DB.put('workouts', S.wActual); }
    await entreno();
  },

  terminar() {
    ir('#/terminar');
  },

  grupo(el) {
    S.filtro.g = el.dataset.g || null;
    refrescarBiblioteca();
  },

  async crearEjercicio() {
    const grupos = gruposEnOrden();
    const r = await modal({
      titulo: 'Crear ejercicio',
      contenido: `<label class="campo">Nombre<input type="text" name="nombre" maxlength="60" autocomplete="off"></label>
        <label class="campo">Grupo muscular<select name="grupo">${grupos.map((g) => `<option>${esc(g)}</option>`).join('')}</select></label>
        <label class="campo">Equipo<select name="equipo">${EQUIPOS.map((e) => `<option>${esc(e)}</option>`).join('')}</select></label>
        <label class="campo">Consejo (opcional)<textarea name="consejo" maxlength="200"></textarea></label>`,
      botones: [{ texto: 'Cancelar', valor: 'no' }, { texto: 'Crear', valor: 'si', clase: 'negro' }],
    });
    if (!r || r.valor !== 'si') return;
    const nombre = (r.valores.nombre || '').trim();
    if (!nombre) return toast('Escribe un nombre');
    if (S.ejercicios.some((e) => norm(e.nombre) === norm(nombre))) return toast('Ya existe un ejercicio con ese nombre');
    await DB.add('exercises', {
      nombre, grupo: r.valores.grupo, equipo: r.valores.equipo, consejo: (r.valores.consejo || '').trim(), imagen: null, personalizado: true,
    });
    await cargarEjercicios();
    toast('Ejercicio creado');
    refrescarBiblioteca();
  },

  async elegir(el) {
    const id = Number(el.dataset.id);
    const e = S.porId.get(id);
    if (!e) return;

    if (S.modoBib === 'ver') {
      const r = await modal({
        titulo: e.nombre,
        contenido: `<div class="img-grande">${img(e, 200)}</div><p class="apagado">${esc(e.equipo)} · ${esc(e.grupo)}</p>${e.consejo ? `<div class="nota"><b>Consejo:</b> ${esc(e.consejo)}</div>` : ''}`,
        botones: [{ texto: 'Cerrar', valor: 'cerrar' }, { texto: 'Ver cuaderno', valor: 'cuaderno', clase: 'negro' }],
      });
      if (r && r.valor === 'cuaderno') ir(`#/ejercicio/${id}`);
      return;
    }

    if (S.modoBib === 'rutina') {
      if (!S.borrador.ejercicios.includes(id)) S.borrador.ejercicios.push(id);
      else toast('Ya está en la rutina');
      return ir(`#/rutina/${S.borrador.clave}`);
    }

    const w = S.wActual;
    const ya = w.ejercicios.indexOf(id);
    if (ya >= 0) {
      w.idx = ya;
      toast('Ese ejercicio ya estaba en el entreno');
    } else if (S.modoBib === 'cambiar') {
      const actualId = w.ejercicios[w.idx];
      const tieneSeries = (await DB.porIndice('sets', 'workout', w.id)).some((s) => s.exercise_id === actualId);
      if (tieneSeries) {
        w.ejercicios.splice(w.idx + 1, 0, id);
        w.idx += 1;
        toast('Ya tenías series en el anterior: añadí este a continuación');
      } else {
        let enRutina = false;
        // Si ya habías cambiado este ejercicio "solo por hoy", el de la rutina sigue siendo el original.
        const original = (w.sustituciones || {})[actualId] ?? actualId;
        if (w.routine_id) {
          const actual = S.porId.get(actualId);
          const r = await modal({
            titulo: '¿Dónde quieres guardar este cambio?',
            contenido: `<p>${esc(actual ? actual.nombre : '')} → <b>${esc(e.nombre)}</b></p>`,
            botones: [{ texto: 'Solo para hoy', valor: 'hoy' }, { texto: 'Guardar en mi rutina', valor: 'rutina', clase: 'negro' }],
          });
          if (!r) return; // cerrado tocando fuera: no se cambia nada
          enRutina = r.valor === 'rutina';
          if (enRutina) {
            const ru = await DB.get('routines', w.routine_id);
            if (ru) {
              ru.ejercicios = ru.ejercicios.map((x) => (x === original ? id : x));
              await DB.put('routines', ru);
            }
          }
        }
        w.ejercicios[w.idx] = id;
        const sustituciones = { ...(w.sustituciones || {}) };
        delete sustituciones[actualId];
        if (w.routine_id && !enRutina) sustituciones[id] = original;
        w.sustituciones = sustituciones;
      }
    } else {
      w.ejercicios.push(id);
      w.idx = w.ejercicios.length - 1;
    }
    await DB.put('workouts', w);
    ir('#/entreno');
  },

  sens(el) {
    leerForm();
    S.form.sensacion = Number(el.dataset.v);
    document.querySelectorAll('[data-act="sens"]').forEach((b) => {
      const on = Number(b.dataset.v) === S.form.sensacion;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  },

  molest(el) {
    leerForm();
    S.form.molestias = el.dataset.v;
    document.querySelectorAll('[data-act="molest"]').forEach((b) => {
      const on = b.dataset.v === S.form.molestias;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  },

  anadirMedia() {
    $('media-in').click();
  },

  async borrarMedia(el) {
    leerForm();
    await DB.del('media', Number(el.dataset.id));
    await terminar();
  },

  async guardarEntreno() {
    const w = await entrenoEnCurso();
    if (!w) return ir('#/');
    leerForm();
    const f = S.form;
    const limpio = (t) => (t || '').trim() || null;
    const sets = await DB.porIndice('sets', 'workout', w.id);
    Object.assign(w, {
      fin: new Date().toISOString(), titulo: limpio(f.titulo), sensacion: f.sensacion, molestias: f.molestias,
      notas: limpio(f.notas), nota_proxima: limpio(f.proxima), descansoFin: null,
    });
    if (f.comoRutina && !w.routine_id) {
      const conSeries = new Set(sets.map((s) => s.exercise_id));
      const ids = w.ejercicios.filter((id) => conSeries.has(id));
      w.routine_id = await DB.add('routines', { nombre: w.titulo || 'Mi rutina', ejercicios: ids, creada: new Date().toISOString() });
    }
    await DB.put('workouts', w);
    S.wActual = null; S.form = null; S.formW = null;
    toast(f.comoRutina ? 'Entreno y rutina guardados' : 'Entreno guardado');
    ir('#/cuaderno');
  },

  async descartarConfirmado() {
    const w = await entrenoEnCurso();
    if (!w) return ir('#/');
    const n = (await DB.porIndice('sets', 'workout', w.id)).length;
    if (!confirm(`¿Descartar este entreno? Se borrarán sus ${n} series y no se guardará nada.`)) return;
    await DB.borrarEntreno(w.id);
    S.wActual = null; S.form = null; S.formW = null;
    toast('Entreno descartado');
    ir('#/');
  },

  async descartar() {
    const w = await entrenoEnCurso();
    if (w) await DB.borrarEntreno(w.id);
    S.wActual = null; S.form = null; S.formW = null;
    ir('#/');
  },

  async rutinaAnadir() {
    leerNombreRutina();
    ir('#/biblioteca/rutina');
  },

  async rutinaSubir(el) {
    leerNombreRutina();
    const i = Number(el.dataset.i);
    const l = S.borrador.ejercicios;
    if (i > 0) [l[i - 1], l[i]] = [l[i], l[i - 1]];
    await rutina(S.borrador.clave);
  },

  async rutinaBajar(el) {
    leerNombreRutina();
    const i = Number(el.dataset.i);
    const l = S.borrador.ejercicios;
    if (i < l.length - 1) [l[i + 1], l[i]] = [l[i], l[i + 1]];
    await rutina(S.borrador.clave);
  },

  async rutinaQuitar(el) {
    leerNombreRutina();
    S.borrador.ejercicios.splice(Number(el.dataset.i), 1);
    await rutina(S.borrador.clave);
  },

  async rutinaGuardar() {
    leerNombreRutina();
    const b = S.borrador;
    const nombre = (b.nombre || '').trim();
    if (!nombre) return toast('Ponle un nombre a la rutina');
    if (!b.ejercicios.length) return toast('Añade al menos un ejercicio');
    const datos = { nombre, ejercicios: b.ejercicios.filter((id) => S.porId.has(id)) };
    if (b.id) {
      const previa = await DB.get('routines', b.id);
      await DB.put('routines', { ...previa, ...datos, id: b.id });
    } else {
      await DB.add('routines', { ...datos, creada: new Date().toISOString() });
    }
    S.borrador = null;
    toast('Rutina guardada');
    ir('#/');
  },

  async rutinaBorrar() {
    if (!confirm('¿Borrar esta rutina? Los entrenos que ya hiciste se conservan.')) return;
    await DB.del('routines', S.borrador.id);
    S.borrador = null;
    toast('Rutina borrada');
    ir('#/');
  },

  rutinaCancelar() {
    S.borrador = null;
    ir('#/');
  },
};

const cambios = {
  async marca(ev) {
    const w = await entrenoEnCurso();
    const ex = w && S.porId.get(w.ejercicios[w.idx]);
    if (!ex) return;
    w.marcas = { ...(w.marcas || {}), [ex.id]: ev.target.value.trim() };
    await DB.put('workouts', w);
  },

  async 'media-in'(ev) {
    const archivos = Array.from(ev.target.files || []); // copiar antes de cualquier await
    const w = await entrenoEnCurso();
    if (!w || !archivos.length) return;
    leerForm();
    let guardados = 0;
    for (const f of archivos) {
      let blob;
      let tipo;
      if (f.type.startsWith('image/')) {
        blob = await comprimirImagen(f);
        tipo = 'foto';
      } else if (f.type.startsWith('video/')) {
        if (f.size > TAM_MAX_VIDEO) { toast('Ese vídeo pesa más de 200 MB: no lo guardo.'); continue; }
        blob = f;
        tipo = 'video';
      } else {
        toast('Solo se pueden añadir fotos y vídeos.');
        continue;
      }
      await DB.add('media', { workout_id: w.id, tipo, blob, nombre: f.name, fecha: new Date().toISOString() });
      guardados += 1;
    }
    if (guardados) toast(guardados === 1 ? 'Archivo añadido' : `${guardados} archivos añadidos`);
    await terminar();
  },
};

/** Guarda lo que escribes en una fila aún sin confirmar, para que no se pierda al guardar otra serie. */
export function registrarEscritura(campo) {
  const w = S.wActual;
  if (!w || !campo.closest || !campo.dataset || !campo.dataset.campo) return;
  const fila = campo.closest('.fila');
  const ex = S.porId.get(w.ejercicios[w.idx]);
  if (!fila || !ex) return;
  const n = Number(fila.dataset.n);
  w.borr = w.borr || {};
  w.borr[ex.id] = w.borr[ex.id] || {};
  w.borr[ex.id][n] = { ...(w.borr[ex.id][n] || {}), [campo.dataset.campo]: campo.value };
}

export function persistirBorrador() {
  return S.wActual ? DB.put('workouts', S.wActual) : undefined;
}

/**
 * Gesto de arrastre en la pantalla de series:
 * - izquierda sobre una serie (también sobre sus cuadros de peso y repeticiones): enseña el botón rojo de borrar; derecha: lo esconde.
 * - izquierda/derecha en el resto de la pantalla: siguiente / anterior ejercicio.
 */
export async function procesarGesto({ x0, y0, x1, y1, objetivo }) {
  if (!location.hash.startsWith('#/entreno')) return false;
  const dir = clasificarGesto(x1 - x0, y1 - y0, x0);
  if (!dir) return false;
  const cerca = (sel) => (objetivo && objetivo.closest ? objetivo.closest(sel) : null);
  if (cerca('.tiles, textarea, select, #modal, .drawer')) return false;
  const fila = cerca('.fila-wrap');
  if (cerca('input') && !fila) return false; // un cuadro de texto suelto: no es un gesto
  const abiertas = document.querySelectorAll('.fila-wrap.abierta');
  if (dir === 'izquierda' && fila) {
    abiertas.forEach((f) => f.classList.remove('abierta'));
    fila.classList.add('abierta');
    return true;
  }
  if (dir === 'derecha' && abiertas.length) {
    abiertas.forEach((f) => f.classList.remove('abierta'));
    return true;
  }
  const w = S.wActual;
  if (!w) return false;
  const nuevo = w.idx + (dir === 'izquierda' ? 1 : -1);
  if (nuevo < 0 || nuevo >= w.ejercicios.length) return false;
  w.idx = nuevo;
  await DB.put('workouts', w);
  await entreno();
  return true;
}

export const rutas = { inicio, entreno, biblioteca, terminar, rutina };
export { acciones, cambios, refrescarBiblioteca };
