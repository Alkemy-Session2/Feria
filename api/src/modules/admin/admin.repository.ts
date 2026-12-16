import type { Pedido } from '../pedidos/pedido.model.js';
import type { ProductoPropio } from '../productos/productos.repository.js';

/** Cooperativa tal como la administra el rol `admin`. */
export interface CooperativaAdmin {
  readonly id: string;
  readonly nombre: string;
  readonly activa: boolean;
  readonly creadaEn: Date;
}

/** Producto con los datos de su sucursal para el tablero de administración. */
export interface ProductoDashboardAdmin extends ProductoPropio {
  readonly cooperativaId: string;
  readonly cooperativaNombre: string;
}

/** Pedido con sus líneas y datos del comprador para supervisión en el tablero de administración. */
export interface PedidoDashboardAdmin extends Pedido {
  readonly cooperativaNombre: string;
}

/** Vista consolidada del tablero de administración (todas las sucursales o una filtrada). */
export interface DashboardAdminDatos {
  readonly cooperativas: readonly CooperativaAdmin[];
  readonly productos: readonly ProductoDashboardAdmin[];
  readonly pedidos: readonly PedidoDashboardAdmin[];
}

/** Usuario de cooperativa creado desde `/api/admin/usuarios` (sin hash). */
export interface UsuarioCooperativaAdmin {
  readonly id: string;
  readonly correo: string;
  readonly rol: 'cooperativa';
  readonly cooperativaId: string;
  readonly nombre: string | null;
  readonly apellido: string | null;
  readonly telefono: string | null;
  readonly activo: boolean;
  readonly creadoEn: Date;
}

export interface CrearUsuarioCooperativaDatos {
  readonly id: string;
  readonly cooperativaId: string;
  readonly correo: string;
  readonly nombre: string | null;
  readonly apellido: string | null;
  readonly telefono: string | null;
  readonly claveHash: string;
  readonly ahora: Date;
}

export type ResultadoCrearCooperativa =
  | { readonly tipo: 'creada'; readonly cooperativa: CooperativaAdmin }
  | { readonly tipo: 'nombre_duplicado' };

export type ResultadoEditarCooperativa =
  | { readonly tipo: 'actualizada'; readonly cooperativa: CooperativaAdmin }
  | { readonly tipo: 'no_encontrada' }
  | { readonly tipo: 'nombre_duplicado' };

export type ResultadoCrearUsuarioCooperativa =
  | { readonly tipo: 'creado'; readonly usuario: UsuarioCooperativaAdmin }
  | { readonly tipo: 'cooperativa_inexistente' }
  | { readonly tipo: 'correo_duplicado' };

/** Enlace de restablecimiento a guardar. Solo el SHA-256 del token, nunca el token. */
export interface CrearRestablecimientoDatos {
  readonly id: string;
  readonly correo: string;
  readonly tokenHash: Buffer;
  /** Administrador que lo genera. */
  readonly creadoPor: string;
  readonly ahora: Date;
  readonly expiraEn: Date;
}

/** Persistencia de administración global de cooperativas y sus usuarios. */
export interface AdminRepository {
  listarCooperativas(): Promise<CooperativaAdmin[]>;
  obtenerDashboard(cooperativaId: string | null): Promise<DashboardAdminDatos>;
  crearCooperativa(id: string, nombre: string, activa: boolean, ahora: Date): Promise<ResultadoCrearCooperativa>;
  editarCooperativa(id: string, datos: { readonly nombre?: string; readonly activa?: boolean }): Promise<ResultadoEditarCooperativa>;
  crearUsuarioCooperativa(datos: CrearUsuarioCooperativaDatos): Promise<ResultadoCrearUsuarioCooperativa>;
  /**
   * En una transacción: busca un usuario activo `comprador` o `cooperativa` con ese correo, borra sus
   * enlaces sin usar y guarda el nuevo. Un correo inexistente, inactivo o de un `admin` devuelve
   * `usuario_inexistente` sin escribir nada.
   */
  crearRestablecimiento(datos: CrearRestablecimientoDatos): Promise<'creado' | 'usuario_inexistente'>;
}
