import { generarTokenSesion, hashTokenSesion } from '../../src/shared/security/tokenSesion.js';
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

const token = generarTokenSesion();
export const cookiePrueba = `__Host-feria_sesion=${token}`;

/** Aísla los controles HTTP de Host, Origin y límites sin omitir la autenticación de la ruta. */
export function conSesionDePrueba(cooperativaId: string) {
  const dependencias = dependenciasAuthSinUso();
  dependencias.authRepository.buscarSesion = async (hash) => hash.equals(hashTokenSesion(token))
    ? { cooperativaId, cooperativaNombre: 'Prueba', sesionId: 'sesion', usuarioId: 'usuario', correo: 'a@example.test' }
    : undefined;
  return dependencias;
}
