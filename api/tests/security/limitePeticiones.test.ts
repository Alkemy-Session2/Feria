import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import type { Pedido } from '../../src/modules/pedidos/pedido.model.js';
import type { PedidosRepository, ResultadoCambioEstado, ResultadoCrearPedido } from '../../src/modules/pedidos/pedidos.repository.js';
import type { ProductosRepository } from '../../src/modules/productos/productos.repository.js';
import type { OpcionesLimitadorPeticiones } from '../../src/shared/security/limitadorPeticiones.js';
import { gestionSinUso, pedidosSinUso } from '../support/repositorios.js';
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { conSesionDePrueba, cookiePrueba } from '../support/autenticacion.js';

/*
 * Límite por origen de conexión en POST /api/pedidos (D-15): 20 peticiones cada 15 minutos por
 * `req.socket.remoteAddress`, después de `hostPermitido` y `origenPermitido` y antes de
 * `requireJson` y del parser. Al superarlo: `429 TOO_MANY_REQUESTS` con `Retry-After`.
 * Usa repositorios falsos y un reloj controlado: sin PostgreSQL y sin esperas reales.
 */

const AHORA = new Date('2026-12-10T12:00:00.000Z');
const PEDIDO_ID = 'c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07';
const COOPERATIVA_ID = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';
const PRODUCTO_ID = '0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34';
const MINUTO = 60_000;

const pedido: Pedido = {
  id: PEDIDO_ID,
  cooperativaId: COOPERATIVA_ID,
  compradorUsuarioId: null,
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

const cuerpoPedido = {
  cooperativaId: COOPERATIVA_ID,
  comprador: { nombre: 'Ana Ejemplo', contacto: 'ana@example.com' },
  lineas: [{ productoId: PRODUCTO_ID, cantidad: 2 }],
};

/** App con repositorios falsos que cuentan llamadas y un reloj manual para el limitador de pedidos. */
function crearEscenario(opciones: Partial<OpcionesLimitadorPeticiones> = {}) {
  let momento = AHORA.getTime();
  const reloj = {
    ahora: (): number => momento,
    avanzar(ms: number): void {
      momento += ms;
    },
  };
  const repositorio = {
    ...pedidosSinUso,
    crear: mock.fn<PedidosRepository['crear']>(async (): Promise<ResultadoCrearPedido> => ({ tipo: 'creado', pedido })),
    listar: async () => [],
    buscarPorId: mock.fn<PedidosRepository['buscarPorId']>(async () => pedido),
    actualizarEstado: mock.fn<PedidosRepository['actualizarEstado']>(
      async (): Promise<ResultadoCambioEstado> => ({ tipo: 'actualizado', pedido: { ...pedido, estado: 'confirmado' } }),
    ),
    cancelar: mock.fn<PedidosRepository['cancelar']>(
      async (): Promise<ResultadoCambioEstado> => ({ tipo: 'actualizado', pedido: { ...pedido, estado: 'cancelado' } }),
    ),
  };
  const productos = { ...gestionSinUso, listarCatalogo: mock.fn<ProductosRepository['listarCatalogo']>(async () => []) };
  // `now` y `generateId` solo se usan dentro del service, después del controlador.
  const now = mock.fn(() => AHORA);
  const generateId = mock.fn(() => PEDIDO_ID);
  const limitadores = crearLimitadoresDePrueba({ ahora: reloj.ahora, ...opciones });
  const app = createApp({
    pedidosRepository: repositorio,
    productosRepository: productos,
    now,
    generateId,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores,
    ...conSesionDePrueba(COOPERATIVA_ID),
  });
  const llamadasALaPersistencia = (): number => repositorio.crear.mock.callCount()
    + repositorio.buscarPorId.mock.callCount()
    + repositorio.actualizarEstado.mock.callCount()
    + repositorio.cancelar.mock.callCount()
    + productos.listarCatalogo.mock.callCount();
  const llamadasAlService = (): number => now.mock.callCount() + generateId.mock.callCount();

  return { app, reloj, repositorio, limitadores, llamadasALaPersistencia, llamadasAlService };
}

type Escenario = ReturnType<typeof crearEscenario>;

function crearPedido(app: Escenario['app']) {
  return request(app).post('/api/pedidos').set('Cookie', cookiePrueba).set('Content-Type', 'application/json');
}

/** Agota el límite con creaciones válidas y comprueba que todas pasaron. */
async function agotar(escenario: Escenario, cantidad: number): Promise<void> {
  for (let indice = 0; indice < cantidad; indice += 1) {
    const respuesta = await crearPedido(escenario.app).send(cuerpoPedido);
    assert.equal(respuesta.status, 201, `creación ${indice + 1}`);
  }
}

interface Respuesta {
  readonly status: number;
  readonly text: string;
  readonly headers: Readonly<Record<string, unknown>>;
}

/** 429 con el formato común y `Retry-After`, sin la dirección ni otros datos internos. */
function assertLimiteSuperado(respuesta: Respuesta, retryAfter: string): void {
  assert.equal(respuesta.status, 429);
  assert.deepEqual(JSON.parse(respuesta.text), {
    code: 'TOO_MANY_REQUESTS',
    message: 'Demasiadas solicitudes. Probá de nuevo más tarde.',
  });
  assert.equal(respuesta.headers['retry-after'], retryAfter);
  assert.ok(!respuesta.text.includes('127.0.0.1') && !respuesta.text.includes('::'));
}

describe('POST /api/pedidos: 20 peticiones cada 15 minutos por conexión', () => {
  test('permite 20 creaciones y rechaza la 21.ª con 429, Retry-After y sin llegar al controlador', async () => {
    const escenario = crearEscenario();
    await agotar(escenario, 20);
    const persistencia = escenario.llamadasALaPersistencia();
    const service = escenario.llamadasAlService();

    const respuesta = await crearPedido(escenario.app).send(cuerpoPedido);

    assertLimiteSuperado(respuesta, '900');
    assert.equal(escenario.repositorio.crear.mock.callCount(), 20);
    assert.equal(escenario.llamadasALaPersistencia(), persistencia, 'no llega a la persistencia');
    assert.equal(escenario.llamadasAlService(), service, 'no llega al controlador');
  });

  test('Retry-After baja con el tiempo y se recupera al terminar la ventana', async () => {
    const escenario = crearEscenario({ maximo: 1 });
    await agotar(escenario, 1);

    escenario.reloj.avanzar(MINUTO + 500);
    assertLimiteSuperado(await crearPedido(escenario.app).send(cuerpoPedido), '840');

    escenario.reloj.avanzar(14 * MINUTO - 500 - 1);
    assertLimiteSuperado(await crearPedido(escenario.app).send(cuerpoPedido), '1');

    escenario.reloj.avanzar(1);
    assert.equal((await crearPedido(escenario.app).send(cuerpoPedido)).status, 201);
    assert.equal(escenario.repositorio.crear.mock.callCount(), 2);
  });

  test('el límite se aplica antes de leer el cuerpo: JSON inválido, otro Content-Type y cuerpo grande reciben 429', async () => {
    const escenario = crearEscenario({ maximo: 1 });
    await agotar(escenario, 1);

    assertLimiteSuperado(await crearPedido(escenario.app).send('{"cooperativaId":'), '900');
    assertLimiteSuperado(await request(escenario.app).post('/api/pedidos').set('Content-Type', 'text/plain').send('x'), '900');
    assertLimiteSuperado(await crearPedido(escenario.app).send(JSON.stringify({ relleno: 'x'.repeat(102400) })), '900');
  });
});

describe('Identificación del cliente: solo la dirección de la conexión', () => {
  test('X-Forwarded-For, X-Real-IP, Forwarded y similares no permiten evitar el límite', async () => {
    const escenario = crearEscenario({ maximo: 2 });
    await agotar(escenario, 2);

    for (let indice = 0; indice < 5; indice += 1) {
      const respuesta = await crearPedido(escenario.app)
        .set('X-Forwarded-For', `203.0.113.${indice}`)
        .set('X-Real-IP', `198.51.100.${indice}`)
        .set('Forwarded', `for=192.0.2.${indice}`)
        .set('CF-Connecting-IP', `192.0.2.${indice + 10}`)
        .set('True-Client-IP', `192.0.2.${indice + 20}`)
        .set('X-Client-IP', `192.0.2.${indice + 30}`)
        .send(cuerpoPedido);

      assertLimiteSuperado(respuesta, '900');
    }

    assert.equal(escenario.repositorio.crear.mock.callCount(), 2);
  });
});

describe('Integración con las rutas', () => {
  test('hostPermitido tiene prioridad y sus rechazos no consumen el límite', async () => {
    const escenario = crearEscenario({ maximo: 1 });

    for (let indice = 0; indice < 5; indice += 1) {
      const respuesta = await crearPedido(escenario.app).set('Host', 'atacante.example').send(cuerpoPedido);
      assert.equal(respuesta.status, 421);
      assert.equal(respuesta.headers['retry-after'], undefined);
    }

    await agotar(escenario, 1);
    const despues = await crearPedido(escenario.app).set('Host', 'atacante.example').send(cuerpoPedido);
    assert.equal(despues.status, 421, 'con el límite agotado sigue respondiendo 421');
  });

  test('origenPermitido tiene prioridad y sus rechazos no consumen el límite', async () => {
    const escenario = crearEscenario({ maximo: 1 });

    for (let indice = 0; indice < 5; indice += 1) {
      const respuesta = await crearPedido(escenario.app).set('Origin', 'https://atacante.example').send(cuerpoPedido);
      assert.equal(respuesta.status, 403);
      assert.equal(respuesta.headers['retry-after'], undefined);
    }

    await agotar(escenario, 1);
    const despues = await crearPedido(escenario.app).set('Origin', 'https://atacante.example').send(cuerpoPedido);
    assert.equal(despues.status, 403, 'con el límite agotado sigue respondiendo 403');
  });

  test('el limitador de sesión es una instancia independiente: agotarlo no afecta a POST /api/pedidos', async () => {
    const escenario = crearEscenario({ maximo: 1 });

    for (let indice = 0; indice < 25; indice += 1) {
      escenario.limitadores.sesion.consumir('127.0.0.1');
    }

    assert.notEqual(escenario.limitadores.sesion, escenario.limitadores.pedidos);
    assert.equal((await crearPedido(escenario.app).send(cuerpoPedido)).status, 201);
    // Desde RF1.5 la instancia de sesión se aplica a POST /api/auth/sesion, antes del cuerpo.
    assertLimiteSuperado(await request(escenario.app).post('/api/auth/sesion').send({}), '900');
  });
});
