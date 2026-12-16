export const RUBROS_PRODUCTO = [
  'alimentos',
  'bebidas',
  'artesanias',
  'textiles',
  'cosmetica_natural',
  'otros',
] as const;

export type RubroProducto = typeof RUBROS_PRODUCTO[number];

export const ETIQUETAS_RUBRO: Readonly<Record<RubroProducto, string>> = {
  alimentos: 'Alimentos',
  bebidas: 'Bebidas',
  artesanias: 'Artesanías',
  textiles: 'Textiles',
  cosmetica_natural: 'Cosmética natural',
  otros: 'Otros',
};

export interface Cooperativa {
  id: string;
  nombre: string;
  logoUrl?: string | null;
}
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
  descripcion?: string | null;
  rubro?: RubroProducto;
  unidad?: string;
  imagenUrl?: string | null;
  precioCentavos: number;
  descuentoPb: number;
}
export interface Publico extends Producto { cooperativaId: string; disponible: boolean }
export interface ProductoDetalle extends Publico { cooperativa: Cooperativa }
export interface Propio extends Producto { activo: boolean; stock: number; version: number }
export const acciones = {
  pendiente: ['confirmado', 'cancelado'],
  confirmado: ['entregado', 'cancelado'],
  entregado: [],
  cancelado: [],
} as const;
export type Estado = keyof typeof acciones;
export type MedioPago = 'efectivo' | 'mercadopago';
export type EstadoPago = 'pendiente' | 'aprobado' | 'rechazado';
export interface Resumen {
  id: string;
  totalCentavos: number;
  estado: Estado;
  medioPago: MedioPago;
  estadoPago: EstadoPago;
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
export interface ResumenComprador extends Resumen { cooperativaNombre: string }
export interface DetalleComprador extends Detalle { cooperativaNombre: string }
