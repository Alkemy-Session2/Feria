import { generarTokenSesion, hashTokenSesion } from '../../src/shared/security/tokenSesion.js';
import type { AdminRepository } from '../../src/modules/admin/admin.repository.js';
import type { RolUsuario } from '../../src/modules/auth/auth.model.js';
import type { AuthRepository } from '../../src/modules/auth/auth.repository.js';
import type { ServicioClaves } from '../../src/shared/security/claves.js';
import type { ServicioImagenes } from '../../src/infrastructure/cloudinary/cloudinary.service.js';
import type { PasarelaPagos } from '../../src/infrastructure/mercadopago/mercadopago.service.js';

const sinUso = (): never => {
  throw new Error('La prueba no usa la autenticación.');
};

/**
 * Dependencias de autenticación para las pruebas que no usan `/api/auth`: cualquier uso falla, así
 * una prueba no puede depender de ellas sin declararlo. La cookie usa `Secure`, el valor predeterminado.
 */
export function dependenciasAuthSinUso(): {
  readonly adminRepository: AdminRepository;
  readonly authRepository: AuthRepository;
  readonly servicioClaves: ServicioClaves;
  readonly servicioImagenes: ServicioImagenes;
  readonly pasarelaPagos: PasarelaPagos;
  readonly sesionCookieSegura: boolean;
} {
  return {
    adminRepository: {
      listarCooperativas: sinUso,
      obtenerDashboard: sinUso,
      crearCooperativa: sinUso,
      editarCooperativa: sinUso,
      crearUsuarioCooperativa: sinUso,
      crearRestablecimiento: sinUso,
    },
    authRepository: {
      buscarUsuarioPorCorreo: sinUso,
      reservarIntento: sinUso,
      devolverIntento: sinUso,
      completarInicioSesion: sinUso,
      registrarComprador: sinUso,
      buscarSesion: sinUso,
      actualizarPerfil: sinUso,
      buscarClaveHashPorId: sinUso,
      actualizarClave: sinUso,
      eliminarSesion: sinUso,
      restablecimientoVigente: sinUso,
      restablecerClave: sinUso,
    },
    servicioClaves: { hashear: sinUso, verificar: sinUso, verificarSinUsuario: sinUso },
    servicioImagenes: { subirImagenCooperativa: sinUso },
    pasarelaPagos: { crearPreferencia: sinUso, consultarPago: sinUso, verificarFirmaWebhook: sinUso },
    sesionCookieSegura: true,
  };
}

const token = generarTokenSesion();
export const cookiePrueba = `__Host-feria_sesion=${token}`;

/** Aísla los controles HTTP de Host, Origin y límites sin omitir la autenticación de la ruta. */
export function conSesionDePrueba(cooperativaId: string) {
  return conSesionDeRol('cooperativa', cooperativaId);
}

/** Sesión de prueba con el rol indicado. */
export function conSesionDeRol(rol: RolUsuario, cooperativaId: string | null = null) {
  const dependencias = dependenciasAuthSinUso();
  dependencias.authRepository.buscarSesion = async (hash) => hash.equals(hashTokenSesion(token))
    ? {
      rol,
      cooperativaId,
      cooperativaNombre: cooperativaId === null ? null : 'Prueba',
      cooperativaLogoUrl: null,
      sesionId: 'sesion',
      usuarioId: 'usuario',
      correo: 'a@example.test',
      nombre: rol === 'comprador' ? 'Ana' : null,
      apellido: rol === 'comprador' ? 'Prueba' : null,
      telefono: null,
    }
    : undefined;
  return dependencias;
}
