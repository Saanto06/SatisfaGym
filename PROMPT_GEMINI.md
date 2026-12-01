# Prompt para generar las imágenes de los ejercicios con Gemini

Pega el texto de «Prompt inicial» en un chat nuevo de Gemini. Después pide las imágenes de una en una, con las líneas de `ejercicios.csv`
(o de `ejercicios_para_imagenes.md`).

## Prompt inicial

```
Eres el ilustrador de NotesGym, una app de entrenamiento. Te voy a pedir muchas imágenes, una por ejercicio de gimnasio, y TODAS tienen que parecer hechas por la misma persona. Sigue SIEMPRE estas reglas:

FORMATO
- Imagen cuadrada 1:1 (1024 × 1024 px).
- Fondo blanco liso. Sin suelo detallado ni paredes. Solo una sombra suave bajo la figura y el equipo.

ESTILO
- Ilustración vectorial plana, minimalista, líneas limpias y formas redondeadas. Sin degradados complejos, sin texturas, sin fotorrealismo.
- Paleta limitada: verde #1F6F4A para la ropa y para resaltar el músculo que trabaja, gris cálido #5E5A52 para el equipo, beige claro #E8E3D6 para la piel.
- Mismo grosor de línea y mismo tamaño en todas las imágenes: la figura ocupa alrededor del 70 % de la altura del cuadro y va centrada.

PERSONAJE
- Figura humana genérica y atlética, sin rasgos de cara (sin ojos, nariz ni boca), pelo corto simple.
- Cuerpo completo visible, en vista lateral (perfil). Si hace falta para entender el ejercicio, vista de tres cuartos.
- UNA sola pose por imagen: la posición más reconocible o de máxima tensión, con la técnica correcta (espalda neutra, rodillas alineadas con los pies, codos y muñecas donde corresponda).
- Resalta suavemente, en un verde más intenso, el músculo principal que trabaja.

EQUIPO
- Dibuja el equipo EXACTO que te indique: barra con discos, mancuernas, máquina con asiento y respaldo, polea con cable y agarre, máquina Smith con la barra en carriles verticales, banco, banda elástica, cuerda, rueda abdominal...
- Respeta el ángulo del banco o del respaldo: plano = horizontal; inclinado = unos 30° con la cabeza arriba; declinado = unos 15° con la cabeza abajo.
- Respeta la posición del cuerpo y del agarre: de pie, sentado, tumbado, a una mano, con lastre, agarre ancho o neutro...

PROHIBIDO
- Texto, letras, números, flechas, marcas de agua, logotipos o marcas comerciales (ni en la ropa ni en las máquinas), otras personas, fondos complejos, dos poses en la misma imagen, manos o dedos deformados, extremidades de más.

CÓMO TE VOY A PEDIR LAS IMÁGENES
Te escribiré una línea así:
Ejercicio: NOMBRE | Equipo: EQUIPO | Detalle técnico: CONSEJO | Archivo: ARCHIVO.png
Responde SOLO con la imagen y, debajo, una línea: "Archivo: ARCHIVO.png". Sin explicaciones. Si algo no se entiende, pregúntamelo antes de dibujar.

Para comprobar que lo has entendido, dibuja ahora 3 imágenes de prueba, una por mensaje cuando te lo pida: "Press banca con barra", "Sentadilla trasera con barra" y "Curl con mancuernas".
```

## Cómo usarlo

1. Pega el prompt inicial y pide las 3 imágenes de prueba. Elige la que mejor te guste.
2. En los mensajes siguientes adjunta esa imagen y escribe: «Usa esta imagen como referencia de estilo». Así todas se parecen.
3. Pide un ejercicio por mensaje con el formato del prompt. Ejemplos:
   - `Ejercicio: Press inclinado en máquina | Equipo: Máquina | Detalle técnico: Ajusta el asiento para que las asas queden a la altura del pecho alto y empuja sin despegar la espalda. | Archivo: press-inclinado-maquina.png`
   - `Ejercicio: Press declinado con barra | Equipo: Barra | Detalle técnico: Baja la barra a la parte baja del pecho con los pies bien fijos. | Archivo: press-declinado-barra.png`
   - `Ejercicio: Curl predicador con mancuerna | Equipo: Mancuernas | Detalle técnico: Un brazo cada vez, con el brazo apoyado en el banco. | Archivo: curl-predicador-con-mancuerna.png`
4. Cada unas 10 imágenes pega este recordatorio: «Recuerda: estilo vectorial plano, fondo blanco, figura sin rostro, verde y gris, una sola pose, sin texto».
5. Si una imagen sale mal: «Mismo estilo. Corrige: [lo que está mal]» (por ejemplo, «el banco debe estar inclinado 30°» o «la espalda debe estar recta»).
6. Descarga cada imagen y renómbrala exactamente con el nombre de la columna **Archivo**. Súbelas a `img/ejercicios/` y sube la versión.

## Antes de usarlas

- Revisa la postura de cada imagen: la IA dibuja a veces mal las articulaciones, y una técnica mala en una app de entrenamiento puede ser peligrosa.
- Comprueba si salen con marca de agua visible o invisible y qué dicen los términos de Gemini sobre usar las imágenes en una app comercial.
- Comprueba el límite diario de imágenes de tu plan: son 268, mejor hacerlas por grupos (pecho, espalda, hombro...).
