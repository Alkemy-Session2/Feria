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
export const adminCooperativasUrl = '/admin/cooperativas';
export const adminDashboardUrl = '/admin/dashboard';
export const adminUsuariosUrl = '/admin/usuarios';

export async function api<T>(ruta: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const respuesta = await fetch('/api' + ruta, {
    method, signal, credentials: 'same-origin', cache: 'no-store',
    ...(body === undefined ? {} : {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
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
