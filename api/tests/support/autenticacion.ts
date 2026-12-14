import type { AuthRepository } from '../../src/modules/auth/auth.repository.js';
import type { ServicioClaves } from '../../src/shared/security/claves.js';

const sinUso = (): never => {
  throw new Error('La prueba no usa la autenticación.');
};

/**
 * Dependencias de autenticación para las pruebas que no usan `/api/auth`: cualquier uso falla, así
 * una prueba no puede depender de ellas sin declararlo. La cookie usa `Secure`, el valor predeterminado.
 */
export function dependenciasAuthSinUso(): {
  readonly authRepository: AuthRepository;
  readonly servicioClaves: ServicioClaves;
  readonly sesionCookieSegura: boolean;
} {
  return {
    authRepository: {
      buscarUsuarioPorCorreo: sinUso,
      reservarIntento: sinUso,
      devolverIntento: sinUso,
      completarInicioSesion: sinUso,
      buscarSesion: sinUso,
      eliminarSesion: sinUso,
    },
    servicioClaves: { hashear: sinUso, verificar: sinUso, verificarSinUsuario: sinUso },
    sesionCookieSegura: true,
  };
}
