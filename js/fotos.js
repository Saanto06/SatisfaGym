// Fotos privadas: se cifran con AES-GCM (WebCrypto) antes de guardarlas.
// La clave es "no extraíble" y vive en la base de datos de este navegador.
// Esto evita que las fotos salgan en claro de la base de datos, pero NO sustituye
// al bloqueo del móvil: quien pueda abrir la app puede ver las fotos.
import * as DB from './db.js';

export const TAM_MAX_VIDEO = 200 * 1024 * 1024; // 200 MB

async function clave() {
  let r = await DB.get('keys', 'fotos');
  if (!r) {
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    r = { id: 'fotos', key };
    await DB.put('keys', r);
  }
  return r.key;
}

export async function cifrar(blob) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const datos = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await clave(), await blob.arrayBuffer());
  return { iv, datos, mime: blob.type || 'image/jpeg' };
}

export async function descifrar(registro) {
  const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: registro.iv }, await clave(), registro.datos);
  return new Blob([claro], { type: registro.mime });
}

/** Reduce la foto (máx. 1600 px, JPEG). Si algo falla, devuelve la original. */
export async function comprimirImagen(archivo, max = 1600, calidad = 0.85) {
  try {
    const bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
    const escala = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(bmp.width * escala);
    lienzo.height = Math.round(bmp.height * escala);
    lienzo.getContext('2d').drawImage(bmp, 0, 0, lienzo.width, lienzo.height);
    if (bmp.close) bmp.close();
    const blob = await new Promise((resolve) => lienzo.toBlob(resolve, 'image/jpeg', calidad));
    return blob || archivo;
  } catch (e) {
    return archivo;
  }
}
