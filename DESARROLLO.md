# NotesGym: guía de desarrollo

Aplicación web instalable (PWA) sin dependencias ni paso de compilación: HTML, CSS y JavaScript con módulos.
Los datos se guardan en IndexedDB, en el navegador del móvil.

## Estructura

```
index.html, manifest.webmanifest, sw.js   Arranque, instalación y modo sin conexión
css/style.css                             Estilos
js/app.js                                 Rutas, botones, actualizaciones
js/entreno.js                             Inicio, rutinas, series, biblioteca, terminar
js/datos.js                               Cuaderno, comparar y Mis datos
js/estado.js                              Estado compartido, utilidades y ventanas
js/logic.js                               Cálculos puros (se prueban solos)
js/db.js                                  Base de datos (IndexedDB) y migraciones
js/ejercicios.js                          Catálogo de ejercicios y renombres
js/fotos.js, js/pdf.js, js/sonido.js      Fotos cifradas, PDF y ping
PROMPT_GEMINI.md                          Prompt para generar las imágenes de los ejercicios
img/ejercicios/                           Imágenes de los ejercicios
tests/                                    Pruebas automáticas
ejercicios.csv, ejercicios_para_imagenes.md   Lista de ejercicios y guía para las imágenes
```

## Probarla en el PC

```
python -m http.server 8000
```
Abre http://localhost:8000. Los datos de localhost y los de la web publicada son independientes.

## Pruebas automáticas (Node 20 o superior)

```
node tests/logic.test.mjs    # cálculos, búsqueda, sugerencias y comparación de periodos
node tests/pdf.test.mjs      # generador de PDF
node tests/smoke.test.mjs    # recorre la app entera con un navegador simulado
```

## Publicar con GitHub Pages

1. Crea un repositorio público (por ejemplo `gym`). Su nombre decide la dirección de la app: no lo cambies después.
2. Sube el contenido de esta carpeta (ver «Flujo con git»).
3. Settings > Pages > «Deploy from a branch», rama `main`, carpeta `/ (root)`.
4. La app queda en `https://TU-USUARIO.github.io/gym/`.

En el iPhone: abre la dirección en Safari y Compartir > Añadir a pantalla de inicio. Usa siempre el icono instalado.

## Flujo con git

Una sola vez:
```
git config --global user.name "Tu nombre"
git config --global user.email "tu-correo@ejemplo.com"
git config --global init.defaultBranch main
git clone https://github.com/TU-USUARIO/gym.git
cd gym
```
Cada versión nueva:
```
# copia el CONTENIDO del zip dentro de la carpeta gym, reemplazando
git status
git diff
python -m http.server 8000      # probar en local
git add .
git commit -m "v0.4.0: resumen del cambio"
git push
git tag v0.4.0
git push --tags
```
Mira la pestaña Actions del repositorio hasta que termine el despliegue. En el móvil saldrá «Hay una versión nueva».

Si algo sale mal: `git restore archivo` descarta cambios sin guardar; `git revert CODIGO` deshace un commit ya subido.

## Sacar una versión nueva

1. Sube `VERSION` en `sw.js` y en `js/estado.js` (el mismo número).
2. Si añades archivos, añádelos a `ARCHIVOS` en `sw.js`.
3. Actualiza `CHANGELOG.md` y `README.md`.
4. Si cambias las tablas, sube `VERSION_BD` en `js/db.js` y añade la migración en `onupgradeneeded`.
5. Si renombras un ejercicio, añade el par viejo/nuevo a `RENOMBRES` (conserva el historial) y mantén su archivo de imagen.
6. Ejecuta las pruebas.

## Imágenes de los ejercicios

PNG cuadrados en `img/ejercicios/` con los nombres de `ejercicios_para_imagenes.md`. Si falta una, se ve un icono.
Los nombres de archivo no cambian aunque un ejercicio se renombre.
