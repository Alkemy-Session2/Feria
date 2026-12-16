export interface ErrorDetalle {
  readonly field: string;
  readonly message: string;
}

export class Fallo extends Error {
  constructor(
    readonly code: string,
    mensaje: string,
    readonly details?: readonly ErrorDetalle[],
  ) {
    super(mensaje);
  }
}

export function mensaje(error: unknown) {
  return error instanceof Fallo ? error.message : 'No pudimos conectar con la feria. Revisá tu conexión.';
}

export const sesionUrl = '/auth/sesion';
export const registroUrl = '/auth/registro';
export const perfilUrl = '/auth/perfil';
export const cambiarClaveUrl = '/auth/clave';
export const restablecerClaveUrl = '/auth/clave/restablecer';
export const adminRestablecimientosUrl = '/admin/restablecimientos';
export const adminCooperativasUrl = '/admin/cooperativas';
export const adminDashboardUrl = '/admin/dashboard';
export const adminUsuariosUrl = '/admin/usuarios';
export const cooperativaLogoUrl = '/cooperativa/logo';
export const cooperativaImagenesUrl = '/cooperativa/imagenes';

const TIPOS_IMAGEN_ADMITIDOS = new Set(['image/jpeg', 'image/png', 'image/webp']);
const LIMITE_IMAGEN_BYTES = 2 * 1024 * 1024;

async function leerRespuesta<T>(respuesta: Response, ruta: string, signal?: AbortSignal): Promise<T> {
  if (respuesta.status === 204) return undefined as T;
  const resultado = await respuesta.json();
  if (!respuesta.ok) {
    if (resultado.code === 'AUTHENTICATION_REQUIRED' && ruta !== sesionUrl && !signal?.aborted) {
      window.dispatchEvent(new Event('sesion-vencida'));
    }
    const espera = respuesta.headers.get('Retry-After');
    throw new Fallo(
      resultado.code,
      resultado.message + (espera ? ' Reintentá en ' + espera + ' s.' : ''),
      Array.isArray(resultado.details) ? resultado.details : undefined,
    );
  }
  return resultado;
}

export async function api<T>(ruta: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const respuesta = await fetch('/api' + ruta, {
    method, signal, credentials: 'same-origin', cache: 'no-store',
    ...(body === undefined ? {} : {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  return leerRespuesta<T>(respuesta, ruta, signal);
}

/** Valida tipo/peso y sube una imagen binaria a Cloudinary vía la API de cooperativa. */
export async function subirImagen(archivo: File): Promise<string> {
  const tipo = archivo.type.toLowerCase();
  if (!TIPOS_IMAGEN_ADMITIDOS.has(tipo)) {
    throw new Fallo('VALIDATION_ERROR', 'Elegí una imagen JPEG, PNG o WebP.');
  }
  if (archivo.size === 0 || archivo.size > LIMITE_IMAGEN_BYTES) {
    throw new Fallo('PAYLOAD_TOO_LARGE', 'La imagen debe pesar entre 1 byte y 2 MB.');
  }
  const respuesta = await fetch('/api' + cooperativaImagenesUrl, {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'Content-Type': tipo },
    body: archivo,
  });
  const resultado = await leerRespuesta<{ data: { imagenUrl: string } }>(respuesta, cooperativaImagenesUrl);
  return resultado.data.imagenUrl;
}
