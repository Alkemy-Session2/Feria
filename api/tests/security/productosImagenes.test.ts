import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import type { ServicioImagenes } from '../../src/infrastructure/cloudinary/cloudinary.service.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import type { PedidosRepository } from '../../src/modules/pedidos/pedidos.repository.js';
import { AppError } from '../../src/shared/errors/AppError.js';
import { LIMITE_IMAGEN_BYTES } from '../../src/shared/security/validarImagenBinaria.js';
import { conSesionDePrueba, conSesionDeRol, cookiePrueba } from '../support/autenticacion.js';
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { gestionSinUso } from '../support/repositorios.js';

const COOPERATIVA_ID = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBP')]);
const URL_CLD = 'https://res.cloudinary.com/demo/image/upload/v1/foto.webp';

const sinUso = (): never => {
  throw new Error('La prueba no llega a esta operación.');
};

const pedidosRepository: PedidosRepository = {
  crear: sinUso,
  listar: sinUso,
  listarDelComprador: sinUso,
  buscarDelComprador: sinUso,
  buscarPorId: sinUso,
  actualizarEstado: sinUso,
  cancelar: sinUso,
};

function crearEscenario(opciones: {
  rol?: 'cooperativa' | 'comprador' | 'admin';
  activa?: boolean;
  subir?: ServicioImagenes['subirImagenCooperativa'];
} = {}) {
  const subirImagenCooperativa = mock.fn<ServicioImagenes['subirImagenCooperativa']>(
    opciones.subir ?? (async () => URL_CLD),
  );
  const actualizarLogo = mock.fn(async (_id: string, logoUrl: string | null) => (
    opciones.activa === false
      ? { error: 'COOPERATIVE_UNAVAILABLE' as const }
      : { cooperativa: { id: COOPERATIVA_ID, nombre: 'Altiplano', logoUrl } }
  ));
  const authDeps = opciones.rol === undefined || opciones.rol === 'cooperativa'
    ? conSesionDePrueba(COOPERATIVA_ID)
    : conSesionDeRol(opciones.rol);

  const app = createApp({
    pedidosRepository,
    productosRepository: {
      ...gestionSinUso,
      listarCatalogo: sinUso,
      verificarCooperativaActiva: async () => opciones.activa ?? true,
      actualizarLogo,
    },
    now: () => new Date(0),
    generateId: sinUso,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba(),
    ...authDeps,
    servicioImagenes: { subirImagenCooperativa },
  });

  return { app, subirImagenCooperativa, actualizarLogo };
}

describe('Seguridad y validaciones de /api/cooperativa/imagenes y /api/cooperativa/logo', () => {
  test('exige sesión de cooperativa antes de leer o subir archivos', async () => {
    const { app, subirImagenCooperativa } = crearEscenario();

    await request(app)
      .post('/api/cooperativa/imagenes')
      .set('Content-Type', 'image/webp')
      .send(WEBP)
      .expect(401);

    for (const rol of ['comprador', 'admin'] as const) {
      const otroRol = crearEscenario({ rol });
      const res = await request(otroRol.app)
        .post('/api/cooperativa/imagenes')
        .set('Cookie', cookiePrueba)
        .set('Content-Type', 'image/webp')
        .send(WEBP)
        .expect(403);
      assert.equal(res.body.code, 'FORBIDDEN');
    }

    assert.equal(subirImagenCooperativa.mock.callCount(), 0);
  });

  test('rechaza SVG/JSON (415), contenido falsificado (400) y archivos > 2 MB (413)', async () => {
    const { app, subirImagenCooperativa } = crearEscenario();

    const svg = await request(app)
      .post('/api/cooperativa/imagenes')
      .set('Cookie', cookiePrueba)
      .set('Content-Type', 'image/svg+xml')
      .send('<svg/>')
      .expect(415);
    assert.equal(svg.body.code, 'UNSUPPORTED_MEDIA_TYPE');

    const falso = await request(app)
      .post('/api/cooperativa/imagenes')
      .set('Cookie', cookiePrueba)
      .set('Content-Type', 'image/png')
      .send(Buffer.from('no soy un png'))
      .expect(400);
    assert.equal(falso.body.code, 'VALIDATION_ERROR');

    const grande = await request(app)
      .post('/api/cooperativa/imagenes')
      .set('Cookie', cookiePrueba)
      .set('Content-Type', 'image/webp')
      .send(Buffer.concat([WEBP, Buffer.alloc(LIMITE_IMAGEN_BYTES)]))
      .expect(413);
    assert.equal(grande.body.code, 'PAYLOAD_TOO_LARGE');

    assert.equal(subirImagenCooperativa.mock.callCount(), 0);
  });

  test('rechaza cooperativa inactiva (422) y propaga 503 cuando Cloudinary falla', async () => {
    const inactiva = crearEscenario({ activa: false });
    const res422 = await request(inactiva.app)
      .post('/api/cooperativa/imagenes')
      .set('Cookie', cookiePrueba)
      .set('Content-Type', 'image/webp')
      .send(WEBP)
      .expect(422);
    assert.equal(res422.body.code, 'COOPERATIVE_UNAVAILABLE');
    assert.equal(inactiva.subirImagenCooperativa.mock.callCount(), 0);

    const caido = crearEscenario({
      subir: async () => {
        throw new AppError('IMAGE_STORAGE_UNAVAILABLE');
      },
    });
    const res503 = await request(caido.app)
      .post('/api/cooperativa/imagenes')
      .set('Cookie', cookiePrueba)
      .set('Content-Type', 'image/webp')
      .send(WEBP)
      .expect(503);
    assert.equal(res503.body.code, 'IMAGE_STORAGE_UNAVAILABLE');
  });

  test('sube una imagen válida con el cooperativaId de la sesión y permite guardar/borrar logo', async () => {
    const { app, subirImagenCooperativa, actualizarLogo } = crearEscenario();

    const subida = await request(app)
      .post('/api/cooperativa/imagenes')
      .set('Cookie', cookiePrueba)
      .set('Content-Type', 'image/webp')
      .send(WEBP)
      .expect(201);
    assert.deepEqual(subida.body, { data: { imagenUrl: URL_CLD } });
    assert.equal(subirImagenCooperativa.mock.calls[0]?.arguments[0]?.cooperativaId, COOPERATIVA_ID);

    const logoInvalido = await request(app)
      .patch('/api/cooperativa/logo')
      .set('Cookie', cookiePrueba)
      .set('Content-Type', 'application/json')
      .send({ logoUrl: 'https://externo.test/logo.png' })
      .expect(400);
    assert.equal(logoInvalido.body.code, 'VALIDATION_ERROR');

    const logoOk = await request(app)
      .patch('/api/cooperativa/logo')
      .set('Cookie', cookiePrueba)
      .set('Content-Type', 'application/json')
      .send({ logoUrl: URL_CLD })
      .expect(200);
    assert.deepEqual(logoOk.body, { data: { id: COOPERATIVA_ID, nombre: 'Altiplano', logoUrl: URL_CLD } });

    const logoBorrado = await request(app)
      .patch('/api/cooperativa/logo')
      .set('Cookie', cookiePrueba)
      .set('Content-Type', 'application/json')
      .send({ logoUrl: null })
      .expect(200);
    assert.deepEqual(logoBorrado.body, { data: { id: COOPERATIVA_ID, nombre: 'Altiplano', logoUrl: null } });
    assert.equal(actualizarLogo.mock.callCount(), 2);
  });
});
