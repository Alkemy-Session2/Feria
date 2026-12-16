import assert from 'node:assert/strict';
import net, { type AddressInfo } from 'node:net';
import { describe, mock, test, type TestContext } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import type { Pedido } from '../../src/modules/pedidos/pedido.model.js';
import type { PedidosRepository, ResultadoCambioEstado, ResultadoCrearPedido } from '../../src/modules/pedidos/pedidos.repository.js';
import type { ProductosRepository } from '../../src/modules/productos/productos.repository.js';
import { gestionSinUso, pedidosSinUso } from '../support/repositorios.js';
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { conSesionDePrueba, cookiePrueba } from '../support/autenticacion.js';

/*
 * CSRF (D-11, sección 3 del diseño de autenticación): todo método distinto de GET, HEAD y OPTIONS
 * exige un único `Origin` idéntico a un origen permitido; sin `Origin`, solo se rechaza si
 * `Sec-Fetch-Site` indica algo distinto de `same-origin` o `none`. El rechazo es `403
 * ORIGIN_NOT_ALLOWED`, después de `hostPermitido` y antes de los parsers y las rutas.
 * Las pruebas usan createApp con repositorios falsos: no necesitan PostgreSQL. Los casos que un
 * cliente HTTP normal no permite construir (encabezados repetidos o vacíos) se envían por TCP.
 */

const AHORA = new Date('2026-12-10T12:00:00.000Z');
const PEDIDO_ID = 'c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07';
const COOPERATIVA_ID = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';
const PRODUCTO_ID = '0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34';
const RUTA_PEDIDO = `/api/pedidos/${PEDIDO_ID}`;
const RUTA_ESTADO = `${RUTA_PEDIDO}/estado`;
const ORIGEN_WEB = 'http://localhost:5173';
const ORIGEN_AJENO = 'https://atacante.example';
const MENSAJE = 'El origen de la petición no está permitido.';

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
const CUERPO_PEDIDO = JSON.stringify(cuerpoPedido);

/** App con repositorios falsos que cuentan sus llamadas, igual que las de la capa de persistencia. */
function crearEscenario(origenesPermitidos: readonly string[] = ORIGENES_PERMITIDOS_PREDETERMINADOS) {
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
  const app = createApp({
    pedidosRepository: repositorio,
    productosRepository: productos,
    now,
    generateId,
    origenesPermitidos,
    limitadores: crearLimitadoresDePrueba(),
    ...conSesionDePrueba(COOPERATIVA_ID),
  });
  const llamadasALaPersistencia = (): number => repositorio.crear.mock.callCount()
    + repositorio.buscarPorId.mock.callCount()
    + repositorio.actualizarEstado.mock.callCount()
    + repositorio.cancelar.mock.callCount()
    + productos.listarCatalogo.mock.callCount();
  const llamadasAlService = (): number => now.mock.callCount() + generateId.mock.callCount();

  return { app, repositorio, llamadasALaPersistencia, llamadasAlService };
}

type Escenario = ReturnType<typeof crearEscenario>;

/** Rechazo: 403 con el formato común, sin repetir encabezados recibidos, sin CORS y sin llegar al service. */
function assertRechazoPorOrigen(status: number, texto: string, escenario: Escenario, encabezados: Readonly<Record<string, unknown>> = {}): void {
  assert.equal(status, 403);
  assert.deepEqual(JSON.parse(texto), { code: 'ORIGIN_NOT_ALLOWED', message: MENSAJE });
  assert.ok(!texto.includes('atacante') && !texto.includes('localhost') && !texto.includes('127.0.0.1'));
  assert.equal(escenario.llamadasALaPersistencia(), 0, 'una petición rechazada no debe llegar a la persistencia');
  assert.equal(escenario.llamadasAlService(), 0, 'una petición rechazada no debe llegar al controlador');

  for (const nombre of Object.keys(encabezados)) {
    assert.ok(!nombre.toLowerCase().startsWith('access-control-'), 'la API no responde CORS');
  }
}

function crearPedido(app: Escenario['app']) {
  return request(app).post('/api/pedidos').set('Cookie', cookiePrueba).set('Content-Type', 'application/json');
}

// --- Peticiones por TCP, para encabezados repetidos, vacíos o métodos no estándar ---

interface RespuestaCruda {
  readonly status: number;
  readonly encabezados: string;
  readonly cuerpo: string;
}

async function escuchar(context: TestContext, app: Escenario['app']): Promise<number> {
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  context.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  return (server.address() as AddressInfo).port;
}

/**
 * Envía una petición HTTP/1.1 armada a mano. `encabezados` se escriben tal cual, en orden; se
 * agregan `Host`, `Connection: close` y, si hay cuerpo, `Content-Length`.
 */
function enviarCrudo(puerto: number, metodo: string, ruta: string, encabezados: readonly string[], cuerpo = ''): Promise<RespuestaCruda> {
  const lineas = [
    `${metodo} ${ruta} HTTP/1.1`,
    `Host: 127.0.0.1:${puerto}`,
    ...encabezados,
    ...(cuerpo === '' ? [] : [`Content-Length: ${Buffer.byteLength(cuerpo)}`]),
    'Connection: close',
  ];

  return new Promise((resolve, reject) => {
    const socket = net.connect(puerto, '127.0.0.1', () => socket.write(`${lineas.join('\r\n')}\r\n\r\n${cuerpo}`));
    let recibido = '';

    socket.setEncoding('utf8');
    socket.on('data', (parte: string) => {
      recibido += parte;
    });
    socket.on('error', reject);
    socket.on('end', () => {
      const separador = recibido.indexOf('\r\n\r\n');
      const encabezadosRespuesta = recibido.slice(0, separador);
      resolve({
        status: Number(encabezadosRespuesta.split(' ')[1]),
        encabezados: encabezadosRespuesta,
        cuerpo: recibido.slice(separador + 4),
      });
    });
  });
}

/** Rechazo de una respuesta cruda (sin `Transfer-Encoding: chunked`: Express envía `Content-Length`). */
function assertRechazoCrudo(respuesta: RespuestaCruda, escenario: Escenario): void {
  assert.doesNotMatch(respuesta.encabezados, /^access-control-/im, 'la API no responde CORS');
  assertRechazoPorOrigen(respuesta.status, respuesta.cuerpo, escenario);
}

const JSON_UTF8 = 'Content-Type: application/json';

describe('Origen permitido: la petición sigue su curso', () => {
  test('PATCH con un origen permitido cambia el estado', async () => {
    const { app, repositorio } = crearEscenario();

    const respuesta = await request(app).patch(RUTA_ESTADO).set('Cookie', cookiePrueba).set('Origin', ORIGEN_WEB)
      .set('Content-Type', 'application/json').send({ estado: 'confirmado' });

    assert.equal(respuesta.status, 200);
    assert.equal(repositorio.actualizarEstado.mock.callCount(), 1);
  });
});

describe('Origin no permitido: 403 ORIGIN_NOT_ALLOWED sin normalizar', () => {
  const rechazados: ReadonlyArray<readonly [string, string]> = [
    ['dominio similar como sufijo', 'http://localhost:5173.atacante.example'],
    ['puerto diferente', 'http://localhost:5174'],
    ['null', 'null'],
  ];

  for (const [descripcion, origen] of rechazados) {
    test(`POST con ${descripcion}`, async () => {
      const escenario = crearEscenario();

      const respuesta = await crearPedido(escenario.app).set('Origin', origen).send(cuerpoPedido);

      assertRechazoPorOrigen(respuesta.status, respuesta.text, escenario, respuesta.headers);
    });
  }

  test('PATCH con un origen ajeno no cambia el estado', async () => {
    const escenario = crearEscenario();

    const respuesta = await request(escenario.app).patch(RUTA_ESTADO).set('Cookie', cookiePrueba).set('Origin', ORIGEN_AJENO)
      .set('Content-Type', 'application/json').send({ estado: 'cancelado' });

    assertRechazoPorOrigen(respuesta.status, respuesta.text, escenario, respuesta.headers);
  });
});

describe('Encabezados que solo pueden construirse por TCP', () => {
  const casos: ReadonlyArray<readonly [string, readonly string[]]> = [
    ['Origin vacío', ['Origin:']],
    ['Origin repetido con el mismo valor permitido', [`Origin: ${ORIGEN_WEB}`, `Origin: ${ORIGEN_WEB}`]],
  ];

  for (const [descripcion, encabezados] of casos) {
    test(`POST con ${descripcion} responde 403`, async (context) => {
      const escenario = crearEscenario();
      const puerto = await escuchar(context, escenario.app);

      const respuesta = await enviarCrudo(puerto, 'POST', '/api/pedidos', [...encabezados, JSON_UTF8], CUERPO_PEDIDO);

      assertRechazoCrudo(respuesta, escenario);
    });
  }
});

describe('Sin Origin: se permite salvo que Sec-Fetch-Site indique otro sitio', () => {
  for (const valor of ['same-origin', 'none']) {
    test(`sin Origin y Sec-Fetch-Site ${valor} crea el pedido`, async () => {
      const { app, repositorio } = crearEscenario();

      const respuesta = await crearPedido(app).set('Sec-Fetch-Site', valor).send(cuerpoPedido);

      assert.equal(respuesta.status, 201);
      assert.equal(repositorio.crear.mock.callCount(), 1);
    });
  }

  // `same-site` se rechaza: los puertos no cuentan para «mismo sitio», así que otra aplicación en
  // localhost con otro puerto lo enviaría (regla 3 de D-11).
  for (const valor of ['cross-site', 'same-site']) {
    test(`sin Origin y Sec-Fetch-Site ${valor} responde 403`, async () => {
      const escenario = crearEscenario();

      const respuesta = await crearPedido(escenario.app).set('Sec-Fetch-Site', valor).send(cuerpoPedido);

      assertRechazoPorOrigen(respuesta.status, respuesta.text, escenario, respuesta.headers);
    });
  }

  test('sin Origin y Sec-Fetch-Site vacío o repetido responde 403', async (context) => {
    const escenario = crearEscenario();
    const puerto = await escuchar(context, escenario.app);

    const vacio = await enviarCrudo(puerto, 'POST', '/api/pedidos', ['Sec-Fetch-Site:', JSON_UTF8], CUERPO_PEDIDO);
    const repetido = await enviarCrudo(puerto, 'POST', '/api/pedidos', ['Sec-Fetch-Site: same-origin', 'Sec-Fetch-Site: same-origin', JSON_UTF8], CUERPO_PEDIDO);

    assertRechazoCrudo(vacio, escenario);
    assertRechazoCrudo(repetido, escenario);
  });

  test('X-Forwarded-* y Forwarded no cambian la decisión', async () => {
    const escenario = crearEscenario();

    const respuesta = await crearPedido(escenario.app)
      .set('Origin', ORIGEN_AJENO)
      .set('X-Forwarded-Host', 'localhost:5173')
      .set('X-Forwarded-Proto', 'http')
      .set('X-Forwarded-Origin', ORIGEN_WEB)
      .set('Forwarded', 'host=localhost:5173;proto=http')
      .send(cuerpoPedido);

    assertRechazoPorOrigen(respuesta.status, respuesta.text, escenario, respuesta.headers);
  });
});

describe('Integración con Express: orden de los middlewares', () => {
  test('el rechazo ocurre antes de leer un cuerpo JSON inválido', async () => {
    const escenario = crearEscenario();

    const respuesta = await crearPedido(escenario.app).set('Origin', ORIGEN_AJENO).send('{"cooperativaId":');

    assertRechazoPorOrigen(respuesta.status, respuesta.text, escenario, respuesta.headers);
  });
});
