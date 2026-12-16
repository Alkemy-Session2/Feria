import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import type { AdminRepository, CooperativaAdmin, UsuarioCooperativaAdmin } from '../../../src/modules/admin/admin.repository.js';
import {
  validarCrearCooperativa,
  validarCrearUsuarioCooperativa,
  validarEditarCooperativa,
  validarRestablecimiento,
} from '../../../src/modules/admin/admin.schemas.js';
import { createAdminService } from '../../../src/modules/admin/admin.service.js';
import { AppError } from '../../../src/shared/errors/AppError.js';
import type { ServicioClaves } from '../../../src/shared/security/claves.js';
import { hashTokenSesion } from '../../../src/shared/security/tokenSesion.js';

const AHORA = new Date('2026-12-15T12:00:00.000Z');
const COOP_ID = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';
const CLAVE = 'clave-de-prueba-ficticia';
const HASH = 'scrypt$hash-almacenado-ficticio';

const coopEjemplo: CooperativaAdmin = {
  id: COOP_ID,
  nombre: 'Cooperativa Norte',
  activa: true,
  creadaEn: AHORA,
};

const usuarioEjemplo: UsuarioCooperativaAdmin = {
  id: '70000000-0000-4000-8000-000000000001',
  correo: 'norte@example.test',
  rol: 'cooperativa',
  cooperativaId: COOP_ID,
  nombre: null,
  apellido: null,
  telefono: null,
  activo: true,
  creadoEn: AHORA,
};

describe('admin.schemas', () => {
  test('validarCrearCooperativa y validarEditarCooperativa validan campos y exigen al menos un cambio', () => {
    assert.deepEqual(validarCrearCooperativa({ nombre: ' Norte ' }), { nombre: 'Norte', activa: true });
    assert.deepEqual(validarEditarCooperativa({ activa: false }), { activa: false });

    assert.throws(
      () => validarEditarCooperativa({}),
      (e: unknown) => e instanceof AppError && e.code === 'VALIDATION_ERROR'
        && e.details?.[0]?.message === 'Debe incluir al menos un campo para modificar.',
    );
  });

  test('validarCrearUsuarioCooperativa exige UUID, correo y clave, y rechaza rol', () => {
    const dto = validarCrearUsuarioCooperativa({
      cooperativaId: COOP_ID.toUpperCase(),
      correo: 'Norte@Example.test',
      clave: CLAVE,
    });
    assert.equal(dto.cooperativaId, COOP_ID);
    assert.equal(dto.correo, 'norte@example.test');

    assert.throws(
      () => validarCrearUsuarioCooperativa({ cooperativaId: COOP_ID, correo: 'a@b.cd', clave: CLAVE, rol: 'admin' }),
      (e: unknown) => e instanceof AppError && e.code === 'VALIDATION_ERROR' && e.details?.[0]?.field === 'rol',
    );
  });
});

describe('AdminService', () => {
  function crearEscenario(overrides: Partial<AdminRepository> = {}) {
    let seq = 0;
    const repo: AdminRepository = {
      listarCooperativas: mock.fn(async () => [coopEjemplo]),
      obtenerDashboard: mock.fn(async () => ({ cooperativas: [coopEjemplo], productos: [], pedidos: [] })),
      crearCooperativa: mock.fn(async () => ({ tipo: 'creada' as const, cooperativa: coopEjemplo })),
      editarCooperativa: mock.fn(async () => ({ tipo: 'actualizada' as const, cooperativa: coopEjemplo })),
      crearUsuarioCooperativa: mock.fn(async () => ({ tipo: 'creado' as const, usuario: usuarioEjemplo })),
      crearRestablecimiento: mock.fn<AdminRepository['crearRestablecimiento']>(async () => 'creado'),
      ...overrides,
    };
    const claves: ServicioClaves = {
      hashear: mock.fn(async () => HASH),
      verificar: mock.fn(async () => 'valida' as const),
      verificarSinUsuario: mock.fn(async () => 'invalida' as const),
    };
    const service = createAdminService({
      adminRepository: repo,
      servicioClaves: claves,
      now: () => AHORA,
      generateId: () => `70000000-0000-4000-8000-00000000000${++seq}`,
    });
    return { service, repo, claves };
  }

  test('traduce conflictos y faltantes a AppError esperados', async () => {
    const dupCoop = crearEscenario({ crearCooperativa: async () => ({ tipo: 'nombre_duplicado' }) });
    await assert.rejects(
      dupCoop.service.crearCooperativa({ nombre: 'X', activa: true }),
      (e: unknown) => e instanceof AppError && e.code === 'COOPERATIVE_NAME_CONFLICT',
    );

    const noCoop = crearEscenario({ editarCooperativa: async () => ({ tipo: 'no_encontrada' }) });
    await assert.rejects(
      noCoop.service.editarCooperativa(COOP_ID, { activa: false }),
      (e: unknown) => e instanceof AppError && e.code === 'COOPERATIVE_NOT_FOUND',
    );

    const dupUser = crearEscenario({ crearUsuarioCooperativa: async () => ({ tipo: 'correo_duplicado' }) });
    await assert.rejects(
      dupUser.service.crearUsuarioCooperativa({ cooperativaId: COOP_ID, correo: 'a@b.cd', clave: CLAVE }),
      (e: unknown) => e instanceof AppError && e.code === 'EMAIL_ALREADY_EXISTS',
    );

    const coopInex = crearEscenario({ crearUsuarioCooperativa: async () => ({ tipo: 'cooperativa_inexistente' }) });
    await assert.rejects(
      coopInex.service.crearUsuarioCooperativa({ cooperativaId: COOP_ID, correo: 'a@b.cd', clave: CLAVE }),
      (e: unknown) => e instanceof AppError && e.code === 'COOPERATIVE_NOT_FOUND',
    );
  });
  test('generarRestablecimiento devuelve el token una vez, guarda su SHA-256 y vence a los 30 minutos', async () => {
    const { service, repo } = crearEscenario();
    const ADMIN_ID = '80000000-0000-4000-8000-000000000001';

    const { token, expiraEn } = await service.generarRestablecimiento('norte@example.test', ADMIN_ID);

    const crear = repo.crearRestablecimiento as ReturnType<typeof mock.fn<AdminRepository['crearRestablecimiento']>>;
    const [datos] = crear.mock.calls[0].arguments;
    assert.deepEqual(datos.tokenHash, hashTokenSesion(token));
    assert.equal(datos.correo, 'norte@example.test');
    assert.equal(datos.creadoPor, ADMIN_ID);
    assert.equal(expiraEn.getTime() - AHORA.getTime(), 30 * 60 * 1000);
    assert.deepEqual(datos.expiraEn, expiraEn);

    const inexistente = crearEscenario({ crearRestablecimiento: async () => 'usuario_inexistente' });
    await assert.rejects(
      inexistente.service.generarRestablecimiento('nadie@example.test', ADMIN_ID),
      (e: unknown) => e instanceof AppError && e.code === 'USER_NOT_FOUND',
    );
  });

  test('validarRestablecimiento normaliza el correo y rechaza campos extra', () => {
    assert.equal(validarRestablecimiento({ correo: 'Norte@Example.Test' }), 'norte@example.test');
    assert.throws(
      () => validarRestablecimiento({ correo: 'norte@example.test', clave: CLAVE }),
      (e: unknown) => e instanceof AppError && e.code === 'VALIDATION_ERROR',
    );
  });
});
