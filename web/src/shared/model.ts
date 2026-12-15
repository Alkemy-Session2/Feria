export interface Cooperativa { id: string; nombre: string }
export interface CooperativaAdmin extends Cooperativa {
  activa: boolean;
  creadaEn: string;
}
export interface UsuarioCooperativaAdmin {
  id: string;
  rol: 'cooperativa';
  cooperativaId: string;
  correo: string;
  nombre: string | null;
  apellido: string | null;
  telefono: string | null;
  creadoEn: string;
}
export type Rol = 'comprador' | 'cooperativa' | 'admin';
export interface UsuarioSesion {
  id: string;
  correo: string;
  rol: Rol;
  nombre: string | null;
  apellido: string | null;
  telefono: string | null;
}
export interface Sesion { usuario: UsuarioSesion; cooperativa: Cooperativa | null }
export interface Producto {
  id: string;
  nombre: string;
  precioCentavos: number;
  descuentoPb: number;
}
export interface Publico extends Producto { cooperativaId: string; disponible: boolean }
export interface Propio extends Producto { activo: boolean; stock: number; version: number }
export const acciones = {
  pendiente: ['confirmado', 'cancelado'],
  confirmado: ['entregado', 'cancelado'],
  entregado: [],
  cancelado: [],
} as const;
export type Estado = keyof typeof acciones;
export interface Resumen {
  id: string;
  totalCentavos: number;
  estado: Estado;
  creadoEn: string;
}
export interface Pedido extends Resumen {
  lineas: {
    productoId: string;
    nombreProducto: string;
    cantidad: number;
    precioUnitarioCentavos: number;
    descuentoPb: number;
  }[];
}
export interface Detalle extends Pedido { comprador: { nombre: string; contacto: string } }
export interface Pagina<T> {
  data: T[];
  paginacion: { limite: number; desplazamiento: number; siguienteDesplazamiento: number | null };
}
