import { sesionDe, sesionDeRol } from '../support/sesionPostgres.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import request, { type Response } from 'supertest';
import { parse } from 'yaml';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import { createPedidosPostgresRepository } from '../../src/infrastructure/persistence/postgres/pedidos.postgres.repository.js';
import { createProductosPostgresRepository } from '../../src/infrastructure/persistence/postgres/productos.postgres.repository.js';
import { createAdminPostgresRepository } from '../../src/infrastructure/persistence/postgres/admin.postgres.repository.js';
import { createAuthPostgresRepository } from '../../src/infrastructure/persistence/postgres/auth.postgres.repository.js';
import { crearServicioClaves, type ServicioClaves } from '../../src/shared/security/claves.js';
import { BaseDePruebas } from '../support/testDatabase.js';
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { cambiarNodeEnv } from '../support/nodeEnv.js';

/*
 * Prueba de contrato: docs/openapi.yaml frente a la API real. Usa createApp con los repositorios de
 * PostgreSQL sobre feria_andina_test y datos ficticios. Cada caso exige que el estado esté documentado para la operación y que la
 * respuesta cumpla lo documentado: el esquema JSON del cuerpo, `Location` en 201, `Allow` y el texto
 * en OPTIONS, y la ausencia de cuerpo en HEAD. También comprueba que cada operación de negocio tenga un
 * caso exitoso, que las rutas de Express coincidan con las documentadas y que los ejemplos sean válidos.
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

let base: BaseDePruebas;
let cookiePropia: string;
let cookieComprador: string;
let cookieAdmin: string;

// --- Autenticación: repositorio real, scrypt con parámetros reducidos (NODE_ENV=test en `before`) ---
const U_ALTIPLANO = 'c0a8e1f2-0001-4000-8000-000000000001';
const CORREO_SEED = 'altiplano@example.test';
const CLAVE_SEED = 'clave-de-ejemplo-ficticia';
let clavesDePrueba: ServicioClaves;

function crearAplicacion() {
  return createApp({
    pedidosRepository: createPedidosPostgresRepository(base.pool),
    productosRepository: createProductosPostgresRepository(base.pool),
    adminRepository: createAdminPostgresRepository(base.pool),
    now: () => new Date(),
    generateId: randomUUID,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba(),
    authRepository: createAuthPostgresRepository(base.pool),
    servicioClaves: clavesDePrueba,
    servicioImagenes: { subirImagenCooperativa: async () => 'https://res.cloudinary.com/feria-test/image/upload/v1/demo.webp' },
    pasarelaPagos: {
      crearPreferencia: async ({ pedidoId }) => ({
        preferenciaId: 'pref-openapi-1',
        urlPago: `https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=pref-openapi-1&pedido=${pedidoId}`,
      }),
      consultarPago: async (mpPaymentId) => {
        const { rows } = await base.pool.query<{ id: string; total_centavos: string }>(
          'SELECT id, total_centavos FROM pedidos ORDER BY creado_en DESC LIMIT 1',
        );
        const ultimo = rows[0];
        return {
          mpPaymentId,
          estado: 'approved',
          externalReference: ultimo?.id ?? null,
          moneda: 'ARS',
          montoCentavos: ultimo === undefined ? null : Number(ultimo.total_centavos),
        };
      },
      verificarFirmaWebhook: () => {},
    },
    sesionCookieSegura: true,
  });
}

const ejemploDeSesion = documento.paths['/api/auth/sesion']?.post?.requestBody?.content['application/json']?.examples?.usuarioDelSeed?.value;

function iniciarSesion(app = crearAplicacion(), cuerpo: unknown = ejemploDeSesion) {
  return request(app).post('/api/auth/sesion').set('Content-Type', 'application/json').send(cuerpo as object);
}

/** Inicia sesión con el usuario del seed y devuelve el encabezado `Cookie` para reenviarla. */
async function cookieDeSesion(): Promise<string> {
  const respuesta = await iniciarSesion();
  assert.equal(respuesta.status, 201);
  const setCookie = respuesta.headers['set-cookie'] as unknown as string[];
  return (setCookie[0] ?? '').split(';')[0] ?? '';
}
const ejemploDeCreacion = documento.paths['/api/pedidos']?.post?.requestBody?.content['application/json']?.examples?.dosLineas?.value;
const cuerpoDeCreacion = ejemploDeCreacion as Record<string, unknown>;
const cuerpoGrande = JSON.stringify({ relleno: 'x'.repeat(102400) });

function crearPedido(app = crearAplicacion(), cuerpo: unknown = cuerpoDeCreacion, cookie = cookieComprador) {
  return request(app).post('/api/pedidos').set('Cookie', cookie).set('Content-Type', 'application/json').send(cuerpo as object);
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
const PD = '/api/productos/{id}';
const PDOCS = '/api/docs';
const POAS = '/api/openapi.yaml';
const PP = '/api/pedidos';
const PI = '/api/pedidos/{id}';
const PE = '/api/pedidos/{id}/estado';
const PCOMP = '/api/pedidos/{id}/comprobante';
const PPREF = '/api/pedidos/{id}/pago/preferencia';
const PSYNC = '/api/pedidos/{id}/pago/sincronizar';
const PWH = '/api/pagos/webhook';
const PMP = '/api/mis-pedidos';
const PMPI = '/api/mis-pedidos/{id}';
const PS = '/api/auth/sesion';
const PPERFIL = '/api/auth/perfil';
const PCLAVE = '/api/auth/clave';
const PREG = '/api/auth/registro';
const PAC = '/api/admin/cooperativas';
const PAD = '/api/admin/dashboard';
const PACI = '/api/admin/cooperativas/{id}';
const PACP = '/api/admin/cooperativas/{cooperativaId}/productos/{id}';
const PACE = '/api/admin/cooperativas/{cooperativaId}/pedidos/{id}/estado';
const PAU = '/api/admin/usuarios';
const PARS = '/api/admin/restablecimientos';
const PRC = '/api/auth/clave/restablecer';

const PC = '/api/cooperativas';
const PCL = '/api/cooperativa/logo';
const PCI = '/api/cooperativa/imagenes';
const PR = '/api/cooperativa/productos';
const PRI = '/api/cooperativa/productos/{id}';
const alta = { nombre: 'Nuevo', precioCentavos: 400, stock: 2 };
const WEBP_MINIMO = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBP')]);


function listado(ruta: string, privado: boolean): Caso {
  return {
    ruta, metodo: 'get', estado: 200, descripcion: 'listado',
    enviar: async () => {
      if (ruta === PP) await idDePedidoNuevo();
      const peticion = request(crearAplicacion()).get(ruta);
      return privado ? peticion.set('Cookie', cookiePropia) : peticion;
    },
  };
}

const casos: readonly Caso[] = [
  { ruta: PDOCS, metodo: 'get', estado: 200, descripcion: 'referencia interactiva Scalar', enviar: () => request(crearAplicacion()).get(PDOCS) },
  { ruta: POAS, metodo: 'get', estado: 200, descripcion: 'especificación OpenAPI YAML', enviar: () => request(crearAplicacion()).get(POAS) },
  listado(PC, false),
  listado(PR, true),
  listado(PP, true),
  { ruta: PCL, metodo: 'patch', estado: 200, descripcion: 'actualiza logo propio', enviar: () => request(crearAplicacion()).patch(PCL).set('Cookie', cookiePropia).send({ logoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/logo.webp' }) },
  { ruta: PCI, metodo: 'post', estado: 201, descripcion: 'sube imagen webp', enviar: () => request(crearAplicacion()).post(PCI).set('Cookie', cookiePropia).set('Content-Type', 'image/webp').send(WEBP_MINIMO) },
  { ruta: PCI, metodo: 'post', estado: 415, descripcion: 'rechaza tipo no admitido', enviar: () => request(crearAplicacion()).post(PCI).set('Cookie', cookiePropia).set('Content-Type', 'image/svg+xml').send('<svg/>') },
  { ruta: PR, metodo: 'post', estado: 201, descripcion: 'alta', enviar: () => request(crearAplicacion()).post(PR).set('Cookie', cookiePropia).send(alta) },
  { ruta: PRI, metodo: 'patch', estado: 200, descripcion: 'edición', enviar: () => request(crearAplicacion()).patch(`${PR}/${QUINUA}`).set('Cookie', cookiePropia).send({ version: 1, stock: 0 }) },
  { ruta: PRI, metodo: 'patch', estado: 404, descripcion: 'producto ajeno', enviar: () => request(crearAplicacion()).patch(`${PR}/${CAFE}`).set('Cookie', cookiePropia).send({ version: 1, stock: 0 }) },
  { ruta: PRI, metodo: 'patch', estado: 409, descripcion: 'versión anterior', enviar: () => request(crearAplicacion()).patch(`${PR}/${QUINUA}`).set('Cookie', cookiePropia).send({ version: 2, stock: 0 }) },
  { ruta: P, metodo: 'get', estado: 200, descripcion: 'filtro y paginación', enviar: () => request(crearAplicacion()).get(`${P}?cooperativaId=${ALTIPLANO}&limite=2`) },
  { ruta: P, metodo: 'head', estado: 200, descripcion: 'catálogo', enviar: () => request(crearAplicacion()).head(P) },
  { ruta: P, metodo: 'options', estado: 200, descripcion: 'métodos admitidos', enviar: () => request(crearAplicacion()).options(P) },
  { ruta: PD, metodo: 'get', estado: 200, descripcion: 'detalle público de producto', enviar: () => request(crearAplicacion()).get(`${P}/${QUINUA}`) },
  { ruta: PD, metodo: 'get', estado: 404, descripcion: 'producto inactivo oculto en detalle', enviar: () => request(crearAplicacion()).get(`${P}/${CHUNO}`) },
  { ruta: PP, metodo: 'post', estado: 201, descripcion: 'ejemplo del documento', enviar: () => crearPedido() },
  { ruta: PP, metodo: 'post', estado: 400, descripcion: 'cantidad 0', enviar: () => crearPedido(crearAplicacion(), conLineas([{ productoId: QUINUA, cantidad: 0 }])) },
  { ruta: PP, metodo: 'post', estado: 401, descripcion: 'sin sesión', enviar: () => request(crearAplicacion()).post(PP).set('Content-Type', 'application/json').send(cuerpoDeCreacion) },
  { ruta: PP, metodo: 'post', estado: 413, descripcion: 'cuerpo mayor que 100 kB', enviar: () => crearPedido(crearAplicacion(), cuerpoGrande) },
  { ruta: PP, metodo: 'post', estado: 415, descripcion: 'text/plain', enviar: () => request(crearAplicacion()).post(PP).set('Cookie', cookieComprador).set('Content-Type', 'text/plain').send(JSON.stringify(cuerpoDeCreacion)) },
  { ruta: PP, metodo: 'post', estado: 422, descripcion: 'producto inactivo', enviar: () => crearPedido(crearAplicacion(), conLineas([{ productoId: CHUNO, cantidad: 1 }])) },
  { ruta: PP, metodo: 'post', estado: 422, descripcion: 'producto de otra cooperativa', enviar: () => crearPedido(crearAplicacion(), conLineas([{ productoId: CAFE, cantidad: 1 }])) },
  { ruta: PP, metodo: 'get', estado: 403, descripcion: 'acceso con rol comprador', enviar: () => request(crearAplicacion()).get(PP).set('Cookie', cookieComprador) },
  { ruta: PR, metodo: 'get', estado: 403, descripcion: 'acceso con rol comprador', enviar: () => request(crearAplicacion()).get(PR).set('Cookie', cookieComprador) },
  { ruta: PI, metodo: 'get', estado: 200, descripcion: 'pedido creado', enviar: async () => request(crearAplicacion()).get(`${PP}/${await idDePedidoNuevo()}`).set('Cookie', cookiePropia) },
  { ruta: PE, metodo: 'patch', estado: 200, descripcion: 'confirmar', enviar: async () => cambiarEstado(await idDePedidoNuevo(), { estado: 'confirmado' }) },
  { ruta: PCOMP, metodo: 'get', estado: 200, descripcion: 'comprobante propio del comprador', enviar: async () => request(crearAplicacion()).get(`${PP}/${await idDePedidoNuevo()}/comprobante`).set('Cookie', cookieComprador) },
  {
    ruta: PPREF,
    metodo: 'post',
    estado: 201,
    descripcion: 'crea preferencia de pago en Mercado Pago',
    enviar: async () => {
      const creado = await crearPedido(crearAplicacion(), { ...cuerpoDeCreacion, medioPago: 'mercadopago' });
      assert.equal(creado.status, 201);
      return request(crearAplicacion()).post(`${PP}/${creado.body.data.id}/pago/preferencia`).set('Cookie', cookieComprador);
    },
  },
  {
    ruta: PSYNC,
    metodo: 'post',
    estado: 200,
    descripcion: 'sincroniza pago aprobado desde retorno',
    enviar: async () => {
      const creado = await crearPedido(crearAplicacion(), { ...cuerpoDeCreacion, medioPago: 'mercadopago' });
      assert.equal(creado.status, 201);
      return request(crearAplicacion())
        .post(`${PP}/${creado.body.data.id}/pago/sincronizar`)
        .set('Cookie', cookieComprador)
        .send({ paymentId: '987654321' });
    },
  },
  {
    ruta: PWH,
    metodo: 'post',
    estado: 200,
    descripcion: 'procesa notificación webhook firmada',
    enviar: async () => {
      const creado = await crearPedido(crearAplicacion(), { ...cuerpoDeCreacion, medioPago: 'mercadopago' });
      assert.equal(creado.status, 201);
      return request(crearAplicacion()).post(PWH).send({ type: 'payment', data: { id: '987654322' } });
    },
  },
  { ruta: PMP, metodo: 'get', estado: 200, descripcion: 'pedidos propios del comprador', enviar: async () => { await idDePedidoNuevo(); return request(crearAplicacion()).get(PMP).set('Cookie', cookieComprador); } },
  { ruta: PMP, metodo: 'get', estado: 400, descripcion: 'estado desconocido', enviar: () => request(crearAplicacion()).get(`${PMP}?estado=otro`).set('Cookie', cookieComprador) },
  { ruta: PMP, metodo: 'get', estado: 401, descripcion: 'sin sesión', enviar: () => request(crearAplicacion()).get(PMP) },
  { ruta: PMP, metodo: 'head', estado: 200, descripcion: 'pedidos propios sin cuerpo', enviar: () => request(crearAplicacion()).head(PMP).set('Cookie', cookieComprador) },
  { ruta: PMP, metodo: 'options', estado: 200, descripcion: 'métodos admitidos', enviar: () => request(crearAplicacion()).options(PMP) },
  { ruta: PMPI, metodo: 'get', estado: 200, descripcion: 'pedido propio del comprador', enviar: async () => request(crearAplicacion()).get(`${PMP}/${await idDePedidoNuevo()}`).set('Cookie', cookieComprador) },
  { ruta: PMPI, metodo: 'get', estado: 400, descripcion: 'id inválido', enviar: () => request(crearAplicacion()).get(`${PMP}/no-es-uuid`).set('Cookie', cookieComprador) },
  { ruta: PMPI, metodo: 'get', estado: 401, descripcion: 'sin sesión', enviar: () => request(crearAplicacion()).get(`${PMP}/${randomUUID()}`) },
  { ruta: PMPI, metodo: 'get', estado: 404, descripcion: 'pedido de otra cuenta', enviar: async () => request(crearAplicacion()).get(`${PMP}/${await idDePedidoNuevo()}`).set('Cookie', cookieAdmin) },
  { ruta: PMPI, metodo: 'head', estado: 404, descripcion: 'pedido inexistente sin cuerpo', enviar: () => request(crearAplicacion()).head(`${PMP}/${randomUUID()}`).set('Cookie', cookieComprador) },
  { ruta: PMPI, metodo: 'options', estado: 200, descripcion: 'métodos admitidos', enviar: () => request(crearAplicacion()).options(`${PMP}/cualquiera`) },
  { ruta: PS, metodo: 'post', estado: 201, descripcion: 'ejemplo del documento', enviar: () => iniciarSesion() },
  { ruta: PS, metodo: 'post', estado: 401, descripcion: 'contraseña incorrecta', enviar: () => iniciarSesion(crearAplicacion(), { correo: CORREO_SEED, clave: 'otra-clave-ficticia' }) },
  { ruta: PS, metodo: 'get', estado: 200, descripcion: 'sesión vigente', enviar: async () => request(crearAplicacion()).get(PS).set('Cookie', await cookieDeSesion()) },
  { ruta: PS, metodo: 'delete', estado: 204, descripcion: 'cierra la sesión', enviar: async () => request(crearAplicacion()).delete(PS).set('Cookie', await cookieDeSesion()) },
  { ruta: PPERFIL, metodo: 'patch', estado: 200, descripcion: 'actualiza perfil propio', enviar: () => request(crearAplicacion()).patch(PPERFIL).set('Cookie', cookieComprador).set('Content-Type', 'application/json').send({ nombre: 'Lucía' }) },
  { ruta: PCLAVE, metodo: 'patch', estado: 204, descripcion: 'cambia contraseña propia', enviar: async () => request(crearAplicacion()).patch(PCLAVE).set('Cookie', await cookieDeSesion()).set('Content-Type', 'application/json').send({ claveActual: CLAVE_SEED, claveNueva: 'nueva-clave-de-ejemplo-ficticia' }) },
  { ruta: PCLAVE, metodo: 'patch', estado: 401, descripcion: 'contraseña actual incorrecta', enviar: () => request(crearAplicacion()).patch(PCLAVE).set('Cookie', cookiePropia).set('Content-Type', 'application/json').send({ claveActual: 'incorrecta-de-ejemplo', claveNueva: 'nueva-clave-de-ejemplo-ficticia' }) },
  { ruta: PREG, metodo: 'post', estado: 201, descripcion: 'registro de comprador', enviar: () => request(crearAplicacion()).post(PREG).set('Content-Type', 'application/json').send({ nombre: 'Ana', apellido: 'Pérez', correo: 'nuevo@example.test', clave: CLAVE_SEED }) },
  { ruta: PREG, metodo: 'post', estado: 409, descripcion: 'correo duplicado', enviar: () => request(crearAplicacion()).post(PREG).set('Content-Type', 'application/json').send({ nombre: 'Ana', apellido: 'Pérez', correo: CORREO_SEED, clave: CLAVE_SEED }) },
  { ruta: PAC, metodo: 'get', estado: 200, descripcion: 'admin lista cooperativas', enviar: () => request(crearAplicacion()).get(PAC).set('Cookie', cookieAdmin) },
  { ruta: PAC, metodo: 'get', estado: 403, descripcion: 'cooperativa no es admin', enviar: () => request(crearAplicacion()).get(PAC).set('Cookie', cookiePropia) },
  { ruta: PAC, metodo: 'post', estado: 201, descripcion: 'admin crea cooperativa', enviar: () => request(crearAplicacion()).post(PAC).set('Cookie', cookieAdmin).send({ nombre: 'Cooperativa Sur' }) },
  { ruta: PAC, metodo: 'post', estado: 409, descripcion: 'nombre de cooperativa repetido', enviar: () => request(crearAplicacion()).post(PAC).set('Cookie', cookieAdmin).send({ nombre: 'Cooperativa Altiplano' }) },
  { ruta: PACI, metodo: 'patch', estado: 200, descripcion: 'admin edita cooperativa', enviar: () => request(crearAplicacion()).patch(`${PAC}/${ALTIPLANO}`).set('Cookie', cookieAdmin).send({ activa: false }) },
  { ruta: PACI, metodo: 'patch', estado: 404, descripcion: 'cooperativa inexistente', enviar: () => request(crearAplicacion()).patch(`${PAC}/${randomUUID()}`).set('Cookie', cookieAdmin).send({ activa: false }) },
  { ruta: PARS, metodo: 'post', estado: 201, descripcion: 'admin genera enlace de restablecimiento', enviar: () => request(crearAplicacion()).post(PARS).set('Cookie', cookieAdmin).send({ correo: CORREO_SEED }) },
  { ruta: PARS, metodo: 'post', estado: 404, descripcion: 'cuenta inexistente', enviar: () => request(crearAplicacion()).post(PARS).set('Cookie', cookieAdmin).send({ correo: 'nadie@example.test' }) },
  { ruta: PARS, metodo: 'post', estado: 403, descripcion: 'cooperativa no es admin', enviar: () => request(crearAplicacion()).post(PARS).set('Cookie', cookiePropia).send({ correo: CORREO_SEED }) },
  { ruta: PARS, metodo: 'options', estado: 200, descripcion: 'métodos admitidos', enviar: () => request(crearAplicacion()).options(PARS) },
  { ruta: PRC, metodo: 'post', estado: 204, descripcion: 'restablece con enlace del admin', enviar: async () => {
    const app = crearAplicacion();
    const { body } = await request(app).post(PARS).set('Cookie', cookieAdmin).send({ correo: CORREO_SEED });
    return request(app).post(PRC).set('Content-Type', 'application/json').send({ token: body.data.token, claveNueva: 'nueva-clave-de-ejemplo-ficticia' });
  } },
  { ruta: PRC, metodo: 'post', estado: 400, descripcion: 'enlace inexistente', enviar: () => request(crearAplicacion()).post(PRC).set('Content-Type', 'application/json').send({ token: 'A'.repeat(43), claveNueva: 'nueva-clave-de-ejemplo-ficticia' }) },
  { ruta: PRC, metodo: 'post', estado: 400, descripcion: 'token con formato inválido', enviar: () => request(crearAplicacion()).post(PRC).set('Content-Type', 'application/json').send({ token: 'corto', claveNueva: 'nueva-clave-de-ejemplo-ficticia' }) },
  { ruta: PRC, metodo: 'options', estado: 200, descripcion: 'métodos admitidos', enviar: () => request(crearAplicacion()).options(PRC) },
  { ruta: PAU, metodo: 'post', estado: 201, descripcion: 'admin crea usuario de cooperativa', enviar: () => request(crearAplicacion()).post(PAU).set('Cookie', cookieAdmin).send({ cooperativaId: ALTIPLANO, correo: 'otro@example.test', clave: CLAVE_SEED }) },
  { ruta: PAU, metodo: 'post', estado: 404, descripcion: 'cooperativa inexistente', enviar: () => request(crearAplicacion()).post(PAU).set('Cookie', cookieAdmin).send({ cooperativaId: randomUUID(), correo: 'otro@example.test', clave: CLAVE_SEED }) },
  { ruta: PAD, metodo: 'get', estado: 200, descripcion: 'admin consulta dashboard consolidado', enviar: async () => { await idDePedidoNuevo(); return request(crearAplicacion()).get(PAD).set('Cookie', cookieAdmin); } },
  { ruta: PAD, metodo: 'get', estado: 403, descripcion: 'cooperativa no accede al dashboard admin', enviar: () => request(crearAplicacion()).get(PAD).set('Cookie', cookiePropia) },
  { ruta: PACP, metodo: 'patch', estado: 200, descripcion: 'admin reabastece stock de producto', enviar: () => request(crearAplicacion()).patch(`${PAC}/${ALTIPLANO}/productos/${MACA}`).set('Cookie', cookieAdmin).send({ version: 1, stock: 15 }) },
  { ruta: PACE, metodo: 'patch', estado: 200, descripcion: 'admin cambia estado de pedido', enviar: async () => request(crearAplicacion()).patch(`${PAC}/${ALTIPLANO}/pedidos/${await idDePedidoNuevo()}/estado`).set('Cookie', cookieAdmin).send({ estado: 'confirmado' }) },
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
    `INSERT INTO usuarios (id, rol, cooperativa_id, correo, clave_hash, creado_en, actualizado_en)
     VALUES ($1, 'cooperativa', $2, $3, $4, now(), now())`,
    [U_ALTIPLANO, ALTIPLANO, CORREO_SEED, hashClaveSeed],
  );
  cookiePropia = await sesionDe(base, ALTIPLANO, new Date());
  cookieComprador = await sesionDeRol(base, 'comprador', new Date());
  cookieAdmin = await sesionDeRol(base, 'admin', new Date());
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

  test('cada operación de negocio documentada tiene un caso de éxito real', () => {
    const operaciones = Object.entries(documento.paths).flatMap(([ruta, metodos]) =>
      Object.keys(metodos).filter((metodo) => !['head', 'options'].includes(metodo))
        .map((metodo) => `${metodo} ${ruta}`));
    const exitos = casos.filter(({ estado }) => estado >= 200 && estado < 300)
      .map(({ metodo, ruta }) => `${metodo} ${ruta}`);
    assert.deepEqual(operaciones.filter((clave) => !exitos.includes(clave)), []);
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
    test(`${caso.metodo.toUpperCase()} ${caso.ruta} ${caso.estado}: ${caso.descripcion}`, async () => {
      const respuesta = await caso.enviar();

      assert.equal(respuesta.status, caso.estado);
      cumpleLoDocumentado(caso.ruta, caso.metodo, respuesta);

      if (caso.ruta === PS || caso.ruta === PREG || caso.ruta === PPERFIL || caso.ruta === PCLAVE || caso.ruta === PRC) {
        // Toda respuesta de autenticación generada por Express, incluidos los errores.
        assert.equal(respuesta.headers['cache-control'], 'no-store');
        assert.ok(respuestaDocumentada(caso.ruta, caso.metodo, String(respuesta.status)).headers?.['Cache-Control'], 'documenta Cache-Control');
      }

      if (caso.estado === 201 && caso.ruta === PP) {
        assert.equal(respuesta.headers.location, `/api/pedidos/${respuesta.body.data.id}`);
      }
    });
  }
});
