/** Duración absoluta de una sesión, sin renovación (D-03): 8 horas. */
export const DURACION_SESION_MS = 8 * 60 * 60 * 1000;

/** Reservas de intento por ciclo: la 5.ª activa el bloqueo (D-08). */
export const MAXIMO_INTENTOS = 5;

/** Duración del bloqueo por correo (D-08): 15 minutos. */
export const DURACION_BLOQUEO_MS = 15 * 60 * 1000;

/** Usuario tal como lo necesita el inicio de sesión. `claveHash` nunca sale del service. */
export interface UsuarioParaInicioSesion {
  readonly id: string;
  readonly correo: string;
  readonly claveHash: string;
  readonly activo: boolean;
  readonly cooperativaId: string;
  readonly cooperativaNombre: string;
}

/** Identidad de una sesión vigente, obtenida siempre de la base y nunca de la petición. */
export interface SesionAutenticada {
  readonly sesionId: string;
  readonly usuarioId: string;
  readonly correo: string;
  readonly cooperativaId: string;
  readonly cooperativaNombre: string;
}

/** Representación pública de la sesión (`data` de `POST` y `GET /api/auth/sesion`). */
export interface SesionRespuesta {
  readonly usuario: { readonly id: string; readonly correo: string };
  readonly cooperativa: { readonly id: string; readonly nombre: string };
}

export function sesionARespuesta(sesion: Omit<SesionAutenticada, 'sesionId'>): SesionRespuesta {
  return {
    usuario: { id: sesion.usuarioId, correo: sesion.correo },
    cooperativa: { id: sesion.cooperativaId, nombre: sesion.cooperativaNombre },
  };
}
