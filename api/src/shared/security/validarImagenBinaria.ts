import { AppError } from '../errors/AppError.js';

export const TIPOS_IMAGEN_ADMITIDOS = ['image/jpeg', 'image/png', 'image/webp'] as const;

export type TipoImagenAdmitido = typeof TIPOS_IMAGEN_ADMITIDOS[number];

/** Tamaño máximo permitido para subir imágenes desde la API (2 MB). */
export const LIMITE_IMAGEN_BYTES = 2 * 1024 * 1024;

export const MENSAJE_IMAGEN_INVALIDA = 'La imagen debe ser un archivo JPEG, PNG o WebP válido de hasta 2 MB.';
export const MENSAJE_TIPO_IMAGEN_NO_ADMITIDO = 'La imagen debe enviarse como image/jpeg, image/png o image/webp sin compresión.';

const FIRMA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const FORMATO_URL_CLOUDINARY = /^https:\/\/res\.cloudinary\.com\/[^?#\s]+(?:[?#][^\s]*)?$/;

/** Extrae el tipo MIME admitido del encabezado `Content-Type`, o `undefined` si no coincide. */
export function parsearTipoImagen(contentType: string | undefined): TipoImagenAdmitido | undefined {
  if (contentType === undefined) {
    return undefined;
  }

  const base = contentType.split(';')[0]?.trim().toLowerCase();
  return TIPOS_IMAGEN_ADMITIDOS.find((tipo) => tipo === base);
}

/** Verifica tamaño (> 0 y <= 2 MB) y coincidencia exacta de magic bytes con `tipo`. */
export function esContenidoImagenValido(buffer: Buffer, tipo: TipoImagenAdmitido): boolean {
  if (buffer.length === 0 || buffer.length > LIMITE_IMAGEN_BYTES) {
    return false;
  }

  if (tipo === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (tipo === 'image/png') {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(FIRMA_PNG);
  }

  return buffer.length >= 12
    && buffer.subarray(0, 4).toString('ascii') === 'RIFF'
    && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
}

/** Lanza `400 VALIDATION_ERROR` si el buffer no coincide con el tipo de imagen declarado. */
export function validarContenidoImagen(buffer: Buffer, tipo: TipoImagenAdmitido): void {
  if (!esContenidoImagenValido(buffer, tipo)) {
    throw new AppError('VALIDATION_ERROR', {
      details: [{ field: 'imagen', message: MENSAJE_IMAGEN_INVALIDA }],
    });
  }
}

/** Verifica que `valor` sea una URL HTTPS canónica de Cloudinary (`https://res.cloudinary.com/...`) de hasta 500 caracteres. */
export function esUrlCloudinaryValida(valor: string): boolean {
  if ([...valor].length > 500 || /[\p{Cc}\p{Cs}]/u.test(valor) || !FORMATO_URL_CLOUDINARY.test(valor)) {
    return false;
  }

  try {
    const url = new URL(valor);
    return url.protocol === 'https:'
      && url.hostname === 'res.cloudinary.com'
      && url.port === ''
      && url.username === ''
      && url.password === ''
      && url.pathname.length > 1;
  } catch {
    return false;
  }
}
