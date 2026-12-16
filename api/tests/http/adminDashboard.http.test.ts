import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import type { PedidosRepository } from '../../src/modules/pedidos/pedidos.repository.js';
import type { ProductosRepository } from '../../src/modules/productos/productos.repository.js';
import { conSesionDeRol, cookiePrueba } from '../support/autenticacion.js';
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { adminSinUso, gestionSinUso, pedidosSinUso } from '../support/repositorios.js';

const AHORA = new Date('2026-12-15T15:00:00.000Z');
const COOP_ID = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';
const PROD_ID = '0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34';
const PEDIDO_ID = 'c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07';

const sinUso = (): never => {
  throw new Error('No debe invocarse esta operación.');
};

describe('HTTP /api/admin/dashboard y acciones por sucursal', () => {
  test('GET /api/admin/dashboard devuelve sucursales, productos y pedidos con cliente y líneas', async () => {
    let filtroRecibido: string | null | undefined;
    const pedidosRepository: PedidosRepository = pedidosSinUso;
    const productosRepository: ProductosRepository = {
      ...gestionSinUso,
      listarCatalogo: sinUso,
    };

    const app = createApp({
      pedidosRepository,
      productosRepository,
      now: () => AHORA,
      generateId: () => '70000000-0000-4000-8000-000000000001',
      origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
      limitadores: crearLimitadoresDePrueba(),
      ...conSesionDeRol('admin'),
      adminRepository: {
        ...adminSinUso,
        obtenerDashboard: async (cooperativaId) => {
          filtroRecibido = cooperativaId;
          return {
            cooperativas: [{ id: COOP_ID, nombre: 'Cooperativa Altiplano', activa: true, creadaEn: AHORA }],
            productos: [
              {
                id: PROD_ID,
                cooperativaId: COOP_ID,
                cooperativaNombre: 'Cooperativa Altiplano',
                nombre: 'Harina de maca 250 g',
                descripcion: null,
                rubro: 'alimentos',
                unidad: '250 g',
                imagenUrl: null,
                precioCentavos: 1200,
                descuentoPb: 0,
                stock: 0,
                activo: true,
                version: 1,
              },
            ],
            pedidos: [
              {
                id: PEDIDO_ID,
                cooperativaId: COOP_ID,
                cooperativaNombre: 'Cooperativa Altiplano',
                estado: 'pendiente',
                usuarioId: null,
                medioPago: 'efectivo',
                estadoPago: 'pendiente',
                compradorNombre: 'Rosa Vilte',
                compradorContacto: 'rosa@example.test',
                lineas: [
                  {
                    id: '11111111-1111-4111-8111-111111111111',
                    productoId: PROD_ID,
                    nombreProducto: 'Harina de maca 250 g',
                    precioUnitarioCentavos: 1200,
                    descuentoPb: 0,
                    cantidad: 2,
                  },
                ],
                totalCentavos: 2400,
                creadoEn: AHORA,
                actualizadoEn: AHORA,
              },
            ],
          };
        },
      },
    });

    const res = await request(app)
      .get(`/api/admin/dashboard?cooperativaId=${COOP_ID.toUpperCase()}`)
      .set('Cookie', cookiePrueba)
      .expect(200);

    assert.equal(filtroRecibido, COOP_ID);
    assert.equal(res.body.data.cooperativas.length, 1);
    assert.equal(res.body.data.productos[0].stock, 0);
    assert.equal(res.body.data.pedidos[0].comprador.nombre, 'Rosa Vilte');
    assert.equal(res.body.data.pedidos[0].lineas[0].cantidad, 2);
    assert.equal(res.body.data.pedidos[0].moneda, 'ARS');

    const invalido = await request(app)
      .get('/api/admin/dashboard?cooperativaId=no-es-uuid')
      .set('Cookie', cookiePrueba)
      .expect(400);
    assert.equal(invalido.body.code, 'VALIDATION_ERROR');
  });

  test('PATCH de producto y estado de pedido por sucursal delegan con versión y cooperativaId', async () => {
    const pedidosRepository: PedidosRepository = {
      ...pedidosSinUso,
      buscarPorId: async (id, coopId) => ({
        id,
        cooperativaId: coopId,
        estado: 'pendiente',
        usuarioId: null,
        medioPago: 'efectivo',
        estadoPago: 'pendiente',
        compradorNombre: 'Cliente',
        compradorContacto: 'cliente@example.test',
        lineas: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            productoId: PROD_ID,
            nombreProducto: 'Quinua real',
            precioUnitarioCentavos: 1500,
            descuentoPb: 0,
            cantidad: 1,
          },
        ],
        totalCentavos: 1500,
        creadoEn: AHORA,
        actualizadoEn: AHORA,
      }),
      actualizarEstado: async (id, _esp, estadoNuevo, act, coopId) => ({
        tipo: 'actualizado',
        pedido: {
          id,
          cooperativaId: coopId,
          estado: estadoNuevo,
          usuarioId: null,
          medioPago: 'efectivo',
          estadoPago: 'pendiente',
          compradorNombre: 'Cliente',
          compradorContacto: 'cliente@example.test',
          lineas: [
            {
              id: '11111111-1111-4111-8111-111111111111',
              productoId: PROD_ID,
              nombreProducto: 'Quinua real',
              precioUnitarioCentavos: 1500,
              descuentoPb: 0,
              cantidad: 1,
            },
          ],
          totalCentavos: 1500,
          creadoEn: AHORA,
          actualizadoEn: act,
        },
      }),
      cancelar: sinUso,
    };

    const productosRepository: ProductosRepository = {
      ...gestionSinUso,
      listarCatalogo: sinUso,
      editar: async (coopId, id, datos) => {
        assert.equal(coopId, COOP_ID);
        return {
          producto: {
            id,
            nombre: 'Harina de maca 250 g',
            descripcion: null,
            rubro: 'alimentos',
            unidad: '250 g',
            imagenUrl: null,
            precioCentavos: 1200,
            descuentoPb: 0,
            stock: datos.stock ?? 0,
            activo: true,
            version: datos.version + 1,
          },
        };
      },
    };

    const app = createApp({
      pedidosRepository,
      productosRepository,
      now: () => AHORA,
      generateId: () => '70000000-0000-4000-8000-000000000001',
      origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
      limitadores: crearLimitadoresDePrueba(),
      ...conSesionDeRol('admin'),
      adminRepository: adminSinUso,
    });

    const resProd = await request(app)
      .patch(`/api/admin/cooperativas/${COOP_ID}/productos/${PROD_ID}`)
      .set('Cookie', cookiePrueba)
      .send({ stock: 25, version: 1 })
      .expect(200);
    assert.equal(resProd.body.data.stock, 25);
    assert.equal(resProd.body.data.version, 2);

    const resPed = await request(app)
      .patch(`/api/admin/cooperativas/${COOP_ID}/pedidos/${PEDIDO_ID}/estado`)
      .set('Cookie', cookiePrueba)
      .send({ estado: 'confirmado' })
      .expect(200);
    assert.equal(resPed.body.data.estado, 'confirmado');
    assert.ok(!('comprador' in resPed.body.data));
  });
});
