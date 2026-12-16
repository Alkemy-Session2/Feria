import type { SesionAutenticada, UsuarioParaInicioSesion } from './auth.model.js';

/** Resultado de reservar un intento de inicio de sesión para un correo. */
export type ResultadoReserva =
  | { readonly tipo: 'reservada'; readonly ciclo: string; readonly intentos: number }
  | { readonly tipo: 'bloqueado'; readonly hasta: Date };

/** Datos para completar un inicio de sesión correcto. */
export interface CompletarInicioSesion {
  readonly correo: string;
  /** Ciclo de la reserva con la que se verificó la contraseña. */
  readonly ciclo: string;
  /** Ciclo nuevo si hay que reiniciar el contador. */
  readonly cicloNuevo: string;
  readonly ahora: Date;
  readonly usuarioId: string;
  /** Hash con el que se verificó la contraseña: si cambió durante scrypt, no se crea la sesión. */
  readonly claveHash: string;
  readonly sesionId: string;
  /** SHA-256 del token: el token nunca llega a la base. */
  readonly tokenHash: Buffer;
  readonly expiraEn: Date;
  /** Hash del token de la cookie que traía la petición, para descartar esa sesión (fijación de sesión). */
  readonly tokenHashAnterior?: Buffer;
}

export type ResultadoCompletar =
  | { readonly tipo: 'creada' }
  | { readonly tipo: 'bloqueado'; readonly hasta: Date }
  /** El usuario se eliminó, se desactivó o cambió su correo o contraseña mientras se verificaba. */
  | { readonly tipo: 'usuario_no_vigente' };

/** Datos para registrar un usuario con rol `comprador` y abrir su sesión inicial. */
export interface RegistrarComprador {
  readonly usuarioId: string;
  readonly correo: string;
  readonly nombre: string;
  readonly apellido: string;
  readonly telefono: string | null;
  readonly claveHash: string;
  readonly ahora: Date;
  readonly sesionId: string;
  readonly tokenHash: Buffer;
  readonly expiraEn: Date;
  readonly tokenHashAnterior?: Buffer;
}

export type ResultadoRegistro =
  | { readonly tipo: 'creado' }
  | { readonly tipo: 'correo_duplicado' };

export interface ActualizarPerfilDatos {
  readonly usuarioId: string;
  readonly nombre?: string | null;
  readonly apellido?: string | null;
  readonly telefono?: string | null;
  readonly ahora: Date;
}

export type ResultadoPerfil =
  | { readonly tipo: 'actualizado'; readonly perfil: Omit<SesionAutenticada, 'sesionId'> }
  | { readonly tipo: 'usuario_no_vigente' };

export interface ActualizarClaveDatos {
  readonly usuarioId: string;
  readonly sesionActualId: string;
  readonly claveHashAnterior: string;
  readonly claveHashNueva: string;
  readonly ahora: Date;
}

export interface RestablecerClaveDatos {
  /** SHA-256 del token del enlace. */
  readonly tokenHash: Buffer;
  readonly claveHashNueva: string;
  readonly ahora: Date;
}

/**
 * Persistencia de la autenticación: usuarios, sesiones e `intentos_login`. Cada método es una
 * sentencia atómica o una transacción corta; ninguno se ejecuta durante scrypt.
 */
export interface AuthRepository {
  buscarUsuarioPorCorreo(correo: string): Promise<UsuarioParaInicioSesion | undefined>;
  /**
   * Reserva atómicamente un intento antes de verificar la contraseña. Con un bloqueo vigente no
   * reserva. Con el bloqueo vencido empieza un ciclo nuevo (`cicloNuevo`). La reserva número
   * `MAXIMO_INTENTOS` del ciclo fija el bloqueo provisional.
   */
  reservarIntento(correo: string, ahora: Date, cicloNuevo: string): Promise<ResultadoReserva>;
  /**
   * Devuelve una reserva cuya verificación no se ejecutó (`SERVICE_BUSY`), solo dentro de su ciclo y
   * sin dejar el contador negativo. Si quedan menos de `MAXIMO_INTENTOS`, levanta el bloqueo provisional.
   */
  devolverIntento(correo: string, ciclo: string, ahora: Date): Promise<void>;
  /**
   * En una transacción con la fila de intentos bloqueada: mismo ciclo, reinicia contador y bloqueo;
   * otro ciclo con bloqueo vigente, no crea la sesión; otro ciclo sin bloqueo, crea la sesión sin
   * tocar el contador. Antes de escribir, vuelve a leer el usuario (`FOR SHARE`): si ya no existe,
   * está inactivo o cambió el correo o el hash, no escribe nada. Además borra las sesiones vencidas
   * del usuario y la de la cookie anterior.
   */
  completarInicioSesion(datos: CompletarInicioSesion): Promise<ResultadoCompletar>;
  /** Crea un usuario `comprador` y su sesión inicial en una transacción. */
  registrarComprador(datos: RegistrarComprador): Promise<ResultadoRegistro>;
  /** Sesión vigente de un usuario activo. Una sesión vencida o de un usuario inactivo se borra. */
  buscarSesion(tokenHash: Buffer, ahora: Date): Promise<SesionAutenticada | undefined>;
  actualizarPerfil(datos: ActualizarPerfilDatos): Promise<ResultadoPerfil>;
  buscarClaveHashPorId(usuarioId: string): Promise<string | undefined>;
  actualizarClave(datos: ActualizarClaveDatos): Promise<'actualizada' | 'usuario_no_vigente'>;
  eliminarSesion(sesionId: string): Promise<void>;
  /** Indica si existe un enlace sin usar, no vencido y de un usuario activo. Solo lectura, para evitar scrypt en vano. */
  restablecimientoVigente(tokenHash: Buffer, ahora: Date): Promise<boolean>;
  /**
   * En una transacción con el enlace bloqueado: si sigue sin usar, no venció y el usuario está activo,
   * guarda la clave nueva, marca el enlace como usado, borra todas las sesiones del usuario y su bloqueo
   * por intentos fallidos. Si no, no escribe nada y devuelve `token_invalido`.
   */
  restablecerClave(datos: RestablecerClaveDatos): Promise<'restablecida' | 'token_invalido'>;
}
