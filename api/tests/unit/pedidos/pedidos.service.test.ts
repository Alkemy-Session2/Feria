import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import { AppError } from '../../../src/shared/errors/AppError.js';
import { errorStatus } from '../../../src/shared/errors/errorStatus.js';
import type { Pedido } from '../../../src/modules/pedidos/pedido.model.js';
import type { PedidosRepository, ResultadoCambioEstado } from '../../../src/modules/pedidos/pedidos.repository.js';
import { validarCrearPedido } from '../../../src/modules/pedidos/pedidos.schemas.js';
import { createPedidosService } from '../../../src/modules/pedidos/pedidos.service.js';
import { pasarelaPagosSinUso, pedidosSinUso } from '../../support/repositorios.js';

const AHORA = new Date('2026-12-10T12:00:00.000Z');
const COOPERATIVA_ID = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';
const PRODUCTO_ID = '0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34';
const PEDIDO_ID = 'c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07';
const USUARIO_ID = '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b';

const pedidoPendiente: Pedido = {
  id: PEDIDO_ID,
  cooperativaId: COOPERATIVA_ID,
  usuarioId: null,
  estado: 'pendiente',
  medioPago: 'efectivo',
  estadoPago: 'pendiente',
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
  return {
    ...pedidosSinUso,
    crear: mock.fn<PedidosRepository['crear']>(metodos.crear ?? pedidosSinUso.crear),
    buscarDelComprador: mock.fn<PedidosRepository['buscarDelComprador']>(metodos.buscarDelComprador ?? pedidosSinUso.buscarDelComprador),
    buscarPorId: mock.fn<PedidosRepository['buscarPorId']>(metodos.buscarPorId ?? pedidosSinUso.buscarPorId),
    actualizarEstado: mock.fn<PedidosRepository['actualizarEstado']>(metodos.actualizarEstado ?? pedidosSinUso.actualizarEstado),
    cancelar: mock.fn<PedidosRepository['cancelar']>(metodos.cancelar ?? pedidosSinUso.cancelar),
  };
}

function crearService(repositorio: PedidosRepository) {
  let secuencia = 0;

  return createPedidosService({
    pedidosRepository: repositorio,
    pasarelaPagos: pasarelaPagosSinUso,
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

    await assert.rejects(crearService(repositorio).crearPedido(dto, USUARIO_ID), esError('DUPLICATE_PRODUCT'));
    assert.equal(repositorio.crear.mock.callCount(), 0);
  });
});

describe('cambiarEstado: cancelación y reposición', () => {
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

test('crearPedido guarda la cuenta de la sesión como dueña del pedido', async () => {
  const repositorio = crearRepositorio({
    crear: async (_solicitud, construir) => ({
      tipo: 'creado',
      pedido: construir({
        cooperativa: { id: COOPERATIVA_ID, nombre: 'Altiplano', activa: true, creadaEn: AHORA },
        productos: [{
          id: PRODUCTO_ID, cooperativaId: COOPERATIVA_ID, nombre: 'Quinua real 1 kg', precioCentavos: 1999,
          descuentoPb: 1500, stock: 5, activo: true, creadoEn: AHORA, actualizadoEn: AHORA,
        }],
      }),
    }),
  });
  const dto = validarCrearPedido({
    cooperativaId: COOPERATIVA_ID,
    comprador: { nombre: 'Ana Ejemplo', contacto: 'ana@example.com' },
    lineas: [{ productoId: PRODUCTO_ID, cantidad: 1 }],
  });

  const pedido = await crearService(repositorio).crearPedido(dto, USUARIO_ID);

  assert.equal(pedido.usuarioId, USUARIO_ID);
});

test('obtenerDelComprador responde ORDER_NOT_FOUND si el pedido no existe o es de otra cuenta', async () => {
  const ajeno = crearRepositorio({ buscarDelComprador: async () => ({ pedido: { ...pedidoPendiente, usuarioId: 'otra' }, cooperativaNombre: 'Altiplano' }) });
  await assert.rejects(crearService(ajeno).obtenerDelComprador(PEDIDO_ID, USUARIO_ID), esError('ORDER_NOT_FOUND'));

  const inexistente = crearRepositorio({ buscarDelComprador: async () => null });
  await assert.rejects(crearService(inexistente).obtenerDelComprador(PEDIDO_ID, USUARIO_ID), esError('ORDER_NOT_FOUND'));
  assert.deepEqual(inexistente.buscarDelComprador.mock.calls[0].arguments, [PEDIDO_ID, USUARIO_ID]);
});
