# Gym (web instalable) — versión 0.1.0

App web para registrar entrenos. Funciona sin conexión y se instala en la pantalla de inicio.
Los datos se guardan en el navegador del móvil (IndexedDB). No hay servidor ni cuentas todavía.

## Qué incluye la 0.1.0

- Rutina rápida: añades ejercicios sobre la marcha (102 ejercicios con consejos, búsqueda y filtros).
- Registrar series en tabla (serie, anterior, peso, repeticiones). El peso cambia según el equipo
  (kg por mancuerna, kg totales, kg o placas en máquina, lastre en peso corporal).
- Barra inferior con todos los ejercicios del entreno (Hecho / Ahora / Falta), tocables y con flechas.
- Tiempo del entreno y descanso con cuenta atrás (+30 s, saltar). Se calcula con la hora, así que
  al volver a abrir la app el tiempo es correcto.
- Terminar entreno: día, sensaciones, molestias, algo a tener en cuenta y para la próxima vez.
- Historial con ▲/▼ frente a la última vez que hiciste cada ejercicio.
- Copia de seguridad (guardar y restaurar) y borrado de todos los datos.
- Aviso temporal de "inicia sesión con Google" (todavía no hace nada: llegará con las cuentas).

## No incluye todavía

Rutinas guardadas, cuaderno con gráficas, fotos y vídeos, medidas, PDF, cuenta con Google, amigos.

## Cómo subirla a GitHub Pages (gratis)

1. Crea una cuenta en github.com.
2. Crea un repositorio nuevo, por ejemplo `gym`, público. Elige bien el nombre: la dirección
   de la app depende de él y los datos de cada móvil pertenecen a esa dirección.
3. En el repositorio: Add file > Upload files. Arrastra el contenido de esta carpeta
   (index.html, sw.js, manifest.webmanifest y las carpetas css, js, icons, img). Commit.
4. Settings > Pages > Source: "Deploy from a branch", rama `main`, carpeta `/ (root)`. Save.
5. En un par de minutos estará en `https://TU-USUARIO.github.io/gym/`.
6. Ábrela en el móvil e instálala:
   - iPhone (Safari): Compartir > Añadir a pantalla de inicio.
   - Android (Chrome): menú > Instalar app.
   Usa siempre la app instalada: lo guardado en el navegador no se comparte con ella.

## Cómo sacar una versión nueva

1. Cambia el número en DOS sitios: `VERSION` en `sw.js` y `VERSION` en `js/app.js`.
   (Si no cambias `sw.js`, los móviles seguirán con los archivos antiguos.)
2. Anota el cambio en `CHANGELOG.md`.
3. Sube los archivos modificados al repositorio.
4. En el móvil saldrá "Hay una versión nueva. Actualizar".
5. Antes de un cambio grande, haz una copia de seguridad (Mis datos).

Si algún día cambias las tablas de la base de datos, sube `VERSION_BD` en `js/db.js` y añade
la migración en `onupgradeneeded`.

## Probarla en el PC

```
cd gym_web
python -m http.server 8000
```
Abre http://localhost:8000. (Los datos de localhost y los de GitHub Pages son independientes.)

## Pruebas automáticas (necesitan Node 20 o superior)

```
node tests/logic.test.mjs    # cálculos y formatos
node tests/smoke.test.mjs    # recorre la app entera con un navegador simulado
```

## Imágenes de los ejercicios

Pon los PNG en `img/ejercicios/` con los nombres de `ejercicios_para_imagenes.md`
(o `ejercicios.csv`). Si falta una, se ve un icono. Al subir imágenes nuevas, sube también la
versión (así los móviles las descargan).

## Qué no se ha podido probar

La app se ha probado con un navegador simulado, no en un móvil real. Conviene revisar en iPhone y
Android: la instalación, el compartir de la copia de seguridad, la vibración al acabar el descanso
(iPhone no la admite), y el comportamiento con el móvil bloqueado.
