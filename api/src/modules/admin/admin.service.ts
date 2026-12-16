import { AppError } from '../../shared/errors/AppError.js';
import type { ServicioClaves } from '../../shared/security/claves.js';
import type {
  AdminRepository,
  CooperativaAdmin,
  DashboardAdminDatos,
  UsuarioCooperativaAdmin,
} from './admin.repository.js';
import { generarTokenSesion, hashTokenSesion } from '../../shared/security/tokenSesion.js';
import { DURACION_RESTABLECIMIENTO_MS } from '../auth/auth.model.js';
import type { CrearCooperativaDto, CrearUsuarioCooperativaDto, EditarCooperativaDto } from './admin.schemas.js';

export interface AdminServiceDependencies {
  readonly adminRepository: AdminRepository;
  readonly servicioClaves: ServicioClaves;
  readonly now: () => Date;
  readonly generateId: () => string;
}

export interface AdminService {
  listarCooperativas(): Promise<CooperativaAdmin[]>;
  obtenerDashboard(cooperativaId: string | null): Promise<DashboardAdminDatos>;
  crearCooperativa(dto: CrearCooperativaDto): Promise<CooperativaAdmin>;
  editarCooperativa(id: string, dto: EditarCooperativaDto): Promise<CooperativaAdmin>;
  crearUsuarioCooperativa(dto: CrearUsuarioCooperativaDto): Promise<UsuarioCooperativaAdmin>;
  /**
   * Genera un enlace de restablecimiento de un solo uso para la cuenta `correo`. El token se devuelve
   * una sola vez (para que el administrador se lo entregue al usuario) y solo se guarda su SHA-256.
   */
  generarRestablecimiento(correo: string, adminId: string): Promise<RestablecimientoGenerado>;
}

export interface RestablecimientoGenerado {
  readonly token: string;
  readonly expiraEn: Date;
}

/** Casos de uso de administración global. No conoce Express ni PostgreSQL. */
export function createAdminService(dependencies: AdminServiceDependencies): AdminService {
  const { adminRepository, servicioClaves, now, generateId } = dependencies;

  return {
    listarCooperativas() {
      return adminRepository.listarCooperativas();
    },

    obtenerDashboard(cooperativaId) {
      return adminRepository.obtenerDashboard(cooperativaId);
    },

    async crearCooperativa(dto) {
      const resultado = await adminRepository.crearCooperativa(generateId(), dto.nombre, dto.activa, now());

      if (resultado.tipo === 'nombre_duplicado') {
        throw new AppError('COOPERATIVE_NAME_CONFLICT');
      }

      return resultado.cooperativa;
    },

    async editarCooperativa(id, dto) {
      const resultado = await adminRepository.editarCooperativa(id, {
        ...(dto.nombre === undefined ? {} : { nombre: dto.nombre }),
        ...(dto.activa === undefined ? {} : { activa: dto.activa }),
      });

      if (resultado.tipo === 'no_encontrada') {
        throw new AppError('COOPERATIVE_NOT_FOUND');
      }

      if (resultado.tipo === 'nombre_duplicado') {
        throw new AppError('COOPERATIVE_NAME_CONFLICT');
      }

      return resultado.cooperativa;
    },

    async crearUsuarioCooperativa(dto) {
      const claveHash = await servicioClaves.hashear(dto.clave);
      const resultado = await adminRepository.crearUsuarioCooperativa({
        id: generateId(),
        cooperativaId: dto.cooperativaId,
        correo: dto.correo,
        nombre: dto.nombre ?? null,
        apellido: dto.apellido ?? null,
        telefono: dto.telefono ?? null,
        claveHash,
        ahora: now(),
      });

      if (resultado.tipo === 'cooperativa_inexistente') {
        throw new AppError('COOPERATIVE_NOT_FOUND');
      }

      if (resultado.tipo === 'correo_duplicado') {
        throw new AppError('EMAIL_ALREADY_EXISTS');
      }

      return resultado.usuario;
    },

    async generarRestablecimiento(correo, adminId) {
      const token = generarTokenSesion();
      const ahora = now();
      const expiraEn = new Date(ahora.getTime() + DURACION_RESTABLECIMIENTO_MS);
      const resultado = await adminRepository.crearRestablecimiento({
        id: generateId(),
        correo,
        tokenHash: hashTokenSesion(token),
        creadoPor: adminId,
        ahora,
        expiraEn,
      });

      if (resultado === 'usuario_inexistente') {
        throw new AppError('USER_NOT_FOUND');
      }

      return { token, expiraEn };
    },
  };
}
