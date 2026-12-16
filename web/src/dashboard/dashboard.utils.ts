import type { Cooperativa, CooperativaAdmin, Estado, Publico } from '../shared/model';

export interface ProductoDashboard {
  readonly id: string;
  readonly cooperativaId: string;
  readonly cooperativaNombre: string;
  readonly nombre: string;
  readonly rubro?: string;
  readonly unidad?: string;
  readonly precioCentavos: number;
  readonly descuentoPb: number;
  readonly stock: number;
  readonly activo: boolean;
  readonly version: number;
}

export interface LineaPedidoDashboard {
  readonly productoId: string;
  readonly nombreProducto: string;
  readonly cantidad: number;
  readonly precioUnitarioCentavos: number;
  readonly descuentoPb: number;
}

export interface PedidoDashboard {
  readonly id: string;
  readonly cooperativaId: string;
  readonly cooperativaNombre: string;
  readonly estado: Estado;
  readonly totalCentavos: number;
  readonly creadoEn: string;
  readonly actualizadoEn?: string;
  readonly comprador: {
    readonly nombre: string;
    readonly contacto: string;
  };
  readonly lineas: readonly LineaPedidoDashboard[];
}

export interface RespuestaAdminDashboard {
  readonly cooperativas: readonly CooperativaAdmin[];
  readonly productos: readonly ProductoDashboard[];
  readonly pedidos: readonly PedidoDashboard[];
}

export type FiltroStock = 'todos' | 'en_stock' | 'faltantes';
export type NivelStock = 'optimo' | 'bajo' | 'faltante';

export const UMBRAL_STOCK_BAJO = 5;

export function clasificarStock(stock: number): NivelStock {
  if (stock <= 0) return 'faltante';
  if (stock <= UMBRAL_STOCK_BAJO) return 'bajo';
  return 'optimo';
}

export interface MetricasDashboard {
  readonly ventasTotalesCentavos: bigint;
  readonly ventasEntregadasCentavos: bigint;
  readonly ventasEnCursoCentavos: bigint;
  readonly pedidosActivos: number;
  readonly pedidosPendientes: number;
  readonly pedidosConfirmados: number;
  readonly pedidosEntregados: number;
  readonly pedidosCancelados: number;
  readonly productosTotales: number;
  readonly productosEnStock: number;
  readonly productosStockBajo: number;
  readonly productosFaltantes: number;
  readonly unidadesTotales: number;
}

export function normalizarBusqueda(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function calcularMetricasDashboard(
  productos: readonly ProductoDashboard[],
  pedidos: readonly PedidoDashboard[],
): MetricasDashboard {
  let ventasTotalesCentavos = 0n;
  let ventasEntregadasCentavos = 0n;
  let ventasEnCursoCentavos = 0n;
  let pedidosPendientes = 0;
  let pedidosConfirmados = 0;
  let pedidosEntregados = 0;
  let pedidosCancelados = 0;

  for (const pedido of pedidos) {
    const monto = BigInt(pedido.totalCentavos);
    if (pedido.estado === 'cancelado') {
      pedidosCancelados += 1;
      continue;
    }
    ventasTotalesCentavos += monto;
    if (pedido.estado === 'entregado') {
      pedidosEntregados += 1;
      ventasEntregadasCentavos += monto;
    } else if (pedido.estado === 'confirmado') {
      pedidosConfirmados += 1;
      ventasEnCursoCentavos += monto;
    } else {
      pedidosPendientes += 1;
      ventasEnCursoCentavos += monto;
    }
  }

  let productosEnStock = 0;
  let productosStockBajo = 0;
  let productosFaltantes = 0;
  let unidadesTotales = 0;

  for (const producto of productos) {
    unidadesTotales += producto.stock;
    const nivel = clasificarStock(producto.stock);
    if (nivel === 'faltante') {
      productosFaltantes += 1;
    } else {
      productosEnStock += 1;
      if (nivel === 'bajo') {
        productosStockBajo += 1;
      }
    }
  }

  return {
    ventasTotalesCentavos,
    ventasEntregadasCentavos,
    ventasEnCursoCentavos,
    pedidosActivos: pedidosPendientes + pedidosConfirmados + pedidosEntregados,
    pedidosPendientes,
    pedidosConfirmados,
    pedidosEntregados,
    pedidosCancelados,
    productosTotales: productos.length,
    productosEnStock,
    productosStockBajo,
    productosFaltantes,
    unidadesTotales,
  };
}

export function filtrarProductosDashboard(
  productos: readonly ProductoDashboard[],
  opciones: {
    readonly sucursalId: string;
    readonly filtroStock: FiltroStock;
    readonly busqueda: string;
  },
): ProductoDashboard[] {
  const consulta = normalizarBusqueda(opciones.busqueda);
  return productos.filter((producto) => {
    if (opciones.sucursalId && producto.cooperativaId !== opciones.sucursalId) return false;
    if (opciones.filtroStock === 'en_stock' && producto.stock <= 0) return false;
    if (opciones.filtroStock === 'faltantes' && producto.stock > 0) return false;
    if (consulta) {
      const texto = normalizarBusqueda(`${producto.nombre} ${producto.cooperativaNombre} ${producto.rubro ?? ''}`);
      if (!texto.includes(consulta)) return false;
    }
    return true;
  });
}

export function filtrarPedidosDashboard(
  pedidos: readonly PedidoDashboard[],
  opciones: {
    readonly sucursalId: string;
    readonly estado: string;
    readonly busqueda: string;
  },
): PedidoDashboard[] {
  const consulta = normalizarBusqueda(opciones.busqueda);
  return pedidos.filter((pedido) => {
    if (opciones.sucursalId && pedido.cooperativaId !== opciones.sucursalId) return false;
    if (opciones.estado && pedido.estado !== opciones.estado) return false;
    if (consulta) {
      const nombresLineas = pedido.lineas.map((l) => l.nombreProducto).join(' ');
      const texto = normalizarBusqueda(
        `${pedido.id.slice(0, 8)} ${pedido.comprador.nombre} ${pedido.comprador.contacto} ${pedido.cooperativaNombre} ${nombresLineas}`,
      );
      if (!texto.includes(consulta)) return false;
    }
    return true;
  });
}

export function filtrarCatalogoSucursales(
  productos: readonly Publico[],
  cooperativas: readonly Cooperativa[],
  opciones: {
    readonly sucursalId: string;
    readonly disponibilidad: 'todos' | 'disponibles' | 'agotados';
    readonly busqueda: string;
  },
): Array<Publico & { readonly cooperativaNombre: string }> {
  const nombresPorId = new Map(cooperativas.map((c) => [c.id, c.nombre]));
  const consulta = normalizarBusqueda(opciones.busqueda);
  return productos
    .filter((producto) => {
      if (opciones.sucursalId && producto.cooperativaId !== opciones.sucursalId) return false;
      if (opciones.disponibilidad === 'disponibles' && !producto.disponible) return false;
      if (opciones.disponibilidad === 'agotados' && producto.disponible) return false;
      const nombreSucursal = nombresPorId.get(producto.cooperativaId) ?? '';
      if (consulta) {
        const texto = normalizarBusqueda(`${producto.nombre} ${nombreSucursal}`);
        if (!texto.includes(consulta)) return false;
      }
      return true;
    })
    .map((producto) => ({
      ...producto,
      cooperativaNombre: nombresPorId.get(producto.cooperativaId) ?? 'Sucursal',
    }));
}
