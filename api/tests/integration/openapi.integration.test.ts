import { sesionDe } from '../support/sesionPostgres.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, mock, test } from 'node:test';
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import request, { type Response } from 'supertest';
import { parse } from 'yaml';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import { createPedidosPostgresRepository } from '../../src/infrastructure/persistence/postgres/pedidos.postgres.repository.js';
import { createProductosPostgresRepository } from '../../src/infrastructure/persistence/postgres/productos.postgres.repository.js';
import { createAuthPostgresRepository } from '../../src/infrastructure/persistence/postgres/auth.postgres.repository.js';
import type { AuthRepository } from '../../src/modules/auth/auth.repository.js';
import { AppError } from '../../src/shared/errors/AppError.js';
import { crearServicioClaves, type ServicioClaves } from '../../src/shared/security/claves.js';
import { crearLimitadorPeticiones } from '../../src/shared/security/limitadorPeticiones.js';
import { generarTokenSesion } from '../../src/shared/security/tokenSesion.js';
import type { PedidosRepository } from '../../src/modules/pedidos/pedidos.repository.js';
import type { ProductosRepository } from '../../src/modules/productos/productos.repository.js';
import { BaseDePruebas } from '../support/testDatabase.js';
import { gestionSinUso } from '../support/repositorios.js';
import { crearLimitadoresDePrueba, OPCIONES_LIMITE_PREDETERMINADAS } from '../support/limitadores.js';
import { dependenciasAuthSinUso } from '../support/autenticacion.js';
import { cambiarNodeEnv } from '../support/nodeEnv.js';

/*
 * Prueba de contrato: docs/openapi.yaml frente a la API real. Usa createApp con los repositorios de
 * PostgreSQL sobre feria_andina_test y datos iguales a los del seed de desarrollo; para provocar 500 usa
 * repositorios que fallan. Cada caso exige que el estado esté documentado para la operación y que la
 * respuesta cumpla lo documentado: el esquema JSON del cuerpo, `Location` en 201, `Allow` y el texto
 * en OPTIONS, y la ausencia de cuerpo en HEAD. También comprueba que cada estado documentado tenga un
 * caso, que las rutas de Express coincidan con las documentadas y que los ejemplos sean válidos.
 */

interface MediaDocumentada {
  readonly schema?: unknown;
  readonly example?: unknown;
  readonly examples?: Readonly<Record<string, { readonly value?: unknown; readonly $ref?: string }>>;
}

interface RespuestaDocumentada {
  readonly $ref?: string;
  readonly headers?: Readonly<Record<string, { readonly schema: unknown }>>;
  readonly content?: Readonly<Record<string, MediaDocumentada>>;
}

interface OperacionDocumentada {
  readonly requestBody?: { readonly content: Readonly<Record<string, MediaDocumentada>> };
  readonly responses: Readonly<Record<string, RespuestaDocumentada>>;
}

interface DocumentoOpenApi {
  readonly paths: Readonly<Record<string, Readonly<Record<string, OperacionDocumentada>>>>;
  readonly components: {
    readonly responses: Readonly<Record<string, RespuestaDocumentada>>;
    readonly examples: Readonly<Record<string, { readonly value: unknown }>>;
  };
}

const RUTA_DOCUMENTO = new URL('../../../docs/openapi.yaml', import.meta.url);
const documento: DocumentoOpenApi = parse(readFileSync(RUTA_DOCUMENTO, 'utf8'));

const ajv = new Ajv2020({ strict: false, allErrors: true, validateSchema: false });
addFormats.default(ajv);
ajv.addSchema(documento, 'oas');

/** Escapa un segmento para un puntero JSON. */
function segmento(texto: string): string {
  return texto.replace(/~/g, '~0').replace(/\//g, '~1');
}

function nombreDeReferencia(ref: string): string {
  return ref.slice(ref.lastIndexOf('/') + 1);
}

/** Puntero de la respuesta documentada, resolviendo una `$ref` a `components/responses`. */
function punteroDeRespuesta(ruta: string, metodo: string, estado: string): string {
  const respuesta = documento.paths[ruta]?.[metodo]?.responses[estado];
  assert.ok(respuesta, `${metodo.toUpperCase()} ${ruta} no documenta ${estado}`);
  return respuesta.$ref === undefined
    ? `oas#/paths/${segmento(ruta)}/${metodo}/responses/${estado}`
    : `oas${respuesta.$ref}`;
}

function respuestaDocumentada(ruta: string, metodo: string, estado: string): RespuestaDocumentada {
  const respuesta = documento.paths[ruta]?.[metodo]?.responses[estado];
  assert.ok(respuesta, `${metodo.toUpperCase()} ${ruta} no documenta ${estado}`);
  return respuesta.$ref === undefined ? respuesta : documento.components.responses[nombreDeReferencia(respuesta.$ref)] ?? {};
}

const validadores = new Map<string, ValidateFunction>();

/** Valida `valor` contra el esquema del puntero; devuelve los errores o `null`. */
function erroresDe(puntero: string, valor: unknown): string | null {
  let validador = validadores.get(puntero);

  if (validador === undefined) {
    validador = ajv.compile({ $ref: puntero });
    validadores.set(puntero, validador);
  }

  return validador(valor) ? null : ajv.errorsText(validador.errors);
}

/** Comprueba que la respuesta real cumpla lo documentado para (ruta, método, estado). */
function cumpleLoDocumentado(ruta: string, metodo: string, respuesta: Response): void {
  const estado = String(respuesta.status);
  const documentada = respuestaDocumentada(ruta, metodo, estado);
  const puntero = punteroDeRespuesta(ruta, metodo, estado);
  const tipo = respuesta.headers['content-type'] ?? '';

  if (documentada.content === undefined && metodo !== 'head') {
    // Sin cuerpo documentado (204): la respuesta real tampoco lo tiene.
    assert.equal(respuesta.text ?? '', '');
  } else if (metodo === 'head') {
    assert.equal(documentada.content, undefined, 'HEAD no debe documentar cuerpo');
    assert.equal(respuesta.text ?? '', '');
    assert.match(tipo, /^application\/json/);
  } else {
    comprobarCuerpo(puntero, documentada, respuesta, tipo);
  }

  for (const encabezado of Object.keys(documentada.headers ?? {})) {
    const recibido: unknown = respuesta.headers[encabezado.toLowerCase()];
    // `Set-Cookie` llega como lista: se documenta una sola cookie por respuesta.
    const valor = Array.isArray(recibido) && recibido.length === 1 ? recibido[0] : recibido;
    assert.equal(erroresDe(`${puntero}/headers/${encabezado}/schema`, valor), null, `encabezado ${encabezado}`);
  }
}

function comprobarCuerpo(puntero: string, documentada: RespuestaDocumentada, respuesta: Response, tipo: string): void {
  const media = Object.keys(documentada.content ?? {});
  assert.equal(media.length, 1, 'cada respuesta documenta un único tipo de contenido');
  const tipoDocumentado = media[0] ?? '';
  assert.ok(tipo.startsWith(tipoDocumentado), `Content-Type ${tipo}, documentado ${tipoDocumentado}`);
  const cuerpo = tipoDocumentado === 'application/json' ? respuesta.body : respuesta.text;
  assert.equal(erroresDe(`${puntero}/content/${segmento(tipoDocumentado)}/schema`, cuerpo), null);
}

// --- Datos iguales a los del seed de desarrollo (api/src/infrastructure/seeds/dev.seed.ts) ---
const ALTIPLANO = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';
const VALLE_VERDE = '7a2d3c9f-5b4e-4f8a-8d2b-3e6f9a1b2c34';
const QUINUA = '0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34';
const MIEL = '9d4a1e7b-3c5f-4b2a-a6d8-1e3f5a7b9c45';
const MACA = 'a1b2c3d4-0001-4000-8000-000000000001';
const CHUNO = 'a1b2c3d4-0002-4000-8000-000000000002';
const CAFE = 'b2c3d4e5-0001-4000-8000-000000000001';
const CARO = 'f0000000-0000-4000-8000-000000000001';
const INEXISTENTE = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const HOST_AJENO = 'atacante.example';
const ORIGEN_AJENO = 'https://atacante.example';

let base: BaseDePruebas;
let cookiePropia: string;

function crearAplicacion() {
  return createApp({
    pedidosRepository: createPedidosPostgresRepository(base.pool),
    productosRepository: createProductosPostgresRepository(base.pool),
    now: () => new Date(),
    generateId: randomUUID,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba(),
    ...dependenciasAuthSinUso(),
    authRepository: createAuthPostgresRepository(base.pool),
  });
}

/** Aplicación cuyo limitador de creación permite una sola petición por ventana. */
function crearAplicacionConLimiteDeUno() {
  return createApp({
    pedidosRepository: createPedidosPostgresRepository(base.pool),
    productosRepository: createProductosPostgresRepository(base.pool),
    now: () => new Date(),
    generateId: randomUUID,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba({ maximo: 1 }),
    ...dependenciasAuthSinUso(),
    authRepository: createAuthPostgresRepository(base.pool),
  });
}

const falla = (): Promise<never> => Promise.reject(new Error('falla simulada'));
const pedidosQueFallan: PedidosRepository = { crear: falla, listar: falla, buscarPorId: falla, actualizarEstado: falla, cancelar: falla };
const productosQueFallan: ProductosRepository = { ...gestionSinUso, listarCatalogo: falla };
function aplicacionConFalla() {
  return createApp({
    pedidosRepository: pedidosQueFallan,
    productosRepository: productosQueFallan,
    now: () => new Date(),
    generateId: randomUUID,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba(),
    ...dependenciasAuthSinUso(),
    authRepository: createAuthPostgresRepository(base.pool),
  });
}

// --- Autenticación: repositorio real, scrypt con parámetros reducidos (NODE_ENV=test en `before`) ---
const U_ALTIPLANO = 'c0a8e1f2-0001-4000-8000-000000000001';
const CORREO_SEED = 'altiplano@example.test';
const CLAVE_SEED = 'clave-de-ejemplo-ficticia';
let clavesDePrueba: ServicioClaves;

const ocupado: ServicioClaves = {
  hashear: () => Promise.reject(new AppError('SERVICE_BUSY')),
  verificar: () => Promise.reject(new AppError('SERVICE_BUSY')),
  verificarSinUsuario: () => Promise.reject(new AppError('SERVICE_BUSY')),
};
const authQueFalla: AuthRepository = {
  buscarUsuarioPorCorreo: falla,
  reservarIntento: falla,
  devolverIntento: falla,
  completarInicioSesion: falla,
  buscarSesion: falla,
  eliminarSesion: falla,
};

function crearAplicacionAuth(opciones: { servicioClaves?: ServicioClaves; authRepository?: AuthRepository; maximoSesion?: number } = {}) {
  const limitadores = crearLimitadoresDePrueba();
  return createApp({
    pedidosRepository: createPedidosPostgresRepository(base.pool),
    productosRepository: createProductosPostgresRepository(base.pool),
    now: () => new Date(),
    generateId: randomUUID,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: opciones.maximoSesion === undefined
      ? limitadores
      : { sesion: crearLimitadorPeticiones({ ...OPCIONES_LIMITE_PREDETERMINADAS, maximo: opciones.maximoSesion }), pedidos: limitadores.pedidos },
    authRepository: opciones.authRepository ?? createAuthPostgresRepository(base.pool),
    servicioClaves: opciones.servicioClaves ?? clavesDePrueba,
    sesionCookieSegura: true,
  });
}

const ejemploDeSesion = documento.paths['/api/auth/sesion']?.post?.requestBody?.content['application/json']?.examples?.usuarioDelSeed?.value;

function iniciarSesion(app = crearAplicacionAuth(), cuerpo: unknown = ejemploDeSesion) {
  return request(app).post('/api/auth/sesion').set('Content-Type', 'application/json').send(cuerpo as object);
}

/** Inicia sesión con el usuario del seed y devuelve el encabezado `Cookie` para reenviarla. */
async function cookieDeSesion(): Promise<string> {
  const respuesta = await iniciarSesion();
  assert.equal(respuesta.status, 201);
  const setCookie = respuesta.headers['set-cookie'] as unknown as string[];
  return (setCookie[0] ?? '').split(';')[0] ?? '';
}

/** Cookie con un token de formato válido, para llegar al repositorio. */
const cookieDesconocida = () => `__Host-feria_sesion=${generarTokenSesion()}`;

/** Bloquea el correo del seed hasta dentro de 15 minutos. */
async function bloquearCorreo(): Promise<void> {
  await base.pool.query(
    `INSERT INTO intentos_login (correo, fallidos, bloqueado_hasta, ciclo, actualizado_en)
     VALUES ($1, 5, now() + interval '15 minutes', gen_random_uuid(), now())`,
    [CORREO_SEED],
  );
}

/** Agota el límite por conexión de inicio de sesión (máximo 1) y devuelve la segunda petición. */
async function superarLimiteSesion(): Promise<Response> {
  const app = crearAplicacionAuth({ maximoSesion: 1 });
  await iniciarSesion(app);
  return iniciarSesion(app);
}

const ejemploDeCreacion = documento.paths['/api/pedidos']?.post?.requestBody?.content['application/json']?.examples?.dosLineas?.value;
const cuerpoDeCreacion = ejemploDeCreacion as Record<string, unknown>;
const cuerpoGrande = JSON.stringify({ relleno: 'x'.repeat(102400) });

function crearPedido(app = crearAplicacion(), cuerpo: unknown = cuerpoDeCreacion) {
  return request(app).post('/api/pedidos').set('Content-Type', 'application/json').send(cuerpo as object);
}

function conLineas(lineas: readonly { productoId: string; cantidad: number }[]) {
  return { ...cuerpoDeCreacion, lineas };
}

/** Crea un pedido real y devuelve su id. */
async function idDePedidoNuevo(): Promise<string> {
  const respuesta = await crearPedido();
  assert.equal(respuesta.status, 201);
  return respuesta.body.data.id;
}

function cambiarEstado(id: string, cuerpo: unknown, app = crearAplicacion()) {
  return request(app).patch(`/api/pedidos/${id}/estado`).set('Cookie', cookiePropia).set('Content-Type', 'application/json').send(cuerpo as object);
}

interface Caso {
  readonly ruta: string;
  readonly metodo: 'get' | 'post' | 'patch' | 'delete' | 'head' | 'options';
  readonly estado: number;
  readonly descripcion: string;
  readonly enviar: () => Promise<Response>;
}

const P = '/api/productos';
const PP = '/api/pedidos';
const PI = '/api/pedidos/{id}';
const PE = '/api/pedidos/{id}/estado';
const PS = '/api/auth/sesion';

const PC = '/api/cooperativas';
const PR = '/api/cooperativa/productos';
const PRI = '/api/cooperativa/productos/{id}';
const alta = { nombre: 'Nuevo', precioCentavos: 400, stock: 2 };

function casosListado(ruta: string, privado: boolean): Caso[] {
  const casos: Caso[] = [];
  for (const metodo of ['get', 'head'] as const) {
    const listar = (app = crearAplicacion()) => {
      const peticion = request(app)[metodo](ruta);
      return privado ? peticion.set('Cookie', cookiePropia) : peticion;
    };
    casos.push(
      { ruta, metodo, estado: 200, descripcion: 'listado', enviar: async () => {
        if (ruta === PP) await idDePedidoNuevo();
        return listar();
      } },
      { ruta, metodo, estado: 400, descripcion: 'filtro desconocido', enviar: () => listar().query({ otro: 1 }) },
      { ruta, metodo, estado: 421, descripcion: 'host ajeno', enviar: () => listar().set('Host', HOST_AJENO) },
      { ruta, metodo, estado: 500, descripcion: 'error de lectura', enviar: () => listar(aplicacionConFalla()) },
    );
    if (privado) {
      casos.push({ ruta, metodo, estado: 401, descripcion: 'sin sesión', enviar: () => request(crearAplicacion())[metodo](ruta) });
    }
  }
  return casos;
}

function casosProducto(metodo: 'post' | 'patch'): Caso[] {
  const crear = metodo === 'post';
  const ruta = crear ? PR : PRI;
  const url = crear ? PR : `${PR}/${QUINUA}`;
  const datos = crear ? alta : { version: 1, stock: 0 };
  const escribir = (cuerpo: object | string = datos, app = crearAplicacion()) =>
    request(app)[metodo](url).set('Cookie', cookiePropia).type('json').send(cuerpo);
  return [
    { ruta, metodo, estado: crear ? 201 : 200, descripcion: 'guardar', enviar: () => escribir() },
    { ruta, metodo, estado: 400, descripcion: 'campo ajeno', enviar: () => escribir({ ...datos, cooperativaId: VALLE_VERDE }) },
    { ruta, metodo, estado: 401, descripcion: 'sin sesión', enviar: () => request(crearAplicacion())[metodo](url) },
    { ruta, metodo, estado: 403, descripcion: 'origen ajeno', enviar: () => escribir().set('Origin', ORIGEN_AJENO) },
    { ruta, metodo, estado: 409, descripcion: 'nombre repetido', enviar: () => escribir({ ...datos, nombre: 'Harina de maca 250 g' }) },
    { ruta, metodo, estado: 413, descripcion: 'cuerpo grande', enviar: () => escribir(cuerpoGrande) },
    { ruta, metodo, estado: 415, descripcion: 'sin JSON', enviar: () => request(crearAplicacion())[metodo](url).set('Cookie', cookiePropia) },
    { ruta, metodo, estado: 421, descripcion: 'host ajeno', enviar: () => escribir().set('Host', HOST_AJENO) },
    { ruta, metodo, estado: 422, descripcion: 'cooperativa inactiva', enviar: async () => {
      await base.pool.query('UPDATE cooperativas SET activa = false WHERE id = $1', [ALTIPLANO]);
      return escribir();
    } },
    { ruta, metodo, estado: 500, descripcion: 'error al guardar', enviar: () => escribir(datos, aplicacionConFalla()) },
    { ruta, metodo: 'options', estado: 200, descripcion: 'métodos admitidos', enviar: () => request(crearAplicacion()).options(url) },
    { ruta, metodo: 'options', estado: 421, descripcion: 'host ajeno', enviar: () => request(crearAplicacion()).options(url).set('Host', HOST_AJENO) },
  ];
}

const casos: readonly Caso[] = [
  ...casosListado(PC, false),
  ...casosListado(PR, true),
  ...casosListado(PP, true),
  ...casosProducto('post'),
  ...casosProducto('patch'),
  { ruta: PC, metodo: 'options', estado: 200, descripcion: 'métodos admitidos', enviar: () => request(crearAplicacion()).options(PC) },
  { ruta: PC, metodo: 'options', estado: 421, descripcion: 'host ajeno', enviar: () => request(crearAplicacion()).options(PC).set('Host', HOST_AJENO) },
  { ruta: PRI, metodo: 'options', estado: 400, descripcion: 'codificación inválida', enviar: () => request(crearAplicacion()).options(`${PR}/%E0`) },
  { ruta: PRI, metodo: 'patch', estado: 404, descripcion: 'producto ajeno', enviar: () => request(crearAplicacion()).patch(`${PR}/${CAFE}`).set('Cookie', cookiePropia).send({ version: 1, stock: 0 }) },
  { ruta: PRI, metodo: 'patch', estado: 409, descripcion: 'versión anterior', enviar: () => request(crearAplicacion()).patch(`${PR}/${QUINUA}`).set('Cookie', cookiePropia).send({ version: 2, stock: 0 }) },
  { ruta: PI, metodo: 'get', estado: 401, descripcion: 'sin sesión', enviar: () => request(crearAplicacion()).get(`${PP}/${INEXISTENTE}`) },
  { ruta: PI, metodo: 'head', estado: 401, descripcion: 'sin sesión', enviar: () => request(crearAplicacion()).head(`${PP}/${INEXISTENTE}`) },
  { ruta: PE, metodo: 'patch', estado: 401, descripcion: 'sin sesión', enviar: () => request(crearAplicacion()).patch(`${PP}/${INEXISTENTE}/estado`) },
  // GET y HEAD /api/productos
  { ruta: P, metodo: 'get', estado: 200, descripcion: 'catálogo completo', enviar: () => request(crearAplicacion()).get(P) },
  { ruta: P, metodo: 'get', estado: 200, descripcion: 'filtro y paginación', enviar: () => request(crearAplicacion()).get(`${P}?cooperativaId=${ALTIPLANO}&limite=2`) },
  { ruta: P, metodo: 'get', estado: 400, descripcion: 'limite=0', enviar: () => request(crearAplicacion()).get(`${P}?limite=0`) },
  { ruta: P, metodo: 'get', estado: 400, descripcion: 'parámetro desconocido', enviar: () => request(crearAplicacion()).get(`${P}?pagina=1`) },
  { ruta: P, metodo: 'get', estado: 400, descripcion: 'parámetro repetido', enviar: () => request(crearAplicacion()).get(`${P}?limite=1&limite=2`) },
  { ruta: P, metodo: 'get', estado: 421, descripcion: 'Host ajeno', enviar: () => request(crearAplicacion()).get(P).set('Host', HOST_AJENO) },
  { ruta: P, metodo: 'get', estado: 500, descripcion: 'el repositorio falla', enviar: () => request(aplicacionConFalla()).get(P) },
  { ruta: P, metodo: 'head', estado: 200, descripcion: 'catálogo', enviar: () => request(crearAplicacion()).head(P) },
  { ruta: P, metodo: 'head', estado: 400, descripcion: 'limite=0', enviar: () => request(crearAplicacion()).head(`${P}?limite=0`) },
  { ruta: P, metodo: 'head', estado: 421, descripcion: 'Host ajeno', enviar: () => request(crearAplicacion()).head(P).set('Host', HOST_AJENO) },
  { ruta: P, metodo: 'head', estado: 500, descripcion: 'el repositorio falla', enviar: () => request(aplicacionConFalla()).head(P) },
  { ruta: P, metodo: 'options', estado: 200, descripcion: 'métodos admitidos', enviar: () => request(crearAplicacion()).options(P) },
  { ruta: P, metodo: 'options', estado: 421, descripcion: 'Host ajeno', enviar: () => request(crearAplicacion()).options(P).set('Host', HOST_AJENO) },

  // POST /api/pedidos
  { ruta: PP, metodo: 'post', estado: 201, descripcion: 'ejemplo del documento', enviar: () => crearPedido() },
  { ruta: PP, metodo: 'post', estado: 400, descripcion: 'JSON inválido', enviar: () => crearPedido(crearAplicacion(), '{"cooperativaId":') },
  { ruta: PP, metodo: 'post', estado: 400, descripcion: 'cantidad 0', enviar: () => crearPedido(crearAplicacion(), conLineas([{ productoId: QUINUA, cantidad: 0 }])) },
  { ruta: PP, metodo: 'post', estado: 400, descripcion: 'campo desconocido', enviar: () => crearPedido(crearAplicacion(), { ...cuerpoDeCreacion, total: 1 }) },
  { ruta: PP, metodo: 'post', estado: 409, descripcion: 'sin stock', enviar: () => crearPedido(crearAplicacion(), conLineas([{ productoId: MACA, cantidad: 1 }])) },
  { ruta: PP, metodo: 'post', estado: 413, descripcion: 'cuerpo mayor que 100 kB', enviar: () => crearPedido(crearAplicacion(), cuerpoGrande) },
  { ruta: PP, metodo: 'post', estado: 415, descripcion: 'text/plain', enviar: () => request(crearAplicacion()).post(PP).set('Content-Type', 'text/plain').send(JSON.stringify(cuerpoDeCreacion)) },
  { ruta: PP, metodo: 'post', estado: 415, descripcion: 'cuerpo comprimido', enviar: () => crearPedido().set('Content-Encoding', 'gzip') },
  { ruta: PP, metodo: 'post', estado: 201, descripcion: 'origen permitido', enviar: () => crearPedido().set('Origin', 'http://localhost:5173') },
  { ruta: PP, metodo: 'post', estado: 403, descripcion: 'Origin ajeno', enviar: () => crearPedido().set('Origin', ORIGEN_AJENO) },
  { ruta: PP, metodo: 'post', estado: 403, descripcion: 'sin Origin y Sec-Fetch-Site cross-site', enviar: () => crearPedido().set('Sec-Fetch-Site', 'cross-site') },
  { ruta: PP, metodo: 'post', estado: 421, descripcion: 'Host ajeno', enviar: () => crearPedido().set('Host', HOST_AJENO) },
  {
    ruta: PP, metodo: 'post', estado: 429, descripcion: 'límite superado, sin crear el pedido ni tocar el stock',
    enviar: async () => {
      const app = crearAplicacionConLimiteDeUno();
      assert.equal((await crearPedido(app)).status, 201);
      const pedidosAntes = (await base.pedidos()).length;
      const stockAntes = [await base.stockDe(QUINUA), await base.stockDe(MIEL)];
      const respuesta = await crearPedido(app);
      assert.equal((await base.pedidos()).length, pedidosAntes);
      assert.deepEqual([await base.stockDe(QUINUA), await base.stockDe(MIEL)], stockAntes);
      return respuesta;
    },
  },
  {
    ruta: PP, metodo: 'post', estado: 429, descripcion: 'límite superado antes de leer un JSON inválido',
    enviar: async () => {
      const app = crearAplicacionConLimiteDeUno();
      assert.equal((await crearPedido(app)).status, 201);
      return crearPedido(app, '{"cooperativaId":');
    },
  },
  { ruta: PP, metodo: 'post', estado: 422, descripcion: 'producto duplicado', enviar: () => crearPedido(crearAplicacion(), conLineas([{ productoId: QUINUA, cantidad: 1 }, { productoId: QUINUA, cantidad: 1 }])) },
  { ruta: PP, metodo: 'post', estado: 422, descripcion: 'cooperativa inexistente', enviar: () => crearPedido(crearAplicacion(), { ...cuerpoDeCreacion, cooperativaId: INEXISTENTE }) },
  { ruta: PP, metodo: 'post', estado: 422, descripcion: 'producto inactivo', enviar: () => crearPedido(crearAplicacion(), conLineas([{ productoId: CHUNO, cantidad: 1 }])) },
  { ruta: PP, metodo: 'post', estado: 422, descripcion: 'producto de otra cooperativa', enviar: () => crearPedido(crearAplicacion(), conLineas([{ productoId: CAFE, cantidad: 1 }])) },
  { ruta: PP, metodo: 'post', estado: 422, descripcion: 'total fuera de rango', enviar: () => crearPedido(crearAplicacion(), conLineas([{ productoId: CARO, cantidad: 2 }])) },
  { ruta: PP, metodo: 'post', estado: 500, descripcion: 'el repositorio falla', enviar: () => crearPedido(aplicacionConFalla()) },
  { ruta: PP, metodo: 'options', estado: 200, descripcion: 'métodos admitidos', enviar: () => request(crearAplicacion()).options(PP) },
  { ruta: PP, metodo: 'options', estado: 421, descripcion: 'Host ajeno', enviar: () => request(crearAplicacion()).options(PP).set('Host', HOST_AJENO) },

  // GET, HEAD y OPTIONS /api/pedidos/{id}
  { ruta: PI, metodo: 'get', estado: 200, descripcion: 'pedido creado', enviar: async () => request(crearAplicacion()).get(`${PP}/${await idDePedidoNuevo()}`).set('Cookie', cookiePropia) },
  { ruta: PI, metodo: 'get', estado: 200, descripcion: 'id en mayúsculas', enviar: async () => request(crearAplicacion()).get(`${PP}/${(await idDePedidoNuevo()).toUpperCase()}`).set('Cookie', cookiePropia) },
  { ruta: PI, metodo: 'get', estado: 400, descripcion: 'id inválido', enviar: () => request(crearAplicacion()).get(`${PP}/123`).set('Cookie', cookiePropia) },
  { ruta: PI, metodo: 'get', estado: 400, descripcion: 'codificación %E0', enviar: () => request(crearAplicacion()).get(`${PP}/%E0`).set('Cookie', cookiePropia) },
  { ruta: PI, metodo: 'get', estado: 404, descripcion: 'pedido inexistente', enviar: () => request(crearAplicacion()).get(`${PP}/${INEXISTENTE}`).set('Cookie', cookiePropia) },
  { ruta: PI, metodo: 'get', estado: 421, descripcion: 'Host ajeno', enviar: () => request(crearAplicacion()).get(`${PP}/${INEXISTENTE}`).set('Cookie', cookiePropia).set('Host', HOST_AJENO) },
  { ruta: PI, metodo: 'get', estado: 500, descripcion: 'el repositorio falla', enviar: () => request(aplicacionConFalla()).get(`${PP}/${INEXISTENTE}`).set('Cookie', cookiePropia) },
  { ruta: PI, metodo: 'head', estado: 200, descripcion: 'pedido creado', enviar: async () => request(crearAplicacion()).head(`${PP}/${await idDePedidoNuevo()}`).set('Cookie', cookiePropia) },
  { ruta: PI, metodo: 'head', estado: 400, descripcion: 'id inválido', enviar: () => request(crearAplicacion()).head(`${PP}/123`).set('Cookie', cookiePropia) },
  { ruta: PI, metodo: 'head', estado: 404, descripcion: 'pedido inexistente', enviar: () => request(crearAplicacion()).head(`${PP}/${INEXISTENTE}`).set('Cookie', cookiePropia) },
  { ruta: PI, metodo: 'head', estado: 421, descripcion: 'Host ajeno', enviar: () => request(crearAplicacion()).head(`${PP}/${INEXISTENTE}`).set('Cookie', cookiePropia).set('Host', HOST_AJENO) },
  { ruta: PI, metodo: 'head', estado: 500, descripcion: 'el repositorio falla', enviar: () => request(aplicacionConFalla()).head(`${PP}/${INEXISTENTE}`).set('Cookie', cookiePropia) },
  { ruta: PI, metodo: 'options', estado: 200, descripcion: 'id inexistente', enviar: () => request(crearAplicacion()).options(`${PP}/${INEXISTENTE}`) },
  { ruta: PI, metodo: 'options', estado: 200, descripcion: 'id sin formato UUID: no se valida', enviar: () => request(crearAplicacion()).options(`${PP}/123`) },
  { ruta: PI, metodo: 'options', estado: 400, descripcion: 'codificación %E0', enviar: () => request(crearAplicacion()).options(`${PP}/%E0`) },
  { ruta: PI, metodo: 'options', estado: 421, descripcion: 'Host ajeno', enviar: () => request(crearAplicacion()).options(`${PP}/${INEXISTENTE}`).set('Host', HOST_AJENO) },

  // PATCH y OPTIONS /api/pedidos/{id}/estado
  { ruta: PE, metodo: 'patch', estado: 200, descripcion: 'confirmar', enviar: async () => cambiarEstado(await idDePedidoNuevo(), { estado: 'confirmado' }) },
  {
    ruta: PE, metodo: 'patch', estado: 200, descripcion: 'cancelar un pendiente repone el stock',
    enviar: async () => {
      const respuesta = await cambiarEstado(await idDePedidoNuevo(), { estado: 'cancelado' });
      assert.equal(await base.stockDe(QUINUA), 50);
      return respuesta;
    },
  },
  { ruta: PE, metodo: 'patch', estado: 400, descripcion: 'estado desconocido', enviar: () => cambiarEstado(INEXISTENTE, { estado: 'enviado' }) },
  { ruta: PE, metodo: 'patch', estado: 400, descripcion: 'id inválido', enviar: () => cambiarEstado('123', { estado: 'confirmado' }) },
  {
    ruta: PE, metodo: 'patch', estado: 403, descripcion: 'Origin ajeno, sin cancelar ni reponer stock',
    enviar: async () => {
      const id = await idDePedidoNuevo();
      const stockAntes = await base.stockDe(QUINUA);
      const respuesta = await cambiarEstado(id, { estado: 'cancelado' }).set('Origin', ORIGEN_AJENO);
      assert.equal(await base.stockDe(QUINUA), stockAntes);
      assert.equal((await request(crearAplicacion()).get(`${PP}/${id}`).set('Cookie', cookiePropia)).body.data.estado, 'pendiente');
      return respuesta;
    },
  },
  { ruta: PE, metodo: 'patch', estado: 400, descripcion: 'JSON inválido', enviar: () => cambiarEstado(INEXISTENTE, '{') },
  { ruta: PE, metodo: 'patch', estado: 404, descripcion: 'pedido inexistente', enviar: () => cambiarEstado(INEXISTENTE, { estado: 'confirmado' }) },
  {
    ruta: PE, metodo: 'patch', estado: 409, descripcion: 'cancelar un entregado',
    enviar: async () => {
      const id = await idDePedidoNuevo();
      assert.equal((await cambiarEstado(id, { estado: 'confirmado' })).status, 200);
      assert.equal((await cambiarEstado(id, { estado: 'entregado' })).status, 200);
      return cambiarEstado(id, { estado: 'cancelado' });
    },
  },
  { ruta: PE, metodo: 'patch', estado: 413, descripcion: 'cuerpo mayor que 100 kB', enviar: () => cambiarEstado(INEXISTENTE, cuerpoGrande) },
  { ruta: PE, metodo: 'patch', estado: 415, descripcion: 'text/plain', enviar: () => request(crearAplicacion()).patch(`${PP}/${INEXISTENTE}/estado`).set('Cookie', cookiePropia).set('Content-Type', 'text/plain').send('{"estado":"confirmado"}') },
  { ruta: PE, metodo: 'patch', estado: 421, descripcion: 'Host ajeno', enviar: () => cambiarEstado(INEXISTENTE, { estado: 'confirmado' }).set('Host', HOST_AJENO) },
  { ruta: PE, metodo: 'patch', estado: 500, descripcion: 'el repositorio falla', enviar: () => cambiarEstado(INEXISTENTE, { estado: 'confirmado' }, aplicacionConFalla()) },
  { ruta: PE, metodo: 'options', estado: 200, descripcion: 'métodos admitidos', enviar: () => request(crearAplicacion()).options(`${PP}/${INEXISTENTE}/estado`) },
  { ruta: PE, metodo: 'options', estado: 400, descripcion: 'codificación %E0', enviar: () => request(crearAplicacion()).options(`${PP}/%E0/estado`) },
  { ruta: PE, metodo: 'options', estado: 421, descripcion: 'Host ajeno', enviar: () => request(crearAplicacion()).options(`${PP}/${INEXISTENTE}/estado`).set('Host', HOST_AJENO) },

  // POST /api/auth/sesion
  { ruta: PS, metodo: 'post', estado: 201, descripcion: 'ejemplo del documento', enviar: () => iniciarSesion() },
  { ruta: PS, metodo: 'post', estado: 201, descripcion: 'origen permitido y correo en mayúsculas', enviar: () => iniciarSesion(crearAplicacionAuth(), { correo: 'Altiplano@Example.TEST', clave: CLAVE_SEED }).set('Origin', 'http://localhost:5173') },
  { ruta: PS, metodo: 'post', estado: 400, descripcion: 'JSON inválido', enviar: () => iniciarSesion(crearAplicacionAuth(), '{"correo":') },
  { ruta: PS, metodo: 'post', estado: 400, descripcion: 'correo con espacios', enviar: () => iniciarSesion(crearAplicacionAuth(), { correo: ` ${CORREO_SEED}`, clave: CLAVE_SEED }) },
  { ruta: PS, metodo: 'post', estado: 400, descripcion: 'campo desconocido', enviar: () => iniciarSesion(crearAplicacionAuth(), { correo: CORREO_SEED, clave: CLAVE_SEED, cooperativaId: ALTIPLANO }) },
  { ruta: PS, metodo: 'post', estado: 401, descripcion: 'contraseña incorrecta', enviar: () => iniciarSesion(crearAplicacionAuth(), { correo: CORREO_SEED, clave: 'otra-clave-ficticia' }) },
  { ruta: PS, metodo: 'post', estado: 401, descripcion: 'correo inexistente', enviar: () => iniciarSesion(crearAplicacionAuth(), { correo: 'nadie@example.test', clave: CLAVE_SEED }) },
  { ruta: PS, metodo: 'post', estado: 403, descripcion: 'Origin ajeno', enviar: () => iniciarSesion().set('Origin', ORIGEN_AJENO) },
  { ruta: PS, metodo: 'post', estado: 413, descripcion: 'cuerpo mayor que 100 kB', enviar: () => iniciarSesion(crearAplicacionAuth(), cuerpoGrande) },
  { ruta: PS, metodo: 'post', estado: 415, descripcion: 'text/plain', enviar: () => request(crearAplicacionAuth()).post(PS).set('Content-Type', 'text/plain').send('{}') },
  { ruta: PS, metodo: 'post', estado: 421, descripcion: 'Host ajeno', enviar: () => iniciarSesion().set('Host', HOST_AJENO) },
  { ruta: PS, metodo: 'post', estado: 429, descripcion: 'límite por conexión', enviar: () => superarLimiteSesion() },
  { ruta: PS, metodo: 'post', estado: 429, descripcion: 'correo bloqueado', enviar: async () => {
    await bloquearCorreo();
    return iniciarSesion();
  } },
  { ruta: PS, metodo: 'post', estado: 500, descripcion: 'el repositorio falla', enviar: () => iniciarSesion(crearAplicacionAuth({ authRepository: authQueFalla })) },
  { ruta: PS, metodo: 'post', estado: 503, descripcion: 'verificación saturada', enviar: () => iniciarSesion(crearAplicacionAuth({ servicioClaves: ocupado })) },
  { ruta: PS, metodo: 'options', estado: 200, descripcion: 'métodos admitidos', enviar: () => request(crearAplicacionAuth()).options(PS) },
  { ruta: PS, metodo: 'options', estado: 421, descripcion: 'Host ajeno', enviar: () => request(crearAplicacionAuth()).options(PS).set('Host', HOST_AJENO) },

  // GET, HEAD y DELETE /api/auth/sesion
  { ruta: PS, metodo: 'get', estado: 200, descripcion: 'sesión vigente', enviar: async () => request(crearAplicacionAuth()).get(PS).set('Cookie', await cookieDeSesion()) },
  { ruta: PS, metodo: 'get', estado: 401, descripcion: 'sin cookie', enviar: () => request(crearAplicacionAuth()).get(PS) },
  { ruta: PS, metodo: 'get', estado: 401, descripcion: 'token desconocido', enviar: () => request(crearAplicacionAuth()).get(PS).set('Cookie', cookieDesconocida()) },
  { ruta: PS, metodo: 'get', estado: 421, descripcion: 'Host ajeno', enviar: () => request(crearAplicacionAuth()).get(PS).set('Host', HOST_AJENO) },
  { ruta: PS, metodo: 'get', estado: 500, descripcion: 'el repositorio falla', enviar: () => request(crearAplicacionAuth({ authRepository: authQueFalla })).get(PS).set('Cookie', cookieDesconocida()) },
  { ruta: PS, metodo: 'head', estado: 200, descripcion: 'sesión vigente', enviar: async () => request(crearAplicacionAuth()).head(PS).set('Cookie', await cookieDeSesion()) },
  { ruta: PS, metodo: 'head', estado: 401, descripcion: 'sin cookie', enviar: () => request(crearAplicacionAuth()).head(PS) },
  { ruta: PS, metodo: 'head', estado: 421, descripcion: 'Host ajeno', enviar: () => request(crearAplicacionAuth()).head(PS).set('Host', HOST_AJENO) },
  { ruta: PS, metodo: 'head', estado: 500, descripcion: 'el repositorio falla', enviar: () => request(crearAplicacionAuth({ authRepository: authQueFalla })).head(PS).set('Cookie', cookieDesconocida()) },
  { ruta: PS, metodo: 'delete', estado: 204, descripcion: 'cierra la sesión', enviar: async () => request(crearAplicacionAuth()).delete(PS).set('Cookie', await cookieDeSesion()) },
  { ruta: PS, metodo: 'delete', estado: 401, descripcion: 'sin sesión válida', enviar: () => request(crearAplicacionAuth()).delete(PS).set('Cookie', cookieDesconocida()) },
  { ruta: PS, metodo: 'delete', estado: 403, descripcion: 'Origin ajeno', enviar: async () => request(crearAplicacionAuth()).delete(PS).set('Cookie', await cookieDeSesion()).set('Origin', ORIGEN_AJENO) },
  { ruta: PS, metodo: 'delete', estado: 421, descripcion: 'Host ajeno', enviar: () => request(crearAplicacionAuth()).delete(PS).set('Host', HOST_AJENO) },
  { ruta: PS, metodo: 'delete', estado: 500, descripcion: 'el repositorio falla', enviar: () => request(crearAplicacionAuth({ authRepository: authQueFalla })).delete(PS).set('Cookie', cookieDesconocida()) },
];

let restaurarNodeEnv: () => void;
let hashClaveSeed: string;

before(async () => {
  restaurarNodeEnv = cambiarNodeEnv('test');
  base = await BaseDePruebas.abrir();
  clavesDePrueba = crearServicioClaves({ parametros: 'pruebas' });
  hashClaveSeed = await clavesDePrueba.hashear(CLAVE_SEED);
});

after(async () => {
  await base.cerrar();
  restaurarNodeEnv();
});

beforeEach(async () => {
  await base.limpiar();
  await base.crearCooperativa({ id: ALTIPLANO, nombre: 'Cooperativa Altiplano' });
  await base.crearCooperativa({ id: VALLE_VERDE, nombre: 'Cooperativa Valle Verde' });
  await base.crearProducto({ id: QUINUA, cooperativaId: ALTIPLANO, nombre: 'Quinua real 1 kg', precioCentavos: 1999, descuentoPb: 1500, stock: 50 });
  await base.crearProducto({ id: MIEL, cooperativaId: ALTIPLANO, nombre: 'Miel de altura 500 g', precioCentavos: 550, descuentoPb: 1000, stock: 20 });
  await base.crearProducto({ id: MACA, cooperativaId: ALTIPLANO, nombre: 'Harina de maca 250 g', precioCentavos: 1200, stock: 0 });
  await base.crearProducto({ id: CHUNO, cooperativaId: ALTIPLANO, nombre: 'Chuño 1 kg', precioCentavos: 800, stock: 10, activo: false });
  await base.crearProducto({ id: CAFE, cooperativaId: VALLE_VERDE, nombre: 'Café de altura 500 g', precioCentavos: 2500, stock: 30 });
  await base.crearProducto({ id: 'b2c3d4e5-0002-4000-8000-000000000002', cooperativaId: VALLE_VERDE, nombre: 'Tejido de alpaca', precioCentavos: 15000, descuentoPb: 500, stock: 5 });
  await base.pool.query(
    `INSERT INTO usuarios (id, cooperativa_id, correo, clave_hash, creado_en, actualizado_en)
     VALUES ($1, $2, $3, $4, now(), now())`,
    [U_ALTIPLANO, ALTIPLANO, CORREO_SEED, hashClaveSeed],
  );
  cookiePropia = await sesionDe(base, ALTIPLANO, new Date());
  await base.crearProducto({ id: CARO, cooperativaId: ALTIPLANO, nombre: 'Producto de precio máximo', precioCentavos: Number.MAX_SAFE_INTEGER, stock: 10 });
});

describe('OpenAPI: el documento', () => {
  test('las rutas de Express son exactamente las operaciones GET, POST, PATCH y DELETE documentadas', () => {
    interface Capa {
      readonly route?: { readonly path: string; readonly methods: Readonly<Record<string, boolean>> };
      readonly handle?: { readonly stack?: readonly Capa[] };
    }
    const rutas = (pila: readonly Capa[]): string[] => pila.flatMap((capa) => {
      if (capa.route !== undefined) {
        const { path } = capa.route;
        return Object.keys(capa.route.methods).map((metodo) => `${metodo.toUpperCase()} ${path}`);
      }
      return capa.handle?.stack === undefined ? [] : rutas(capa.handle.stack);
    });
    const app = crearAplicacion() as unknown as { readonly router: { readonly stack: readonly Capa[] } };
    const documentadas = Object.entries(documento.paths).flatMap(([ruta, operaciones]) => Object.keys(operaciones)
      .filter((metodo) => metodo !== 'head' && metodo !== 'options')
      .map((metodo) => `${metodo.toUpperCase()} ${ruta.replace(/\{(\w+)\}/g, ':$1')}`));

    assert.deepEqual(rutas(app.router.stack).sort(), documentadas.sort());
  });

  test('cada ruta documenta OPTIONS, y HEAD si tiene GET', () => {
    for (const [ruta, operaciones] of Object.entries(documento.paths)) {
      assert.ok(operaciones.options, `${ruta} sin OPTIONS`);
      assert.equal(operaciones.head !== undefined, operaciones.get !== undefined, `${ruta}: HEAD y GET no coinciden`);
    }
  });

  test('cada estado documentado tiene al menos un caso, y cada caso un estado documentado', () => {
    const conCaso = new Set(casos.map((caso) => `${caso.metodo} ${caso.ruta} ${caso.estado}`));
    const documentados = Object.entries(documento.paths).flatMap(([ruta, operaciones]) => Object.entries(operaciones)
      .flatMap(([metodo, operacion]) => Object.keys(operacion.responses).map((estado) => `${metodo} ${ruta} ${estado}`)));

    assert.deepEqual([...new Set(documentados)].filter((clave) => !conCaso.has(clave)), []);
    assert.deepEqual([...conCaso].filter((clave) => !documentados.includes(clave)), []);
  });

  test('los ejemplos de petición y de respuesta cumplen sus esquemas', () => {
    const errores: string[] = [];

    for (const [ruta, operaciones] of Object.entries(documento.paths)) {
      for (const [metodo, operacion] of Object.entries(operaciones)) {
        for (const [nombre, ejemplo] of Object.entries(operacion.requestBody?.content['application/json']?.examples ?? {})) {
          const error = erroresDe(`oas#/paths/${segmento(ruta)}/${metodo}/requestBody/content/application~1json/schema`, ejemplo.value);
          if (error !== null) errores.push(`${metodo} ${ruta} petición ${nombre}: ${error}`);
        }

        for (const estado of Object.keys(operacion.responses)) {
          const media = respuestaDocumentada(ruta, metodo, estado).content?.['application/json'];
          const puntero = `${punteroDeRespuesta(ruta, metodo, estado)}/content/application~1json/schema`;
          const ejemplos: [string, unknown][] = Object.entries(media?.examples ?? {}).map(([nombre, ejemplo]) => [
            nombre,
            ejemplo.$ref === undefined ? ejemplo.value : documento.components.examples[nombreDeReferencia(ejemplo.$ref)]?.value,
          ]);
          if (media?.example !== undefined) ejemplos.push(['example', media.example]);

          for (const [nombre, valor] of ejemplos) {
            const error = erroresDe(puntero, valor);
            if (error !== null) errores.push(`${metodo} ${ruta} ${estado} ${nombre}: ${error}`);
          }
        }
      }
    }

    assert.deepEqual(errores, []);
  });
});

describe('OpenAPI: la API real cumple lo documentado', () => {
  for (const caso of casos) {
    test(`${caso.metodo.toUpperCase()} ${caso.ruta} ${caso.estado}: ${caso.descripcion}`, async (context) => {
      const registro = mock.method(console, 'error', () => {});
      context.after(() => registro.mock.restore());

      const respuesta = await caso.enviar();

      assert.equal(respuesta.status, caso.estado);
      cumpleLoDocumentado(caso.ruta, caso.metodo, respuesta);

      if (caso.ruta === PS) {
        // Toda respuesta de autenticación generada por Express, también los errores y HEAD.
        assert.equal(respuesta.headers['cache-control'], 'no-store');
        assert.ok(respuestaDocumentada(caso.ruta, caso.metodo, String(respuesta.status)).headers?.['Cache-Control'], 'documenta Cache-Control');
      }

      if (caso.estado === 201 && caso.ruta === PP) {
        assert.equal(respuesta.headers.location, `/api/pedidos/${respuesta.body.data.id}`);
      }
    });
  }

  test('el ejemplo de GET /api/productos coincide con la respuesta real', async () => {
    const respuesta = await request(crearAplicacion()).get(`${P}?cooperativaId=${ALTIPLANO}&limite=2`);
    const ejemplo = documento.paths[P]?.get?.responses['200']?.content?.['application/json']?.examples?.primeraPagina?.value;

    assert.deepEqual(respuesta.body, ejemplo);
  });

  test('el ejemplo de la sesión coincide con la respuesta real de POST y GET /api/auth/sesion', async () => {
    const ejemplo = documento.components.examples.SesionAltiplano?.value;
    const inicio = await iniciarSesion();
    const cookie = ((inicio.headers['set-cookie'] as unknown as string[])[0] ?? '').split(';')[0] ?? '';

    assert.deepEqual(inicio.body, ejemplo);
    assert.deepEqual((await request(crearAplicacionAuth()).get(PS).set('Cookie', cookie)).body, ejemplo);
  });

  test('el ejemplo de POST /api/pedidos coincide con la respuesta real, salvo el id y las fechas', async () => {
    const respuesta = await crearPedido();
    const ejemplo = documento.components.examples.PedidoPendiente?.value as { data: Record<string, unknown> };
    const sinVariables = (pedido: Record<string, unknown>) => ({ ...pedido, id: '-', creadoEn: '-', actualizadoEn: '-' });

    assert.deepEqual(sinVariables(respuesta.body.data), sinVariables(ejemplo.data));
  });
});

describe('OpenAPI: enrutamiento de Express documentado', () => {
  test('las rutas no distinguen mayúsculas', async () => {
    const id = await idDePedidoNuevo();

    assert.deepEqual((await request(crearAplicacion()).get('/API/PRODUCTOS')).body, (await request(crearAplicacion()).get(P)).body);
    assert.equal((await request(crearAplicacion()).get(`/Api/Pedidos/${id.toUpperCase()}`).set('Cookie', cookiePropia)).body.data.id, id);
  });

  test('se admite una barra final, pero no dos', async () => {
    const id = await idDePedidoNuevo();

    assert.deepEqual((await request(crearAplicacion()).get(`${P}/`)).body, (await request(crearAplicacion()).get(P)).body);
    const confirmado = await request(crearAplicacion()).patch(`${PP}/${id}/estado/`).set('Cookie', cookiePropia).set('Content-Type', 'application/json').send({ estado: 'confirmado' });
    assert.equal(confirmado.status, 200);
    assert.equal(confirmado.body.data.estado, 'confirmado');

    const doble = await request(crearAplicacion()).get(`${P}//`);
    assert.equal(doble.status, 404);
    assert.equal(doble.body.code, 'ROUTE_NOT_FOUND');
  });

  test('un método no definido sigue respondiendo 404 ROUTE_NOT_FOUND', async () => {
    for (const respuesta of [await request(crearAplicacion()).delete(P), await request(crearAplicacion()).put(`${PP}/${INEXISTENTE}`)]) {
      assert.equal(respuesta.status, 404);
      assert.equal(respuesta.body.code, 'ROUTE_NOT_FOUND');
    }
  });
});
