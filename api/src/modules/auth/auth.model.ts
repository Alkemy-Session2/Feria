/** Duración absoluta de una sesión, sin renovación (D-03): 8 horas. */
export const DURACION_SESION_MS = 8 * 60 * 60 * 1000;

/** Vigencia de un enlace de restablecimiento de contraseña generado por un administrador: 30 minutos. */
export const DURACION_RESTABLECIMIENTO_MS = 30 * 60 * 1000;

/** Reservas de intento por ciclo: la 5.ª activa el bloqueo (D-08). */
export const MAXIMO_INTENTOS = 5;

/** Duración del bloqueo por correo (D-08): 15 minutos. */
export const DURACION_BLOQUEO_MS = 15 * 60 * 1000;

export const ROLES_USUARIO = ['comprador', 'cooperativa', 'admin'] as const;

export type RolUsuario = typeof ROLES_USUARIO[number];

/** Usuario tal como lo necesita el inicio de sesión. `claveHash` nunca sale del service. */
export interface UsuarioParaInicioSesion {
  readonly id: string;
  readonly rol: RolUsuario;
  readonly correo: string;
  readonly nombre: string | null;
  readonly apellido: string | null;
  readonly telefono: string | null;
  readonly claveHash: string;
  readonly activo: boolean;
  readonly cooperativaId: string | null;
  readonly cooperativaNombre: string | null;
  readonly cooperativaLogoUrl: string | null;
}

/** Identidad de una sesión vigente, obtenida siempre de la base y nunca de la petición. */
export interface SesionAutenticada {
  readonly sesionId: string;
  readonly usuarioId: string;
  readonly rol: RolUsuario;
  readonly correo: string;
  readonly nombre: string | null;
  readonly apellido: string | null;
  readonly telefono: string | null;
  readonly cooperativaId: string | null;
  readonly cooperativaNombre: string | null;
  readonly cooperativaLogoUrl: string | null;
}

/** Sesión verificada de un usuario con rol `cooperativa` y cooperativa asociada. */
export interface SesionCooperativa extends SesionAutenticada {
  readonly rol: 'cooperativa';
  readonly cooperativaId: string;
  readonly cooperativaNombre: string;
}

/** Representación pública de la sesión (`data` de `POST /registro`, `POST /sesion` y `GET /sesion`). */
export interface SesionRespuesta {
  readonly usuario: {
    readonly id: string;
    readonly correo: string;
    readonly rol: RolUsuario;
    readonly nombre: string | null;
    readonly apellido: string | null;
    readonly telefono: string | null;
  };
  readonly cooperativa: { readonly id: string; readonly nombre: string; readonly logoUrl: string | null } | null;
}

export function sesionARespuesta(sesion: Omit<SesionAutenticada, 'sesionId'>): SesionRespuesta {
  return {
    usuario: {
      id: sesion.usuarioId,
      correo: sesion.correo,
      rol: sesion.rol,
      nombre: sesion.nombre,
      apellido: sesion.apellido,
      telefono: sesion.telefono,
    },
    cooperativa: sesion.cooperativaId !== null && sesion.cooperativaNombre !== null
      ? { id: sesion.cooperativaId, nombre: sesion.cooperativaNombre, logoUrl: sesion.cooperativaLogoUrl }
      : null,
  };
}
