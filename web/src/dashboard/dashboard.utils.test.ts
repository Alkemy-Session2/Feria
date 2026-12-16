import { describe, expect, it } from 'vitest';
import {
  calcularMetricasDashboard,
  clasificarStock,
  filtrarCatalogoSucursales,
  filtrarPedidosDashboard,
  filtrarProductosDashboard,
  type PedidoDashboard,
  type ProductoDashboard,
} from './dashboard.utils';

const COOP_A = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';
const COOP_B = '7a2d3c9f-5b4e-4f8a-8d2b-3e6f9a1b2c34';

const PRODUCTOS: readonly ProductoDashboard[] = [
  {
    id: 'p1',
    cooperativaId: COOP_A,
    cooperativaNombre: 'Cooperativa Altiplano',
    nombre: 'Quinua real 1 kg',
    precioCentavos: 2000,
    descuentoPb: 0,
    stock: 25,
    activo: true,
    version: 1,
  },
  {
    id: 'p2',
    cooperativaId: COOP_A,
    cooperativaNombre: 'Cooperativa Altiplano',
    nombre: 'Harina de maca 250 g',
    precioCentavos: 1200,
    descuentoPb: 0,
    stock: 0,
    activo: true,
    version: 1,
  },
  {
    id: 'p3',
    cooperativaId: COOP_B,
    cooperativaNombre: 'Cooperativa Valle Verde',
    nombre: 'Café de altura 500 g',
    precioCentavos: 3500,
    descuentoPb: 1000,
    stock: 3,
    activo: true,
    version: 2,
  },
];

const PEDIDOS: readonly PedidoDashboard[] = [
  {
    id: '11111111-0000-4000-8000-000000000001',
    cooperativaId: COOP_A,
    cooperativaNombre: 'Cooperativa Altiplano',
    estado: 'entregado',
    totalCentavos: 4000,
    creadoEn: '2026-12-15T12:00:00.000Z',
    comprador: { nombre: 'Rosa Vilte', contacto: 'rosa@example.test' },
    lineas: [{ productoId: 'p1', nombreProducto: 'Quinua real 1 kg', cantidad: 2, precioUnitarioCentavos: 2000, descuentoPb: 0 }],
  },
  {
    id: '22222222-0000-4000-8000-000000000002',
    cooperativaId: COOP_A,
    cooperativaNombre: 'Cooperativa Altiplano',
    estado: 'pendiente',
    totalCentavos: 2000,
    creadoEn: '2026-12-15T13:00:00.000Z',
    comprador: { nombre: 'Lucas Mamani', contacto: '+54 388 400-0000' },
    lineas: [{ productoId: 'p1', nombreProducto: 'Quinua real 1 kg', cantidad: 1, precioUnitarioCentavos: 2000, descuentoPb: 0 }],
  },
  {
    id: '33333333-0000-4000-8000-000000000003',
    cooperativaId: COOP_B,
    cooperativaNombre: 'Cooperativa Valle Verde',
    estado: 'cancelado',
    totalCentavos: 3150,
    creadoEn: '2026-12-15T14:00:00.000Z',
    comprador: { nombre: 'Ana Quispe', contacto: 'ana@example.test' },
    lineas: [{ productoId: 'p3', nombreProducto: 'Café de altura 500 g', cantidad: 1, precioUnitarioCentavos: 3500, descuentoPb: 1000 }],
  },
];

describe('dashboard.utils', () => {
  it('clasifica stock en faltante (0), bajo (1..5) y óptimo (>5)', () => {
    expect(clasificarStock(0)).toBe('faltante');
    expect(clasificarStock(5)).toBe('bajo');
    expect(clasificarStock(6)).toBe('optimo');
  });

  it('calcula ventas totales excluyendo cancelados y contabiliza en stock y faltantes', () => {
    const metricas = calcularMetricasDashboard(PRODUCTOS, PEDIDOS);
    expect(metricas.ventasTotalesCentavos).toBe(6000n);
    expect(metricas.ventasEntregadasCentavos).toBe(4000n);
    expect(metricas.ventasEnCursoCentavos).toBe(2000n);
    expect(metricas.pedidosActivos).toBe(2);
    expect(metricas.pedidosCancelados).toBe(1);
    expect(metricas.productosEnStock).toBe(2);
    expect(metricas.productosStockBajo).toBe(1);
    expect(metricas.productosFaltantes).toBe(1);
    expect(metricas.unidadesTotales).toBe(28);
  });

  it('filtra productos por sucursal, faltantes y búsqueda sin tildes', () => {
    const faltantesCoopA = filtrarProductosDashboard(PRODUCTOS, {
      sucursalId: COOP_A,
      filtroStock: 'faltantes',
      busqueda: '',
    });
    expect(faltantesCoopA.map((p) => p.id)).toEqual(['p2']);

    const porNombreSinTilde = filtrarProductosDashboard(PRODUCTOS, {
      sucursalId: '',
      filtroStock: 'en_stock',
      busqueda: 'cafe',
    });
    expect(porNombreSinTilde.map((p) => p.id)).toEqual(['p3']);
  });

  it('filtra pedidos por sucursal, cliente y producto pedido', () => {
    const porCliente = filtrarPedidosDashboard(PEDIDOS, {
      sucursalId: COOP_A,
      estado: '',
      busqueda: 'mamani',
    });
    expect(porCliente).toHaveLength(1);
    expect(porCliente[0]?.comprador.nombre).toBe('Lucas Mamani');
  });

  it('permite consultar productos de otras sucursales por desplegable o nombre', () => {
    const cooperativas = [
      { id: COOP_A, nombre: 'Cooperativa Altiplano' },
      { id: COOP_B, nombre: 'Cooperativa Valle Verde' },
    ];
    const catalogo = [
      { id: 'p1', cooperativaId: COOP_A, nombre: 'Quinua real 1 kg', precioCentavos: 2000, descuentoPb: 0, disponible: true },
      { id: 'p2', cooperativaId: COOP_A, nombre: 'Harina de maca 250 g', precioCentavos: 1200, descuentoPb: 0, disponible: false },
      { id: 'p3', cooperativaId: COOP_B, nombre: 'Café de altura 500 g', precioCentavos: 3500, descuentoPb: 1000, disponible: true },
    ];

    const soloValleVerde = filtrarCatalogoSucursales(catalogo, cooperativas, {
      sucursalId: COOP_B,
      disponibilidad: 'todos',
      busqueda: '',
    });
    expect(soloValleVerde).toHaveLength(1);
    expect(soloValleVerde[0]?.cooperativaNombre).toBe('Cooperativa Valle Verde');

    const agotados = filtrarCatalogoSucursales(catalogo, cooperativas, {
      sucursalId: '',
      disponibilidad: 'agotados',
      busqueda: 'maca',
    });
    expect(agotados).toHaveLength(1);
    expect(agotados[0]?.disponible).toBe(false);
  });
});
