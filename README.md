# SatisfaGym

**Compárate contigo mismo.**

SatisfaGym es una app de entrenamiento para el móvil, hecha para una sola cosa: registrar tus series en el gimnasio sin
complicaciones y ver cómo mejoras respecto a ti mismo. Sin rankings, sin comparar cuerpos, sin cuentas obligatorias.
Se abre desde el navegador, se instala en la pantalla de inicio como una app y funciona sin conexión.

> **Versión 0.3.0 · Beta 3.** Todo lo que ves aquí está en pruebas. Puede tener errores y cambiar entre versiones.

---

## Un entreno de principio a fin

1. **Entrenar.** Eliges una rutina guardada o empiezas una rutina rápida y vas añadiendo ejercicios sobre la marcha.
2. **Registrar series.** Una tabla clara: serie, lo que hiciste la última vez, peso y repeticiones. Al guardar cada serie suena
   un ping, la fila destella en verde y empieza la cuenta atrás del descanso.
3. **Moverte entre ejercicios.** Una barra inferior muestra todos los ejercicios del entreno (hecho, ahora, falta) con su imagen.
   Los tocas o usas las flechas, sin tener que deslizar.
4. **Terminar.** Anotas cómo te sentiste, si tuviste molestias, algo a tener en cuenta y qué hacer la próxima vez. Puedes añadir
   fotos y vídeos del día y guardar el entreno como rutina nueva.
5. **Compararte.** El cuaderno te enseña si vas mejor o peor que la última vez, semana a semana.

## Funciones

### Entrenar
- **Rutinas guardadas:** crea, edita, ordena y borra. Al repetir una rutina ves la nota «para la próxima vez».
- **Rutina rápida:** empieza vacía y no se guarda salvo que tú quieras.
- **Cambiar un ejercicio:** si la máquina está ocupada, la app te propone alternativas del mismo músculo y te pregunta si
  guardas el cambio en tu rutina o solo para hoy.
- **Sugerencia de hoy (gratis):** según tu última vez, te propone el peso y las repeticiones del día. Si llegaste a 12
  repeticiones, sube el peso; si no, una repetición más.
- **El peso se anota como corresponde:** kg por mancuerna, kg totales en barra, kg o placas en máquina, lastre en peso corporal.
- **Marca de la máquina (opcional):** porque cada máquina pesa distinto.
- **Tiempo del entreno y descanso** con cuenta atrás (+30 s, saltar) y aviso sonoro al terminar.

### Biblioteca de ejercicios
- **268 ejercicios** con consejos técnicos y todas las variantes: barra, mancuernas, máquina, polea, Smith y peso corporal;
  plano, inclinado y declinado; de pie y sentado; a una mano y a dos.
- Buscas por nombre, músculo o equipo, en cualquier orden de palabras («press inclinado máquina»).
- Si falta uno, lo creas tú.

### Cuaderno
- **Entrenos:** cada día que entrenaste, con tus sensaciones, notas, fotos y vídeos.
- **Ejercicios:** cómo evoluciona cada ejercicio (pesos y repeticiones) con gráfica por semana, mes o tres meses, flechas ▲/▼ frente
  a la sesión anterior y un aviso si llevas tres sesiones sin cambios.
- **Comparar:** esta semana contra la pasada, este mes contra el anterior… por ejercicio, en fuerza y en volumen.

### Mis datos
- **Pantalla principal:** tus datos generales (nombre, edad, altura, peso actual y objetivo), editables, y tu progreso del mes.
- **Configuración (desplegable):** medidas con historial, fotos privadas, descargar tus datos en PDF, copia de seguridad,
  ajustes (sonido, descanso y protección), privacidad, cuenta y amigos, y borrar todos tus datos.

## Privacidad

- **Tus datos son privados.** Se guardan solo en tu móvil. No hay cuenta ni servidor.
- Las fotos privadas se guardan **cifradas**. Esto no sustituye al bloqueo del móvil.
- Puedes descargar todo en PDF, guardar una copia o borrarlo cuando quieras.
- La copia de seguridad incluye entrenos, rutinas, medidas y ajustes. **No incluye fotos ni vídeos.**

## Versiones

### Beta 3 · v0.3.0 (actual)
- Nace el nombre **SatisfaGym**.
- **Mis datos** con pantalla principal y desplegable de configuración; el aviso de privacidad también dentro del desplegable.
- **Catálogo ampliado a 268 ejercicios** con todas las variantes (press de pecho en máquina horizontal, inclinado y declinado;
  press militar con barra y mancuernas; curl predicador con barra, mancuerna, máquina y polea…). 26 ejercicios cambian de nombre
  sin perder tu historial.
- **Ping, vibración y destello** al guardar cada serie; aviso al acabar el descanso; interruptor en Ajustes.
- **Sugerencia de peso y repeticiones** y **marca de la máquina**.
- **Comparar semanas** en el cuaderno y **tu mejora de los últimos 30 días**.
- Explicaciones en cada pestaña del cuaderno; saludo con tu nombre y el lema en el inicio.

### Beta 2 · v0.2.0
- Rutinas guardadas, aviso «¿guardar en tu rutina o solo hoy?» y guardar una rutina rápida como rutina.
- Cuaderno por ejercicio con gráfica y recomendación; fotos y vídeos del día.
- Mis datos con medidas, fotos privadas cifradas y PDF; copia de seguridad ampliada.

### Beta 1 · v0.1.0
- Primera versión de pruebas: rutina rápida, registro de series en tabla, barra de ejercicios, descanso, terminar entreno,
  historial, copia de seguridad y modo sin conexión.

## Próximamente

- Inicio de sesión con Google y copia en la nube.
- Amigos: compartir solo tu % de mejora, nunca tu cuerpo.
- Imágenes para los 268 ejercicios.

## Limitaciones conocidas de la beta

- iPhone no permite vibrar desde una web, y el interruptor de silencio apaga el ping.
- Con el móvil bloqueado el navegador pausa la app; al volver, el tiempo del entreno se corrige solo.
- Las fotos y los vídeos no pasan a otro móvil: no van en la copia de seguridad.
- Si cambias de dirección web, empiezas con los datos vacíos (se recuperan con la copia de seguridad).

## Para quien desarrolla

Cómo publicar, actualizar con git y ejecutar las pruebas: [DESARROLLO.md](DESARROLLO.md).
