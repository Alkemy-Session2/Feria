import { AppError } from '../../shared/errors/AppError.js';
import type { ServicioClaves } from '../../shared/security/claves.js';
import { generarTokenSesion, hashTokenSesion } from '../../shared/security/tokenSesion.js';
import { DURACION_SESION_MS, sesionARespuesta, type SesionAutenticada, type SesionRespuesta } from './auth.model.js';
import type { AuthRepository } from './auth.repository.js';
import type { ActualizarPerfilDto, CambiarClaveDto, InicioSesionDto, RegistroDto, RestablecerClaveDto } from './auth.schemas.js';

export interface AuthServiceDependencies {
  readonly authRepository: AuthRepository;
  readonly servicioClaves: ServicioClaves;
  readonly now: () => Date;
  readonly generateId: () => string;
}

/** Sesión recién creada. El token solo viaja en la cookie; nunca en el cuerpo ni en registros. */
export interface SesionCreada {
  readonly token: string;
  readonly respuesta: SesionRespuesta;
}

export interface AuthService {
  /** `tokenHashAnterior`: hash del token de la cookie que traía la petición, si era válido. */
  iniciarSesion(dto: InicioSesionDto, tokenHashAnterior?: Buffer): Promise<SesionCreada>;
  /** Registra un usuario `comprador` y crea su sesión inicial. */
  registrarComprador(dto: RegistroDto, tokenHashAnterior?: Buffer): Promise<SesionCreada>;
  /** Actualiza nombre, apellido y/o teléfono del usuario de la sesión vigente. */
  actualizarPerfil(sesion: SesionAutenticada, dto: ActualizarPerfilDto): Promise<SesionRespuesta>;
  /** Cambia la contraseña tras verificar la contraseña actual y revoca otras sesiones. */
  cambiarClave(sesion: SesionAutenticada, dto: CambiarClaveDto): Promise<void>;
  cerrarSesion(sesionId: string): Promise<void>;
  /**
   * Cambia la contraseña con un enlace generado por un administrador. Inválido, vencido, usado o de un
   * usuario inactivo responden igual: `RESET_TOKEN_INVALID`. Cierra todas las sesiones del usuario.
   */
  restablecerClave(dto: RestablecerClaveDto): Promise<void>;
}

/** Segundos enteros hasta `hasta`, redondeados hacia arriba y nunca menos de 1. */
function segundosHasta(hasta: Date, ahora: Date): number {
  return Math.max(1, Math.ceil((hasta.getTime() - ahora.getTime()) / 1000));
}

function bloqueado(hasta: Date, ahora: Date): AppError {
  // Mismo código y mensaje que el límite por origen de conexión: no revela cuál se alcanzó.
  return new AppError('TOO_MANY_REQUESTS', { retryAfterSegundos: segundosHasta(hasta, ahora) });
}

function esServicioOcupado(error: unknown): boolean {
  return error instanceof AppError && error.code === 'SERVICE_BUSY';
}

/**
 * Inicio y cierre de sesión. No conoce Express ni PostgreSQL.
 *
 * Inicio de sesión (D-08 y decisiones de RF1.5):
 * 1. Reserva atómicamente un intento para el correo; con un bloqueo vigente, `429` sin evaluar.
 * 2. Verifica la contraseña con scrypt, sin conexión abierta. Un correo inexistente pasa por la
 *    derivación ficticia; un usuario inactivo o un hash almacenado inválido también se verifican.
 * 3. Si scrypt responde `SERVICE_BUSY`, devuelve la reserva una sola vez y propaga el `503`.
 * 4. Un fallo no escribe nada: ya quedó contado al reservar. Inexistente, inactivo, contraseña
 *    incorrecta y hash inválido responden igual: `INVALID_CREDENTIALS`.
 * 5. Un éxito crea la sesión y, si el ciclo sigue siendo el de la reserva, reinicia el contador. Si
 *    el usuario dejó de existir, se desactivó o cambió su correo o contraseña durante scrypt, responde
 *    `INVALID_CREDENTIALS` sin escribir nada (el intento queda contado).
 */
export function createAuthService(dependencies: AuthServiceDependencies): AuthService {
  const { authRepository, servicioClaves, now, generateId } = dependencies;

  return {
    async iniciarSesion(dto, tokenHashAnterior) {
      const reserva = await authRepository.reservarIntento(dto.correo, now(), generateId());

      if (reserva.tipo === 'bloqueado') {
        throw bloqueado(reserva.hasta, now());
      }

      // Una reserva se devuelve como máximo una vez dentro de este flujo.
      let devuelta = false;
      const devolver = async (): Promise<void> => {
        if (!devuelta) {
          devuelta = true;
          await authRepository.devolverIntento(dto.correo, reserva.ciclo, now());
        }
      };

      const usuario = await authRepository.buscarUsuarioPorCorreo(dto.correo);
      let resultado: Awaited<ReturnType<ServicioClaves['verificar']>>;

      try {
        resultado = usuario === undefined
          ? await servicioClaves.verificarSinUsuario(dto.clave)
          : await servicioClaves.verificar(dto.clave, usuario.claveHash);
      } catch (error) {
        if (esServicioOcupado(error)) {
          await devolver();
        }

        throw error;
      }

      if (resultado === 'hash_almacenado_invalido') {
        // Solo el código: nunca el correo ni el valor almacenado.
        console.error({ code: 'STORED_PASSWORD_HASH_INVALID' });
      }

      if (usuario === undefined || !usuario.activo || resultado !== 'valida') {
        throw new AppError('INVALID_CREDENTIALS');
      }

      const token = generarTokenSesion();
      const ahora = now();
      const completado = await authRepository.completarInicioSesion({
        correo: dto.correo,
        ciclo: reserva.ciclo,
        cicloNuevo: generateId(),
        ahora,
        usuarioId: usuario.id,
        claveHash: usuario.claveHash,
        sesionId: generateId(),
        tokenHash: hashTokenSesion(token),
        expiraEn: new Date(ahora.getTime() + DURACION_SESION_MS),
        ...(tokenHashAnterior === undefined ? {} : { tokenHashAnterior }),
      });

      if (completado.tipo === 'bloqueado') {
        throw bloqueado(completado.hasta, ahora);
      }

      if (completado.tipo === 'usuario_no_vigente') {
        // Misma respuesta que cualquier credencial inválida: no revela el motivo.
        throw new AppError('INVALID_CREDENTIALS');
      }

      return {
        token,
        respuesta: sesionARespuesta({
          usuarioId: usuario.id,
          rol: usuario.rol,
          correo: usuario.correo,
          nombre: usuario.nombre,
          apellido: usuario.apellido,
          telefono: usuario.telefono,
          cooperativaId: usuario.cooperativaId,
          cooperativaNombre: usuario.cooperativaNombre,
          cooperativaLogoUrl: usuario.cooperativaLogoUrl,
        }),
      };
    },

    async registrarComprador(dto, tokenHashAnterior) {
      const claveHash = await servicioClaves.hashear(dto.clave);
      const token = generarTokenSesion();
      const ahora = now();
      const usuarioId = generateId();
      const telefono = dto.telefono ?? null;

      const resultado = await authRepository.registrarComprador({
        usuarioId,
        correo: dto.correo,
        nombre: dto.nombre,
        apellido: dto.apellido,
        telefono,
        claveHash,
        ahora,
        sesionId: generateId(),
        tokenHash: hashTokenSesion(token),
        expiraEn: new Date(ahora.getTime() + DURACION_SESION_MS),
        ...(tokenHashAnterior === undefined ? {} : { tokenHashAnterior }),
      });

      if (resultado.tipo === 'correo_duplicado') {
        throw new AppError('EMAIL_ALREADY_EXISTS');
      }

      return {
        token,
        respuesta: sesionARespuesta({
          usuarioId,
          rol: 'comprador',
          correo: dto.correo,
          nombre: dto.nombre,
          apellido: dto.apellido,
          telefono,
          cooperativaId: null,
          cooperativaNombre: null,
          cooperativaLogoUrl: null,
        }),
      };
    },

    async actualizarPerfil(sesion, dto) {
      if (sesion.rol === 'comprador') {
        const errores = [
          ...(dto.nombre === null ? [{ field: 'nombre', message: 'Campo obligatorio.' }] : []),
          ...(dto.apellido === null ? [{ field: 'apellido', message: 'Campo obligatorio.' }] : []),
        ];
        if (errores.length > 0) {
          throw new AppError('VALIDATION_ERROR', { details: errores });
        }
      }

      const resultado = await authRepository.actualizarPerfil({
        usuarioId: sesion.usuarioId,
        ...dto,
        ahora: now(),
      });

      if (resultado.tipo === 'usuario_no_vigente') {
        throw new AppError('AUTHENTICATION_REQUIRED');
      }

      return sesionARespuesta(resultado.perfil);
    },

    async cambiarClave(sesion, dto) {
      const claveHashActual = await authRepository.buscarClaveHashPorId(sesion.usuarioId);

      if (claveHashActual === undefined) {
        throw new AppError('AUTHENTICATION_REQUIRED');
      }

      const verificacion = await servicioClaves.verificar(dto.claveActual, claveHashActual);

      if (verificacion !== 'valida') {
        throw new AppError('INVALID_CREDENTIALS');
      }

      const claveHashNueva = await servicioClaves.hashear(dto.claveNueva);
      const resultado = await authRepository.actualizarClave({
        usuarioId: sesion.usuarioId,
        sesionActualId: sesion.sesionId,
        claveHashAnterior: claveHashActual,
        claveHashNueva,
        ahora: now(),
      });

      if (resultado === 'usuario_no_vigente') {
        throw new AppError('INVALID_CREDENTIALS');
      }
    },

    async cerrarSesion(sesionId) {
      await authRepository.eliminarSesion(sesionId);
    },

    async restablecerClave(dto) {
      const tokenHash = hashTokenSesion(dto.token);

      // Lectura previa: un enlace inválido no consume una derivación de scrypt.
      if (!await authRepository.restablecimientoVigente(tokenHash, now())) {
        throw new AppError('RESET_TOKEN_INVALID');
      }

      const claveHashNueva = await servicioClaves.hashear(dto.claveNueva);
      const resultado = await authRepository.restablecerClave({ tokenHash, claveHashNueva, ahora: now() });

      if (resultado === 'token_invalido') {
        throw new AppError('RESET_TOKEN_INVALID');
      }
    },
  };
}
