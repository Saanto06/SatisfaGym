// Ping al guardar una serie y aviso al acabar el descanso (Web Audio + vibración).
// iPhone: el sonido se silencia con el interruptor de silencio y no vibra desde una web.
let ctx = null;
let activo = true;

export function configurar(valor) {
  activo = valor !== false;
}

function contexto() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

/** Hay que llamarlo desde un toque del usuario: así el navegador permite sonar después. */
export function desbloquear() {
  try { contexto(); } catch (e) { /* sin audio */ }
}

function tono(c, frecuencia, inicio, duracion, volumen) {
  const osc = c.createOscillator();
  const ganancia = c.createGain();
  osc.type = 'sine';
  osc.frequency.value = frecuencia;
  const t0 = c.currentTime + inicio;
  ganancia.gain.setValueAtTime(0.0001, t0);
  ganancia.gain.exponentialRampToValueAtTime(volumen, t0 + 0.01);
  ganancia.gain.exponentialRampToValueAtTime(0.0001, t0 + duracion);
  osc.connect(ganancia);
  ganancia.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + duracion + 0.02);
}

function vibrar(patron) {
  if (navigator.vibrate) navigator.vibrate(patron);
}

/** Ping corto y agradable al guardar una serie. */
export function ping() {
  if (!activo) return;
  try {
    const c = contexto();
    if (c) { tono(c, 880, 0, 0.12, 0.18); tono(c, 1320, 0.09, 0.16, 0.2); }
    vibrar(30);
  } catch (e) { /* sin audio */ }
}

/** Tres tonos al acabar el descanso. */
export function pingDescanso() {
  if (!activo) return;
  try {
    const c = contexto();
    if (c) { tono(c, 988, 0, 0.14, 0.2); tono(c, 988, 0.2, 0.14, 0.2); tono(c, 1319, 0.4, 0.3, 0.22); }
    vibrar([200, 100, 200]);
  } catch (e) { /* sin audio */ }
}
