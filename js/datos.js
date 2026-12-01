// Cuaderno (entrenos, ejercicios, comparar) y Mis datos (resumen + desplegable de configuración).
import * as DB from './db.js';
import { EJERCICIOS, RENOMBRES } from './ejercicios.js';
import {
  S, $, esc, APP, VERSION, toast, pintar, ir, urlDe, meta, setMeta, cargarEjercicios, anteriorDe, tabbar,
  privacidad, modal, entregarArchivo, PESA,
} from './estado.js';
import {
  SENSACIONES, fmtNum, parseNum, fmtFecha, fmtFechaLarga, fmtPct, mejorRM, pct, edad, hace,
  sesionesDeEjercicio, cambioSesion, recomendacion, filtrarPorRango, puntosGrafica,
  PERIODOS, rangoPeriodo, resumenPeriodo, compararPeriodos, mejoraPeriodo,
} from './logic.js';
import { cifrar, descifrar, comprimirImagen } from './fotos.js';
import { crearPDF, informeBloques } from './pdf.js';
import * as sonido from './sonido.js';

const MENU_ICONO = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
const TIPOS_MEDIDA = [['Peso', 'kg'], ['Cintura', 'cm'], ['Pecho', 'cm'], ['Brazo', 'cm'], ['Muslo', 'cm']];
const OBJETIVOS = ['Ganar músculo', 'Ganar fuerza', 'Perder grasa', 'Salud y bienestar'];
const RANGOS = [['semana', 'Semana'], ['mes', 'Mes'], ['3meses', '3 meses'], ['todo', 'Todo']];

function insignia(cambio) {
  if (cambio === null || cambio === undefined) return '<span class="apagado chico">Primera vez</span>';
  if (Math.abs(cambio) < 0.05) return '<span class="apagado chico">= igual</span>';
  return cambio > 0 ? `<span class="sube">▲ ${fmtPct(cambio)}</span>` : `<span class="baja">▼ ${fmtPct(cambio)}</span>`;
}

const textoSeries = (lista) => lista
  .map((s) => (s.peso ? `${fmtNum(s.peso)}${s.unidad === 'placas' ? ' pl' : ''} × ${s.reps}` : `${s.reps}`)).join(' · ');

const porIdDe = (entrenos) => new Map(entrenos.map((w) => [w.id, w]));

// ---- Cuaderno ------------------------------------------------------------------
const AYUDA_CUADERNO = {
  entrenos: 'Cada día que entrenaste: lo que hiciste, cómo te sentiste y tus notas.',
  ejercicios: 'Cómo evoluciona cada ejercicio: pesos, repeticiones y gráfica.',
  comparar: 'Compara dos periodos: ¿vas mejor que la semana pasada?',
};

function subtabs(activa) {
  const t = [['entrenos', '#/cuaderno', 'Entrenos'], ['ejercicios', '#/cuaderno/ejercicios', 'Ejercicios'], ['comparar', '#/cuaderno/comparar', 'Comparar']];
  return `<div class="subtabs">${t.map(([k, h, n]) => `<a href="${h}" class="${k === activa ? 'on' : ''}">${n}</a>`).join('')}</div>
    <p class="apagado chico ayuda">${AYUDA_CUADERNO[activa]}</p>`;
}

async function cuaderno(arg) {
  S.wActual = null;
  const pestana = ['ejercicios', 'comparar'].includes(arg) ? arg : 'entrenos';
  const [entrenos, sets, medios] = await Promise.all([DB.getAll('workouts'), DB.getAll('sets'), DB.getAll('media')]);
  const porId = porIdDe(entrenos);
  const hechos = entrenos.filter((w) => w.fin).sort((a, b) => (a.inicio < b.inicio ? 1 : -1));
  let cuerpo;
  if (pestana === 'entrenos') {
    const nSeries = new Map();
    for (const s of sets) nSeries.set(s.workout_id, (nSeries.get(s.workout_id) || 0) + 1);
    const nMedios = new Map();
    for (const m of medios) nMedios.set(m.workout_id, (nMedios.get(m.workout_id) || 0) + 1);
    cuerpo = hechos.length
      ? `<div class="lista">${hechos.map((w) => {
          const n = nSeries.get(w.id) || 0;
          const partes = [fmtFecha(w.inicio), `${n} serie${n === 1 ? '' : 's'}`];
          if (w.sensacion) partes.push(SENSACIONES[w.sensacion - 1]);
          if (w.molestias && w.molestias !== 'ninguna') partes.push(`molestias ${w.molestias}`);
          if (nMedios.get(w.id)) partes.push(`${nMedios.get(w.id)} foto/vídeo`);
          return `<a href="#/entrada/${w.id}"><b>${esc(w.titulo || 'Entreno')}</b><small>${esc(partes.join(' · '))}</small></a>`;
        }).join('')}</div>`
      : '<p class="apagado" style="margin-top:12px">Aún no tienes entrenos guardados. Cuando termines uno, aparecerá aquí.</p>';
  } else if (pestana === 'ejercicios') {
    const porEj = new Map();
    for (const s of sets) {
      if (!porEj.has(s.exercise_id)) porEj.set(s.exercise_id, []);
      porEj.get(s.exercise_id).push(s);
    }
    const filas = [];
    for (const [id, lista] of porEj) {
      const ses = sesionesDeEjercicio(lista, porId);
      const e = S.porId.get(id);
      if (ses.length && e) filas.push({ e, n: ses.length, ultima: ses[ses.length - 1].inicio });
    }
    filas.sort((a, b) => (a.ultima < b.ultima ? 1 : -1));
    cuerpo = filas.length
      ? `<div class="lista">${filas.map((f) => `<a href="#/ejercicio/${f.e.id}"><b>${esc(f.e.nombre)}</b>
          <small>${esc(f.e.grupo)} · ${f.n} sesión${f.n === 1 ? '' : 'es'} · ${hace(f.ultima)}</small></a>`).join('')}</div>`
      : '<p class="apagado" style="margin-top:12px">Aún no hay ejercicios con historial. Termina un entreno y aparecerán aquí.</p>';
  } else {
    cuerpo = compararHtml(sets, porId);
  }
  pintar(`<main class="pantalla">
    <header class="cab"><h1>Cuaderno</h1></header>
    ${subtabs(pestana)}
    ${cuerpo}
  </main>${tabbar('cuaderno')}`);
}

function compararHtml(sets, porId) {
  const opciones = (sel) => PERIODOS.map(([k, t]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${t}</option>`).join('');
  const A = resumenPeriodo(sets, porId, rangoPeriodo(S.cmp.a));
  const B = resumenPeriodo(sets, porId, rangoPeriodo(S.cmp.b));
  const { filas, mediaRM } = compararPeriodos(A, B);
  const nombre = (k) => PERIODOS.find(([c]) => c === k)[1].toLowerCase();
  const lista = filas
    .map((f) => ({ ...f, e: S.porId.get(f.id) }))
    .filter((f) => f.e)
    .sort((x, y) => x.e.nombre.localeCompare(y.e.nombre, 'es'));
  const detalle = lista.map((f) => {
    let cuerpo;
    if (f.a && f.b) {
      cuerpo = `<div class="fila-dos"><span>Fuerza: <b>${fmtNum(f.a.rm)} kg</b> <span class="apagado chico">(antes ${fmtNum(f.b.rm)})</span></span>${insignia(f.cambioRM)}</div>
        <div class="fila-dos"><span>Volumen: <b>${fmtNum(f.a.volumen)} kg</b> <span class="apagado chico">(antes ${fmtNum(f.b.volumen)})</span></span>${f.cambioVol === null ? '' : insignia(f.cambioVol)}</div>`;
    } else if (f.a) {
      cuerpo = `<small>Solo ${nombre(S.cmp.a)}: ${fmtNum(f.a.rm)} kg de fuerza estimada</small>`;
    } else {
      cuerpo = `<small>Solo ${nombre(S.cmp.b)}: ${fmtNum(f.b.rm)} kg de fuerza estimada</small>`;
    }
    return `<div class="elem"><b>${esc(f.e.nombre)}</b>${cuerpo}</div>`;
  }).join('');
  return `<label class="campo">Periodo<select id="cmp-a">${opciones(S.cmp.a)}</select></label>
    <label class="campo">Comparar con<select id="cmp-b">${opciones(S.cmp.b)}</select></label>
    <div class="tarjeta">
      <div class="fila-dos"><span>Entrenos</span><span><b>${A.entrenos}</b> <span class="apagado chico">(antes ${B.entrenos})</span></span></div>
      <div class="fila-dos" style="margin-top:6px"><span>Fuerza media</span>${mediaRM === null ? '<span class="apagado chico">sin ejercicios en común</span>' : insignia(mediaRM)}</div>
    </div>
    ${detalle ? `<div class="lista">${detalle}</div>` : '<p class="apagado" style="margin-top:12px">No hay entrenos guardados en estos periodos.</p>'}`;
}

async function ejercicio(arg) {
  S.wActual = null;
  const id = Number(arg);
  const ex = S.porId.get(id);
  if (!ex) return ir('#/cuaderno/ejercicios');
  const [sets, entrenos] = await Promise.all([DB.porIndice('sets', 'exercise', id), DB.getAll('workouts')]);
  const sesiones = sesionesDeEjercicio(sets, porIdDe(entrenos));
  const atras = '<a class="atras" href="#/cuaderno/ejercicios">‹ Cuaderno</a>';
  if (!sesiones.length) {
    pintar(`<main class="pantalla"><header class="cab"><div>${atras}<h1>${esc(ex.nombre)}</h1></div></header>
      <p class="apagado">Aún no hay sesiones guardadas de este ejercicio.</p></main>${tabbar('cuaderno')}`);
    return;
  }
  const ult = sesiones.length - 1;
  const visibles = filtrarPorRango(sesiones, S.rango);
  const desde = visibles.length ? sesiones.indexOf(visibles[0]) : sesiones.length;
  let grafica = '<p class="apagado chico">Para ver la gráfica hacen falta al menos 2 sesiones en este periodo.</p>';
  if (visibles.length >= 2) {
    const pts = puntosGrafica(visibles.map((s) => s.rm));
    const ultimo = pts[pts.length - 1];
    grafica = `<svg viewBox="0 0 330 110" width="100%" height="110" role="img" aria-label="Fuerza estimada por sesión, de ${fmtFecha(visibles[0].inicio)} a ${fmtFecha(visibles[visibles.length - 1].inicio)}">
      <line x1="0" y1="109" x2="330" y2="109" stroke="#DDD7CA"/>
      <polyline points="${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}" fill="none" stroke="#1F6F4A" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="${ultimo[0].toFixed(1)}" cy="${ultimo[1].toFixed(1)}" r="5" fill="#1F6F4A"/></svg>
      <div class="ejes"><span>${fmtFecha(visibles[0].inicio)}</span><span>${fmtFecha(visibles[visibles.length - 1].inicio)}</span></div>`;
  }
  const reco = recomendacion(sesiones);
  let lista = '';
  for (let i = sesiones.length - 1; i >= desde; i--) {
    lista += `<div class="elem"><div class="fila-dos"><b>${fmtFecha(sesiones[i].inicio)}</b>${insignia(cambioSesion(sesiones, i))}</div><small>${esc(sesiones[i].detalle)}</small></div>`;
  }
  pintar(`<main class="pantalla">
    <header class="cab"><div>${atras}<h1>${esc(ex.nombre)}</h1></div></header>
    <div class="chips">${RANGOS.map(([k, t]) => `<button class="chip ${S.rango === k ? 'on' : ''}" data-act="rango" data-v="${k}" aria-pressed="${S.rango === k}">${t}</button>`).join('')}</div>
    <div class="tarjeta">
      <div class="fila-dos"><div><small class="apagado">Fuerza estimada</small><div class="grande">${fmtNum(sesiones[ult].rm)} kg</div></div>${insignia(cambioSesion(sesiones, ult))}</div>
      ${grafica}
    </div>
    ${reco ? `<div class="nota"><b>Recomendación:</b> ${esc(reco)}</div>` : ''}
    ${lista ? `<div class="lista">${lista}</div>` : '<p class="apagado" style="margin-top:12px">No hay sesiones en este periodo.</p>'}
    <p style="margin-top:12px"><a class="btn" href="#/cuaderno/comparar">Comparar con otra semana</a></p>
  </main>${tabbar('cuaderno')}`);
}

async function entrada(arg) {
  S.wActual = null;
  const id = Number(arg);
  const w = await DB.get('workouts', id);
  if (!w || !w.fin) return ir('#/cuaderno');
  const [todas, medios] = await Promise.all([DB.porIndice('sets', 'workout', id), DB.porIndice('media', 'workout', id)]);
  const sets = todas.sort((a, b) => a.id - b.id);
  const grupos = new Map();
  for (const s of sets) {
    if (!grupos.has(s.exercise_id)) grupos.set(s.exercise_id, []);
    grupos.get(s.exercise_id).push(s);
  }
  let bloques = '';
  for (const [exId, lista] of grupos) {
    lista.sort((a, b) => a.num_serie - b.num_serie);
    const e = S.porId.get(exId);
    const ant = await anteriorDe(exId, w);
    const cambio = ant.length ? pct(mejorRM(lista), mejorRM(ant)) : null;
    const marca = (lista.find((s) => s.marca) || {}).marca;
    bloques += `<div class="elem"><div class="fila-dos"><b>${esc(e ? e.nombre : 'Ejercicio')}</b>${insignia(cambio)}</div><small>${esc(textoSeries(lista))}${marca ? ` · ${esc(marca)}` : ''}</small></div>`;
  }
  const miniaturas = medios.map((m) => {
    const u = urlDe(m.blob);
    const dentro = m.tipo === 'video'
      ? `<video src="${u}#t=0.1" preload="metadata" muted playsinline></video><span class="play" aria-hidden="true">▶</span>`
      : `<img src="${u}" alt="Foto del entreno">`;
    return `<button class="miniatura" data-act="verMedia" data-id="${m.id}" aria-label="Abrir ${m.tipo === 'video' ? 'vídeo' : 'foto'}">${dentro}</button>`;
  }).join('');
  const mins = Math.max(1, Math.round((new Date(w.fin) - new Date(w.inicio)) / 60000));
  pintar(`<main class="pantalla">
    <header class="cab"><div><a class="atras" href="#/cuaderno">‹ Cuaderno</a><h1>${esc(w.titulo || 'Entreno')}</h1></div></header>
    <p class="apagado">${fmtFecha(w.inicio)} · ${mins} min${w.sensacion ? ` · ${SENSACIONES[w.sensacion - 1]}` : ''}${w.molestias && w.molestias !== 'ninguna' ? ` · molestias ${esc(w.molestias)}` : ''}</p>
    ${w.notas ? `<div class="tarjeta"><b>A tener en cuenta</b><br>${esc(w.notas)}</div>` : ''}
    ${w.nota_proxima ? `<div class="nota"><b>Para la próxima vez:</b> ${esc(w.nota_proxima)}</div>` : ''}
    <div class="lista">${bloques}</div>
    ${miniaturas ? `<h3>Fotos y vídeos</h3><div class="miniaturas">${miniaturas}</div>` : ''}
    <div style="margin-top:20px"><button class="btn peligro" data-act="borrarEntrada" data-id="${w.id}">Borrar este entreno</button></div>
  </main>`);
}

// ---- Mis datos: pantalla principal y desplegable ----------------------------------------
async function datos(arg) {
  S.wActual = null;
  const sub = { editar: datosEditar, medidas: datosMedidas, fotos: datosFotos, copia: datosCopia, ajustes: datosAjustes, privacidad: datosPrivacidad, cuenta: datosCuenta }[arg];
  if (sub) {
    S.menuDatos = true; // al volver, el desplegable sigue abierto
    return sub();
  }
  return datosInicio();
}

const cabeceraSub = (titulo) => `<header class="cab"><div><a class="atras" href="#/datos">‹ Mis datos</a><h1>${titulo}</h1></div></header>`;

async function datosInicio() {
  const [perfil, ultima, medidas, entrenos, sets] = await Promise.all([
    meta('perfil', {}), meta('ultima_copia', 0), DB.getAll('measures'), DB.getAll('workouts'), DB.getAll('sets'),
  ]);
  const anos = edad(perfil.nacimiento);
  const pesos = medidas.filter((m) => m.tipo === 'Peso').sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.id - a.id));
  const ahora = new Date();
  const mesActual = entrenos.filter((w) => w.fin && new Date(w.inicio).getMonth() === ahora.getMonth() && new Date(w.inicio).getFullYear() === ahora.getFullYear()).length;
  const mejora = mejoraPeriodo(sets, porIdDe(entrenos), 30, ahora);
  const dias = ultima ? Math.floor((Date.now() - ultima) / 86400000) : null;
  const copia = ultima ? `Última copia: ${dias === 0 ? 'hoy' : `hace ${dias} día${dias === 1 ? '' : 's'}`}` : 'Aún sin copia';
  const abierto = S.menuDatos;
  const fila = (href, titulo, sub2, atributos = '') => `<a class="fila-menu" href="${href}"${atributos}><span><b>${titulo}</b><small>${sub2}</small></span><span aria-hidden="true">›</span></a>`;
  const accion = (act, titulo, sub2, clase = '') => `<button class="fila-menu ${clase}" data-act="${act}"><span><b>${titulo}</b><small>${sub2}</small></span><span aria-hidden="true">›</span></button>`;

  pintar(`<main class="pantalla">
    <header class="cab"><div><p class="marca">${APP}</p><h1>Mis datos</h1></div>
      <button class="icono-menu" id="btn-menu" data-act="menuDatos" aria-label="Configuración" aria-haspopup="dialog" aria-expanded="${abierto}">${MENU_ICONO}</button></header>
    ${privacidad()}

    <div class="tarjeta">
      <div class="fila-dos"><h2>${perfil.nombre ? esc(perfil.nombre) : 'Tus datos'}</h2><a class="btn mini" href="#/datos/editar">Editar</a></div>
      <dl class="datos">
        <div><dt>Edad</dt><dd>${anos != null ? `${anos} años` : '—'}</dd></div>
        <div><dt>Altura</dt><dd>${perfil.altura ? `${fmtNum(perfil.altura)} cm` : '—'}</dd></div>
        <div><dt>Peso actual</dt><dd>${pesos.length ? `${fmtNum(pesos[0].valor)} kg` : '—'}</dd></div>
        <div><dt>Objetivo</dt><dd>${esc(perfil.objetivo || '—')}</dd></div>
      </dl>
      ${perfil.nombre || perfil.nacimiento || perfil.altura || perfil.objetivo ? '' : '<p class="apagado chico" style="margin-top:8px">Toca “Editar” para añadir tus datos.</p>'}
    </div>

    <div class="tarjeta">
      <h2>Tu progreso</h2>
      <p class="apagado chico">Compárate contigo mismo.</p>
      <div class="fila-dos" style="margin-top:8px"><span>Entrenos este mes</span><b>${mesActual}</b></div>
      <div class="fila-dos" style="margin-top:6px"><span>Mejora de fuerza (30 días)</span>${mejora === null ? '<span class="apagado chico">hacen falta 2 sesiones</span>' : insignia(mejora)}</div>
      <p style="margin-top:10px"><a href="#/cuaderno/comparar">Comparar semanas ›</a></p>
    </div>

    ${abierto ? `<div class="drawer-fondo" data-act="menuDatos"></div>
    <aside class="drawer abierto" id="menu-datos" role="dialog" aria-modal="true" aria-label="Configuración">
      <div class="drawer-cab"><h2>Configuración</h2><button class="icono-menu" data-act="menuDatos" aria-label="Cerrar configuración">✕</button></div>
      <div class="menu-privacidad">${privacidad('Se guardan solo en este móvil.')}</div>
      ${fila('#/datos/medidas', 'Medidas', 'Peso, cintura, pecho, brazo y muslo')}
      ${fila('#/datos/fotos', 'Fotos privadas', 'Solo en tu móvil, cifradas')}
      ${accion('pdf', 'Descargar mis datos (PDF)', 'Datos, medidas y entrenos')}
      ${fila('#/datos/copia', 'Copia de seguridad', copia)}
      ${fila('#/datos/ajustes', 'Ajustes', 'Sonido, descanso y protección')}
      ${fila('#/datos/privacidad', 'Privacidad', 'Qué se guarda y dónde')}
      ${fila('#/datos/cuenta', 'Cuenta y amigos', 'Próximamente')}
      ${accion('borrarTodo', 'Borrar todos mis datos', 'No se puede deshacer', 'peligro')}
    </aside>` : ''}
    <p class="apagado chico" style="margin-top:16px">${APP} · versión ${VERSION} (beta)</p>
  </main>${tabbar('datos')}`);
}

async function datosEditar() {
  const perfil = await meta('perfil', {});
  pintar(`<main class="pantalla">
    ${cabeceraSub('Editar mis datos')}
    <label class="campo">Nombre<input id="d-nom" type="text" maxlength="40" value="${esc(perfil.nombre || '')}" placeholder="Cómo quieres que te llame" autocomplete="off"></label>
    <label class="campo">Fecha de nacimiento<input id="d-nac" type="date" value="${esc(perfil.nacimiento || '')}"></label>
    <label class="campo">Altura (cm)<input id="d-alt" type="text" inputmode="decimal" value="${perfil.altura ? esc(fmtNum(perfil.altura)) : ''}" placeholder="Ej. 178"></label>
    <label class="campo">Objetivo<select id="d-obj"><option value="">Sin elegir</option>${OBJETIVOS.map((o) => `<option${perfil.objetivo === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>
    <div style="margin-top:20px"><button class="btn negro" data-act="guardarPerfil">Guardar</button><a class="btn" href="#/datos">Cancelar</a></div>
  </main>${tabbar('datos')}`);
}

async function datosMedidas() {
  const medidas = await DB.getAll('measures');
  const filas = TIPOS_MEDIDA.map(([tipo, unidad]) => {
    const lista = medidas.filter((m) => m.tipo === tipo).sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.id - a.id));
    if (!lista.length) return `<a class="fila-dos elem-link" href="#/medida/${tipo}"><span>${tipo}</span><span class="apagado">sin datos</span></a>`;
    const dif = lista.length > 1 ? lista[0].valor - lista[1].valor : null;
    const cambio = dif === null ? '' : Math.abs(dif) < 0.05 ? ' <span class="apagado chico">sin cambios</span>'
      : ` <span class="apagado chico">${dif > 0 ? '▲ +' : '▼ −'}${fmtNum(Math.abs(dif))}</span>`;
    return `<a class="fila-dos elem-link" href="#/medida/${tipo}"><span>${tipo}</span><span><b>${fmtNum(lista[0].valor)} ${unidad}</b>${cambio}</span></a>`;
  }).join('');
  pintar(`<main class="pantalla">
    ${cabeceraSub('Medidas')}
    <div class="tarjeta">
      <div class="fila-dos" style="margin-bottom:6px"><span class="apagado chico">Toca una para ver su historial</span><button class="btn mini" data-act="medidaNueva">+ Añadir</button></div>
      ${filas}
    </div>
  </main>${tabbar('datos')}`);
}

async function datosFotos() {
  const fotos = await DB.getAll('photos');
  const recientes = [...fotos].sort((a, b) => b.id - a.id).slice(0, 24);
  const html = [];
  for (const f of recientes) {
    try {
      const u = urlDe(await descifrar(f));
      html.push(`<button class="miniatura" data-act="verFoto" data-id="${f.id}" aria-label="Ver foto del ${fmtFechaLarga(f.fecha)}"><img src="${u}" alt=""></button>`);
    } catch (e) {
      html.push(`<button class="miniatura" data-act="verFoto" data-id="${f.id}" aria-label="Foto que no se puede abrir"><span class="ej-img ph">${PESA}</span></button>`);
    }
  }
  pintar(`<main class="pantalla">
    ${cabeceraSub('Fotos privadas')}
    ${privacidad('Las fotos se quedan solo en tu móvil, cifradas.')}
    <div class="tarjeta">
      <p class="apagado chico">No van en la copia de seguridad ni en el PDF.</p>
      <div class="miniaturas">${html.join('')}<button class="miniatura mas" data-act="anadirFoto" aria-label="Añadir foto">+</button></div>
      <input id="foto-in" type="file" accept="image/*" multiple hidden>
    </div>
  </main>${tabbar('datos')}`);
}

async function datosCopia() {
  const ultima = await meta('ultima_copia', 0);
  const dias = ultima ? Math.floor((Date.now() - ultima) / 86400000) : null;
  const estado = ultima ? `Última copia: ${dias === 0 ? 'hoy' : `hace ${dias} día${dias === 1 ? '' : 's'}`}.` : 'Aún no has hecho ninguna copia.';
  pintar(`<main class="pantalla">
    ${cabeceraSub('Copia de seguridad')}
    <div class="tarjeta">
      <p>Tus entrenos solo están en este móvil. Haz una copia cada semana y guárdala en Archivos o Drive.</p>
      <p class="apagado chico">${estado} Incluye entrenos, rutinas, medidas y ajustes; no incluye fotos ni vídeos.</p>
      <button class="btn negro" data-act="exportar">Guardar copia de seguridad</button>
      <button class="btn" data-act="importar">Restaurar desde una copia</button>
      <input id="archivo" type="file" accept="application/json,.json" hidden>
    </div>
  </main>${tabbar('datos')}`);
}

async function datosAjustes() {
  const [descanso, sonidoOn, protegido] = await Promise.all([
    meta('descanso', 90), meta('sonido', true),
    navigator.storage && navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(null),
  ]);
  const instalada = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  pintar(`<main class="pantalla">
    ${cabeceraSub('Ajustes')}
    <h3>Sonido</h3>
    <div class="tarjeta">
      <p class="chico">Ping al guardar una serie y aviso al acabar el descanso. En iPhone no vibra y el interruptor de silencio lo apaga.</p>
      <button class="btn ${sonidoOn ? 'negro' : ''}" data-act="alternarSonido" aria-pressed="${sonidoOn}">Sonido y vibración: ${sonidoOn ? 'activado' : 'desactivado'}</button>
      <button class="btn" data-act="probarSonido">Probar sonido</button>
    </div>
    <h3>Descanso entre series</h3>
    <div class="tarjeta">
      <label class="campo" style="margin-top:0">Segundos<input id="descanso-seg" type="text" inputmode="numeric" value="${descanso}"></label>
      <button class="btn" style="margin-top:10px" data-act="guardarDescanso">Guardar</button>
    </div>
    <h3>Protección contra borrados</h3>
    <div class="tarjeta">
      <p class="chico">${protegido === null ? 'Tu navegador no permite comprobarlo.' : protegido ? 'Activada: el navegador no debería borrar tus datos.' : 'No activada: el navegador podría borrar los datos si no usas la app durante semanas.'}</p>
      <p class="chico apagado">${instalada ? 'La app está instalada en la pantalla de inicio.' : 'Instálala: en iPhone, Compartir › Añadir a pantalla de inicio. En Android, menú › Instalar app.'}</p>
      ${protegido ? '' : '<button class="btn" data-act="proteger">Pedir protección</button>'}
    </div>
  </main>${tabbar('datos')}`);
}

function datosPrivacidad() {
  pintar(`<main class="pantalla">
    ${cabeceraSub('Privacidad')}
    ${privacidad()}
    <div class="tarjeta">
      <p><b>Dónde están tus datos.</b> En este móvil, dentro del navegador. No hay cuenta ni servidor: nadie más ve tus entrenos, medidas ni fotos.</p>
      <p><b>Fotos privadas.</b> Se guardan cifradas. Esto no sustituye al bloqueo del móvil: quien pueda abrir la app puede verlas.</p>
      <p><b>Amigos (más adelante).</b> Si algún día lo activas, solo se compartirá tu % de mejora, nunca tu cuerpo, fotos ni medidas, y solo si tú quieres.</p>
      <p><b>Tu control.</b> Puedes descargar tus datos en PDF, guardar una copia o borrarlo todo cuando quieras.</p>
    </div>
    <p style="margin-top:12px"><a class="btn" href="#/datos">Volver a Mis datos</a></p>
  </main>${tabbar('datos')}`);
}

function datosCuenta() {
  pintar(`<main class="pantalla">
    ${cabeceraSub('Cuenta y amigos')}
    <div class="tarjeta"><p class="apagado">El inicio de sesión con Google, la copia en la nube y los amigos llegarán en versiones próximas. Mientras tanto, haz copias de seguridad desde la sección Copia de seguridad.</p></div>
  </main>${tabbar('datos')}`);
}

async function medida(tipo) {
  S.wActual = null;
  const def = TIPOS_MEDIDA.find(([t]) => t === tipo);
  if (!def) return ir('#/datos');
  const todas = await DB.porIndice('measures', 'tipo', tipo);
  const lista = todas.sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.id - a.id));
  const filas = lista.map((m, i) => {
    const previo = lista[i + 1];
    const dif = previo ? m.valor - previo.valor : null;
    const cambio = dif === null ? '' : Math.abs(dif) < 0.05 ? 'sin cambios' : `${dif > 0 ? '▲ +' : '▼ −'}${fmtNum(Math.abs(dif))} ${m.unidad}`;
    return `<div class="elem"><div class="fila-dos"><b>${fmtNum(m.valor)} ${m.unidad}</b><button class="enlace" data-act="borrarMedida" data-id="${m.id}" data-tipo="${esc(tipo)}">Borrar</button></div>
      <small>${fmtFechaLarga(m.fecha)}${cambio ? ` · ${cambio}` : ''}</small></div>`;
  }).join('');
  pintar(`<main class="pantalla">
    <header class="cab"><div><a class="atras" href="#/datos/medidas">‹ Medidas</a><h1>${esc(tipo)}</h1></div><button class="btn mini" data-act="medidaNueva" data-tipo="${esc(tipo)}">+ Añadir</button></header>
    ${filas ? `<div class="lista">${filas}</div>` : '<p class="apagado">Aún no hay medidas de este tipo.</p>'}
  </main>${tabbar('datos')}`);
}

// ---- Acciones --------------------------------------------------------------------
async function guardarArchivoPDF() {
  const [perfil, medidas, entrenos, sets] = await Promise.all([
    meta('perfil', {}), DB.getAll('measures'), DB.getAll('workouts'), DB.getAll('sets'),
  ]);
  const bytes = crearPDF(informeBloques({ perfil, medidas, entrenos, sets, porId: S.porId }));
  const archivo = new File([bytes], `notesgym-datos-${new Date().toISOString().slice(0, 10)}.pdf`, { type: 'application/pdf' });
  if (await entregarArchivo(archivo, `${APP}: mis datos de entrenamiento`)) toast('PDF listo');
}

async function importarArchivo(archivo) {
  let contenido;
  try {
    contenido = JSON.parse(await archivo.text());
  } catch (e) {
    return toast('Ese archivo no es una copia válida');
  }
  const ok = contenido && contenido.formato === 'gym-copia' && ['exercises', 'workouts', 'sets'].every((k) => Array.isArray(contenido[k]));
  if (!ok) return toast(`Ese archivo no es una copia de ${APP}`);
  const n = contenido.workouts.filter((w) => w.fin).length;
  if (!confirm(`Esto reemplaza los datos de este móvil por los de la copia (${n} entrenos). Las fotos y vídeos de entrenos de este móvil se borrarán. ¿Continuar?`)) return;
  await DB.importarTodo(contenido);
  await DB.sembrar(EJERCICIOS, RENOMBRES);
  await cargarEjercicios();
  sonido.configurar(await meta('sonido', true));
  toast('Copia restaurada');
  await datosCopia();
}

const acciones = {
  rango(el) {
    S.rango = el.dataset.v;
    return ejercicio(location.hash.split('/')[2]);
  },

  async menuDatos() {
    S.menuDatos = !S.menuDatos;
    await datosInicio();
  },

  async verMedia(el) {
    const m = await DB.get('media', Number(el.dataset.id));
    if (!m) return;
    const u = urlDe(m.blob);
    const contenido = m.tipo === 'video'
      ? `<video class="media-grande" src="${u}" controls playsinline></video>`
      : `<img class="media-grande" src="${u}" alt="Foto del entreno">`;
    const r = await modal({ titulo: m.tipo === 'video' ? 'Vídeo' : 'Foto', contenido, botones: [{ texto: 'Cerrar', valor: 'cerrar' }, { texto: 'Borrar', valor: 'borrar', clase: 'peligro' }] });
    if (r && r.valor === 'borrar' && confirm('¿Borrar este archivo?')) {
      await DB.del('media', m.id);
      await entrada(m.workout_id);
    }
  },

  async borrarEntrada(el) {
    if (!confirm('¿Borrar este entreno, sus series, fotos y vídeos?')) return;
    await DB.borrarEntreno(Number(el.dataset.id));
    toast('Entreno borrado');
    ir('#/cuaderno');
  },

  async guardarPerfil() {
    const altura = parseNum($('d-alt').value);
    if ($('d-alt').value.trim() && (altura === null || altura < 100 || altura > 250)) return toast('La altura debe estar entre 100 y 250 cm');
    const nacimiento = $('d-nac').value || null;
    if (nacimiento && new Date(nacimiento) > new Date()) return toast('La fecha de nacimiento no puede ser futura');
    const nombre = ($('d-nom').value || '').trim() || null;
    await setMeta('perfil', { nombre, nacimiento, altura, objetivo: $('d-obj').value || null });
    toast('Datos guardados');
    ir('#/datos');
  },

  async medidaNueva(el) {
    const fija = el.dataset.tipo;
    const r = await modal({
      titulo: 'Añadir medida',
      contenido: `<label class="campo">Tipo<select name="tipo">${TIPOS_MEDIDA.map(([t, u]) => `<option value="${t}"${t === fija ? ' selected' : ''}>${t} (${u})</option>`).join('')}</select></label>
        <label class="campo">Valor<input type="text" name="valor" inputmode="decimal" autocomplete="off" placeholder="Ej. 72,4"></label>`,
      botones: [{ texto: 'Cancelar', valor: 'no' }, { texto: 'Guardar', valor: 'si', clase: 'negro' }],
    });
    if (!r || r.valor !== 'si') return;
    const valor = parseNum(r.valores.valor);
    if (valor === null || valor <= 0 || valor > 400) return toast('Escribe un valor válido');
    const def = TIPOS_MEDIDA.find(([t]) => t === r.valores.tipo);
    if (!def) return;
    await DB.add('measures', { fecha: new Date().toISOString(), tipo: def[0], valor, unidad: def[1] });
    toast('Medida guardada');
    if (fija) await medida(fija);
    else await datosMedidas();
  },

  async borrarMedida(el) {
    if (!confirm('¿Borrar esta medida?')) return;
    await DB.del('measures', Number(el.dataset.id));
    await medida(el.dataset.tipo);
  },

  anadirFoto() {
    $('foto-in').click();
  },

  async verFoto(el) {
    const f = await DB.get('photos', Number(el.dataset.id));
    if (!f) return;
    let contenido;
    try {
      contenido = `<img class="media-grande" src="${urlDe(await descifrar(f))}" alt="Foto privada">`;
    } catch (e) {
      contenido = '<p>No se puede abrir esta foto (la clave de cifrado ya no existe).</p>';
    }
    const r = await modal({ titulo: fmtFechaLarga(f.fecha), contenido, botones: [{ texto: 'Cerrar', valor: 'cerrar' }, { texto: 'Borrar', valor: 'borrar', clase: 'peligro' }] });
    if (r && r.valor === 'borrar' && confirm('¿Borrar esta foto?')) {
      await DB.del('photos', f.id);
      await datosFotos();
    }
  },

  async pdf() {
    await guardarArchivoPDF();
  },

  async exportar() {
    const copia = { formato: 'gym-copia', version: 3, app: `${APP} ${VERSION}`, fecha: new Date().toISOString(), ...(await DB.exportarTodo()) };
    const archivo = new File([JSON.stringify(copia)], `notesgym-copia-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
    if (!(await entregarArchivo(archivo, `Copia de seguridad de ${APP}`))) return;
    await setMeta('ultima_copia', Date.now());
    toast('Copia guardada');
    await datosCopia();
  },

  importar() {
    $('archivo').click();
  },

  async proteger() {
    const ok = navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false;
    toast(ok ? 'Protección activada' : 'El navegador no lo ha permitido. Instala la app y haz copias.');
    await datosAjustes();
  },

  async alternarSonido() {
    const nuevo = !(await meta('sonido', true));
    await setMeta('sonido', nuevo);
    sonido.configurar(nuevo);
    if (nuevo) sonido.ping();
    await datosAjustes();
  },

  probarSonido() {
    sonido.desbloquear();
    sonido.ping();
  },

  async guardarDescanso() {
    const v = parseNum($('descanso-seg').value);
    if (v === null || v < 10 || v > 600) return toast('Pon entre 10 y 600 segundos');
    await setMeta('descanso', Math.round(v));
    toast('Guardado');
  },

  async borrarTodo() {
    if (!confirm('Se borrarán TODOS tus entrenos, rutinas, medidas, fotos y vídeos de este móvil. No se puede deshacer. ¿Seguro?')) return;
    await DB.vaciar();
    await DB.sembrar(EJERCICIOS, RENOMBRES);
    await cargarEjercicios();
    sonido.configurar(true);
    S.wActual = null; S.borrador = null; S.form = null; S.formW = null; S.menuDatos = false;
    toast('Datos borrados');
    ir('#/');
  },
};

const cambios = {
  archivo(ev) {
    const f = ev.target.files && ev.target.files[0];
    if (f) return importarArchivo(f);
    return undefined;
  },

  async 'foto-in'(ev) {
    const archivos = Array.from(ev.target.files || []); // copiar antes de cualquier await
    let n = 0;
    for (const f of archivos) {
      if (!f.type.startsWith('image/')) { toast('Solo se pueden añadir fotos.'); continue; }
      const blob = await comprimirImagen(f);
      const c = await cifrar(blob);
      await DB.add('photos', { fecha: new Date().toISOString(), ...c });
      n += 1;
    }
    if (n) toast(n === 1 ? 'Foto guardada (cifrada)' : `${n} fotos guardadas (cifradas)`);
    await datosFotos();
  },

  'cmp-a'(ev) {
    S.cmp.a = ev.target.value;
    return cuaderno('comparar');
  },

  'cmp-b'(ev) {
    S.cmp.b = ev.target.value;
    return cuaderno('comparar');
  },
};

export const rutas = { cuaderno, ejercicio, entrada, datos, medida };
export { acciones, cambios };
