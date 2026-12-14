import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import { AppError } from '../../../src/shared/errors/AppError.js';
import { errorStatus } from '../../../src/shared/errors/errorStatus.js';
import type { Pedido } from '../../../src/modules/pedidos/pedido.model.js';
import type {
  PedidosRepository,
  ResultadoCambioEstado,
  ResultadoCrearPedido,
} from '../../../src/modules/pedidos/pedidos.repository.js';
import { validarCrearPedido } from '../../../src/modules/pedidos/pedidos.schemas.js';
import { createPedidosService } from '../../../src/modules/pedidos/pedidos.service.js';

const AHORA = new Date('2026-12-10T12:00:00.000Z');
const COOPERATIVA_ID = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';
const PRODUCTO_ID = '0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34';
const PEDIDO_ID = 'c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07';

const pedidoPendiente: Pedido = {
  id: PEDIDO_ID,
  cooperativaId: COOPERATIVA_ID,
  estado: 'pendiente',
  compradorNombre: 'Ana Ejemplo',
  compradorContacto: 'ana@example.com',
  lineas: [{
    id: '11111111-1111-4111-8111-111111111111',
    productoId: PRODUCTO_ID,
    nombreProducto: 'Quinua real 1 kg',
    precioUnitarioCentavos: 1999,
    descuentoPb: 1500,
    cantidad: 2,
  }],
  totalCentavos: 3398,
  creadoEn: AHORA,
  actualizadoEn: AHORA,
};

/** Doble del repositorio: cada método falla salvo que la prueba lo reemplace. */
function crearRepositorio(metodos: Partial<PedidosRepository>) {
  const noUsado = (): never => {
    throw new Error('Método del repositorio no esperado en esta prueba.');
  };

  return {
    crear: mock.fn<PedidosRepository['crear']>(metodos.crear ?? noUsado),
    listar: noUsado,
    buscarPorId: mock.fn<PedidosRepository['buscarPorId']>(metodos.buscarPorId ?? noUsado),
    actualizarEstado: mock.fn<PedidosRepository['actualizarEstado']>(metodos.actualizarEstado ?? noUsado),
    cancelar: mock.fn<PedidosRepository['cancelar']>(metodos.cancelar ?? noUsado),
  };
}

function crearService(repositorio: PedidosRepository) {
  let secuencia = 0;

  return createPedidosService({
    pedidosRepository: repositorio,
    now: () => AHORA,
    generateId: () => `00000000-0000-4000-8000-${String(++secuencia).padStart(12, '0')}`,
  });
}

function esError(code: AppError['code'], message?: string) {
  return (error: unknown): boolean => error instanceof AppError
    && error.code === code
    && (message === undefined || error.message === message);
}

describe('crearPedido: control de stock', () => {
  test('B8: rechaza un producto repetido (también en mayúsculas) sin llamar al repositorio', async () => {
    const repositorio = crearRepositorio({});
    const dto = validarCrearPedido({
      cooperativaId: COOPERATIVA_ID,
      comprador: { nombre: 'Ana Ejemplo', contacto: 'ana@example.com' },
      lineas: [
        { productoId: PRODUCTO_ID, cantidad: 1 },
        { productoId: PRODUCTO_ID.toUpperCase(), cantidad: 1 },
      ],
    });

    await assert.rejects(crearService(repositorio).crearPedido(dto), esError('DUPLICATE_PRODUCT'));
    assert.equal(repositorio.crear.mock.callCount(), 0);
  });

  test('B13: convierte stockInsuficiente del repositorio en INSUFFICIENT_STOCK (409)', async () => {
    const repositorio = crearRepositorio({
      crear: async (): Promise<ResultadoCrearPedido> => ({ tipo: 'stockInsuficiente' }),
    });
    const dto = validarCrearPedido({
      cooperativaId: COOPERATIVA_ID,
      comprador: { nombre: 'Ana Ejemplo', contacto: 'ana@example.com' },
      lineas: [{ productoId: PRODUCTO_ID, cantidad: 3 }],
    });

    await assert.rejects(
      crearService(repositorio).crearPedido(dto),
      esError('INSUFFICIENT_STOCK', 'No hay stock suficiente para uno o más productos.'),
    );
    assert.equal(errorStatus.INSUFFICIENT_STOCK, 409);
    assert.deepEqual(repositorio.crear.mock.calls[0]?.arguments[0], {
      cooperativaId: COOPERATIVA_ID,
      productoIds: [PRODUCTO_ID],
    });
  });
});

describe('cambiarEstado: cancelación y reposición', () => {
  test('E8: la cancelación usa cancelar y las demás transiciones usan actualizarEstado', async () => {
    const actualizado = async (): Promise<ResultadoCambioEstado> => ({ tipo: 'actualizado', pedido: pedidoPendiente });
    const repositorio = crearRepositorio({
      buscarPorId: async () => pedidoPendiente,
      cancelar: actualizado,
      actualizarEstado: actualizado,
    });
    const service = crearService(repositorio);

    await service.cambiarEstado(PEDIDO_ID, 'cancelado', COOPERATIVA_ID);

    assert.equal(repositorio.cancelar.mock.callCount(), 1);
    assert.deepEqual(repositorio.cancelar.mock.calls[0]?.arguments, [PEDIDO_ID, 'pendiente', AHORA, COOPERATIVA_ID]);
    assert.equal(repositorio.actualizarEstado.mock.callCount(), 0);

    await service.cambiarEstado(PEDIDO_ID, 'confirmado', COOPERATIVA_ID);

    assert.equal(repositorio.cancelar.mock.callCount(), 1);
    assert.deepEqual(repositorio.actualizarEstado.mock.calls[0]?.arguments, [PEDIDO_ID, 'pendiente', 'confirmado', AHORA, COOPERATIVA_ID]);
  });

  test('D5: conflicto al confirmar si cambió el estado después de la lectura', async () => {
    const repositorio = crearRepositorio({
      buscarPorId: async () => pedidoPendiente,
      actualizarEstado: async () => ({ tipo: 'estadoCambiado' }),
    });
    await assert.rejects(
      crearService(repositorio).cambiarEstado(PEDIDO_ID, 'confirmado', COOPERATIVA_ID),
      esError('INVALID_STATE_TRANSITION', 'El estado del pedido cambió mientras se procesaba la petición.'),
    );
  });

  test('E9: si el estado cambió durante la cancelación, responde el conflicto concurrente', async () => {
    const repositorio = crearRepositorio({
      buscarPorId: async () => pedidoPendiente,
      cancelar: async (): Promise<ResultadoCambioEstado> => ({ tipo: 'estadoCambiado' }),
    });

    await assert.rejects(
      crearService(repositorio).cambiarEstado(PEDIDO_ID, 'cancelado', COOPERATIVA_ID),
      esError('INVALID_STATE_TRANSITION', 'El estado del pedido cambió mientras se procesaba la petición.'),
    );
    assert.equal(errorStatus.INVALID_STATE_TRANSITION, 409);
  });
});

test('el servicio rechaza un pedido ajeno incluso si el repositorio lo devuelve', async () => {
  const repositorio = crearRepositorio({ buscarPorId: async () => pedidoPendiente });
  const service = crearService(repositorio);
  await assert.rejects(service.obtenerPedido(PEDIDO_ID, 'otra'), esError('ORDER_NOT_FOUND'));
  await assert.rejects(service.cambiarEstado(PEDIDO_ID, 'cancelado', 'otra'), esError('ORDER_NOT_FOUND'));
  assert.equal(repositorio.cancelar.mock.callCount(), 0);
});
