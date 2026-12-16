import { AppError } from '../../shared/errors/AppError.js';
import type { ServicioClaves } from '../../shared/security/claves.js';
import type {
  AdminRepository,
  CooperativaAdmin,
  DashboardAdminDatos,
  UsuarioCooperativaAdmin,
} from './admin.repository.js';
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
  };
}
