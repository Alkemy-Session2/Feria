import assert from 'node:assert/strict';
import net, { type AddressInfo } from 'node:net';
import { describe, mock, test, type TestContext } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import type { Pedido } from '../../src/modules/pedidos/pedido.model.js';
import type { PedidosRepository, ResultadoCambioEstado, ResultadoCrearPedido } from '../../src/modules/pedidos/pedidos.repository.js';
import type { ProductosRepository } from '../../src/modules/productos/productos.repository.js';
import { gestionSinUso } from '../support/repositorios.js';
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { conSesionDePrueba, cookiePrueba } from '../support/autenticacion.js';

/*
 * Regresión de V2 (A02:2025 Security Misconfiguration): la API solo debe atender peticiones cuyo
 * encabezado Host real sea localhost, 127.0.0.1 o [::1], con un puerto opcional válido. Sin esa
 * validación, un sitio que use DNS rebinding hacia 127.0.0.1 puede usar la API como si fuera propia.
 * Las pruebas usan createApp con un repositorio falso: no necesitan PostgreSQL.
 */

const AHORA = new Date('2026-12-10T12:00:00.000Z');
const PEDIDO_ID = 'c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07';
const COOPERATIVA_ID = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';
const PRODUCTO_ID = '0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34';
const RUTA_PEDIDO = `/api/pedidos/${PEDIDO_ID}`;
const HOST_AJENO = 'atacante.example';

const pedido: Pedido = {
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

const cuerpoPedido = {
  cooperativaId: COOPERATIVA_ID,
  comprador: { nombre: 'Ana Ejemplo', contacto: 'ana@example.com' },
  lineas: [{ productoId: PRODUCTO_ID, cantidad: 2 }],
};

/** App con un repositorio falso que responde como si todo existiera y cuenta sus llamadas. */
function crearEscenario() {
  const repositorio = {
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
  // Estas pruebas no usan el catálogo: cualquier uso del repositorio de productos falla.
  const productosRepository: ProductosRepository = {
    ...gestionSinUso,
    listarCatalogo: () => Promise.reject(new Error('La prueba no usa el catálogo.')),
  };
  const app = createApp({
    pedidosRepository: repositorio,
    productosRepository,
    now: () => AHORA,
    generateId: () => PEDIDO_ID,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba(),
    ...conSesionDePrueba(COOPERATIVA_ID),
  });
  const llamadasAlRepositorio = (): number => repositorio.crear.mock.callCount()
    + repositorio.buscarPorId.mock.callCount()
    + repositorio.actualizarEstado.mock.callCount()
    + repositorio.cancelar.mock.callCount();

  return { app, repositorio, llamadasAlRepositorio };
}

interface Respuesta {
  readonly status: number;
  readonly body: unknown;
}

/** Rechazo del middleware de Express: 421 HOST_NOT_ALLOWED con el formato de error común. */
function assertRechazoPorHost(respuesta: Respuesta, llamadasAlRepositorio: number): void {
  assert.equal(respuesta.status, 421);
  assert.ok(typeof respuesta.body === 'object' && respuesta.body !== null);
  assert.deepEqual(Object.keys(respuesta.body).sort(), ['code', 'message']);
  assert.equal((respuesta.body as { code: unknown }).code, 'HOST_NOT_ALLOWED');
  assert.equal(typeof (respuesta.body as { message: unknown }).message, 'string');
  assert.equal(llamadasAlRepositorio, 0, 'Una petición rechazada no debe llegar al repositorio.');
}

/** Respuesta HTTP cruda, para casos que un cliente HTTP normal no permite construir. */
interface RespuestaCruda {
  readonly status: number;
  readonly cuerpo: string;
}

async function escucharEnPuertoLibre(context: TestContext, app: ReturnType<typeof createApp>): Promise<number> {
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  context.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  return (server.address() as AddressInfo).port;
}

/** Envía el texto tal cual por TCP y devuelve el estado y el cuerpo de la respuesta. */
function enviarCrudo(puerto: number, texto: string): Promise<RespuestaCruda> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(puerto, '127.0.0.1', () => socket.end(texto));
    let recibido = '';

    socket.setEncoding('latin1');
    socket.on('data', (parte: string) => {
      recibido += parte;
    });
    socket.on('error', reject);
    socket.on('end', () => {
      const [cabecera = '', cuerpo = ''] = recibido.split('\r\n\r\n');
      resolve({ status: Number(cabecera.split(' ')[1]), cuerpo });
    });
  });
}

function cuerpoJson(texto: string): unknown {
  // Las respuestas de Express de estas pruebas no usan chunked: el cuerpo es el JSON completo.
  return JSON.parse(texto);
}

describe('Host no autorizado: rechazo antes del router (V2)', () => {
  test('GET con un Host ajeno responde 421 sin consultar el repositorio', async () => {
    const { app, llamadasAlRepositorio } = crearEscenario();

    const respuesta = await request(app).get(RUTA_PEDIDO).set('Cookie', cookiePrueba).set('Host', HOST_AJENO);

    assertRechazoPorHost(respuesta, llamadasAlRepositorio());
  });

  test('POST con un Host ajeno responde 421 sin crear el pedido', async () => {
    const { app, repositorio, llamadasAlRepositorio } = crearEscenario();

    const respuesta = await request(app).post('/api/pedidos').set('Host', HOST_AJENO).send(cuerpoPedido);

    assertRechazoPorHost(respuesta, llamadasAlRepositorio());
    assert.equal(repositorio.crear.mock.callCount(), 0);
  });

  test('PATCH con un Host ajeno responde 421 sin cambiar el estado', async () => {
    const { app, repositorio, llamadasAlRepositorio } = crearEscenario();

    const respuesta = await request(app)
      .patch(`${RUTA_PEDIDO}/estado`).set('Cookie', cookiePrueba)
      .set('Host', `${HOST_AJENO}:3000`)
      .send({ estado: 'cancelado' });

    assertRechazoPorHost(respuesta, llamadasAlRepositorio());
    assert.equal(repositorio.cancelar.mock.callCount(), 0);
  });
});

describe('Hosts locales permitidos', () => {
  const permitidos = [
    'localhost', 'localhost:3000', 'localhost:1', 'localhost:65535',
    '127.0.0.1', '127.0.0.1:3000',
    '[::1]', '[::1]:3000',
    'LOCALHOST', 'LocalHost:3000',
  ];

  for (const host of permitidos) {
    test(`acepta Host: ${host}`, async () => {
      const { app, repositorio } = crearEscenario();

      const respuesta = await request(app).get(RUTA_PEDIDO).set('Cookie', cookiePrueba).set('Host', host);

      assert.equal(respuesta.status, 200);
      assert.equal(repositorio.buscarPorId.mock.callCount(), 1);
    });
  }
});

describe('Hosts malformados, ambiguos o engañosos (rechazo de Express)', () => {
  const rechazados: readonly (readonly [string, string])[] = [
    ['dominio ajeno con puerto', `${HOST_AJENO}:3000`],
    ['prefijo engañoso', 'localhost.atacante.example'],
    ['subdominio de localhost', 'atacante.localhost'],
    ['sufijo pegado', 'localhostx'],
    ['prefijo pegado', 'xlocalhost'],
    ['guion engañoso', 'localhost-atacante.example'],
    ['IP local dentro de un dominio', '127.0.0.1.nip.io'],
    ['IP parecida', '127.0.0.10'],
    ['otra IP de loopback', '127.0.0.2'],
    ['IP abreviada', '127.1'],
    ['IP decimal', '2130706433'],
    ['IP hexadecimal', '0x7f000001'],
    ['todas las interfaces', '0.0.0.0'],
    ['punto final en localhost', 'localhost.'],
    ['punto final en la IP', '127.0.0.1.'],
    ['IPv6 sin corchetes', '::1'],
    ['corchete sin cerrar', '[::1'],
    ['corchete sin abrir', '::1]'],
    ['IPv6 expandida', '[0:0:0:0:0:0:0:1]'],
    ['IPv4 mapeada en IPv6', '[::ffff:127.0.0.1]'],
    ['puerto vacío', 'localhost:'],
    ['puerto 0', 'localhost:0'],
    ['puerto mayor que 65535', 'localhost:65536'],
    ['puerto no numérico', 'localhost:abc'],
    ['puerto negativo', 'localhost:-1'],
    ['puerto con ceros a la izquierda', 'localhost:03000'],
    ['dos puertos', 'localhost:3000:3000'],
    ['espacio antes del puerto', 'localhost: 3000'],
    ['credenciales', 'usuario@localhost'],
    ['arroba hacia otro host', 'localhost@atacante.example'],
    ['ruta en el Host', 'localhost/atacante'],
    ['fragmento en el Host', 'localhost#atacante'],
    ['consulta en el Host', 'localhost?atacante'],
    ['lista separada por coma', 'localhost,atacante.example'],
    ['espacio interno', 'localhost atacante.example'],
    ['codificación porcentual', '%6cocalhost'],
  ];

  for (const [descripcion, host] of rechazados) {
    test(`rechaza ${descripcion}: ${JSON.stringify(host)}`, async () => {
      const { app, llamadasAlRepositorio } = crearEscenario();

      const respuesta = await request(app).get(RUTA_PEDIDO).set('Cookie', cookiePrueba).set('Host', host);

      assertRechazoPorHost(respuesta, llamadasAlRepositorio());
    });
  }
});

describe('X-Forwarded-Host no reemplaza al Host real', () => {
  test('rechaza un Host ajeno aunque X-Forwarded-Host sea local', async () => {
    const { app, llamadasAlRepositorio } = crearEscenario();

    const respuesta = await request(app)
      .get(RUTA_PEDIDO).set('Cookie', cookiePrueba)
      .set('Host', HOST_AJENO)
      .set('X-Forwarded-Host', 'localhost');

    assertRechazoPorHost(respuesta, llamadasAlRepositorio());
  });

  test('rechaza un Host ajeno aunque la app confíe en proxies', async () => {
    const { app, llamadasAlRepositorio } = crearEscenario();
    // Con `trust proxy`, `req.hostname` toma X-Forwarded-Host: la validación debe leer el Host real.
    app.set('trust proxy', true);

    const respuesta = await request(app)
      .get(RUTA_PEDIDO).set('Cookie', cookiePrueba)
      .set('Host', HOST_AJENO)
      .set('X-Forwarded-Host', '127.0.0.1');

    assertRechazoPorHost(respuesta, llamadasAlRepositorio());
  });

  test('acepta un Host local aunque X-Forwarded-Host sea ajeno', async () => {
    const { app, repositorio } = crearEscenario();

    const respuesta = await request(app)
      .get(RUTA_PEDIDO).set('Cookie', cookiePrueba)
      .set('Host', 'localhost:3000')
      .set('X-Forwarded-Host', HOST_AJENO);

    assert.equal(respuesta.status, 200);
    assert.equal(repositorio.buscarPorId.mock.callCount(), 1);
  });
});

describe('Peticiones HTTP crudas', () => {
  describe('rechazos de Express (llegan a la aplicación)', () => {
    const casos: readonly (readonly [string, string])[] = [
      ['Host vacío', `GET ${RUTA_PEDIDO} HTTP/1.1\r\nHost:\r\nConnection: close\r\n\r\n`],
      ['HTTP/1.0 sin Host', `GET ${RUTA_PEDIDO} HTTP/1.0\r\n\r\n`],
      ['Host duplicado con el local primero',
        `GET ${RUTA_PEDIDO} HTTP/1.1\r\nHost: localhost\r\nHost: ${HOST_AJENO}\r\nConnection: close\r\n\r\n`],
      ['Host duplicado con el ajeno primero',
        `GET ${RUTA_PEDIDO} HTTP/1.1\r\nHost: ${HOST_AJENO}\r\nHost: localhost\r\nConnection: close\r\n\r\n`],
      ['Host duplicado con dos valores locales',
        `GET ${RUTA_PEDIDO} HTTP/1.1\r\nHost: localhost\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n`],
      ['forma absoluta hacia otro host',
        `GET http://${HOST_AJENO}${RUTA_PEDIDO} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`],
    ];

    for (const [descripcion, texto] of casos) {
      test(`rechaza ${descripcion} con 421`, async (context) => {
        const { app, llamadasAlRepositorio } = crearEscenario();
        const puerto = await escucharEnPuertoLibre(context, app);

        const respuesta = await enviarCrudo(puerto, texto);

        assert.equal(respuesta.status, 421);
        assertRechazoPorHost({ status: respuesta.status, body: cuerpoJson(respuesta.cuerpo) }, llamadasAlRepositorio());
      });
    }
  });

  describe('rechazos de Node.js (no llegan a Express)', () => {
    const casos: readonly (readonly [string, string])[] = [
      ['HTTP/1.1 sin Host', `GET ${RUTA_PEDIDO} HTTP/1.1\r\nConnection: close\r\n\r\n`],
      ['carácter NUL en el Host', `GET ${RUTA_PEDIDO} HTTP/1.1\r\nHost: local\x00host\r\nConnection: close\r\n\r\n`],
      ['Host plegado en dos líneas', `GET ${RUTA_PEDIDO} HTTP/1.1\r\nHost: localhost\r\n ${HOST_AJENO}\r\nConnection: close\r\n\r\n`],
    ];

    for (const [descripcion, texto] of casos) {
      test(`Node.js responde 400 ante ${descripcion}`, async (context) => {
        const { app, llamadasAlRepositorio } = crearEscenario();
        const puerto = await escucharEnPuertoLibre(context, app);

        const respuesta = await enviarCrudo(puerto, texto);

        assert.equal(respuesta.status, 400);
        assert.ok(!respuesta.cuerpo.includes('"code"'), 'La respuesta no debe venir del errorHandler de Express.');
        assert.equal(llamadasAlRepositorio(), 0);
      });
    }
  });
});
