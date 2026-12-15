import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, beforeEach, describe, test } from 'node:test';
import { BaseDePruebas } from '../support/testDatabase.js';

/*
 * Integración de la migración 1796860800002 (usuarios, sesiones e intentos_login): verifica las
 * restricciones reales de PostgreSQL sobre la base feria_andina_test. Cada prueba parte de una base
 * vacía con datos ficticios; las claves son valores de relleno, no contraseñas ni hashes reales.
 */

const C1 = '30000000-0000-4000-8000-000000000001';
const C2 = '30000000-0000-4000-8000-000000000002';
const C_INEXISTENTE = '30000000-0000-4000-8000-0000000000ff';
const U1 = '40000000-0000-4000-8000-000000000001';
const U2 = '40000000-0000-4000-8000-000000000002';
const S1 = '50000000-0000-4000-8000-000000000001';
const S2 = '50000000-0000-4000-8000-000000000002';
const S3 = '50000000-0000-4000-8000-000000000003';

const CREADO = '2026-12-14T12:00:00.000Z';
const EXPIRA = '2026-12-14T20:00:00.000Z';
const CLAVE_HASH_FICTICIA = 'scrypt$valor-ficticio-de-prueba';
const MIGRACION = '1796860800002_usuarios_sesiones';
const TABLAS_NUEVAS = ['intentos_login', 'sesiones', 'usuarios'];
const TABLAS_ANTERIORES = ['cooperativas', 'lineas_pedido', 'pedidos', 'productos'];

let base: BaseDePruebas;

interface ErrorEsperado {
  readonly code: string;
  readonly constraint?: string;
  readonly column?: string;
}

/** Comprueba que PostgreSQL rechaza la operación con ese código SQLSTATE y esa restricción. */
async function rechaza(operacion: Promise<unknown>, esperado: ErrorEsperado): Promise<void> {
  await assert.rejects(operacion, (error: unknown) => {
    assert.ok(error !== null && typeof error === 'object');
    const { code, constraint, column } = error as Record<string, unknown>;
    assert.equal(code, esperado.code);

    if (esperado.constraint !== undefined) {
      assert.equal(constraint, esperado.constraint);
    }

    if (esperado.column !== undefined) {
      assert.equal(column, esperado.column);
    }

    return true;
  });
}

function crearUsuario(id: string, cooperativaId: string | null, correo: string) {
  return base.pool.query(
    `INSERT INTO usuarios (id, cooperativa_id, correo, clave_hash, creado_en, actualizado_en)
     VALUES ($1, $2, $3, $4, $5, $5)`,
    [id, cooperativaId, correo, CLAVE_HASH_FICTICIA, CREADO],
  );
}

function crearSesion(id: string, usuarioId: string, tokenHash: Buffer, creadaEn = CREADO, expiraEn = EXPIRA) {
  return base.pool.query(
    'INSERT INTO sesiones (id, usuario_id, token_hash, creada_en, expira_en) VALUES ($1, $2, $3, $4, $5)',
    [id, usuarioId, tokenHash, creadaEn, expiraEn],
  );
}

/** `ciclo` (NOT NULL) lo agrega la migración 1796860800003; aquí solo hace falta un valor válido. */
function registrarIntentos(correo: string, fallidos?: number) {
  return fallidos === undefined
    ? base.pool.query(
      'INSERT INTO intentos_login (correo, ciclo, actualizado_en) VALUES ($1, gen_random_uuid(), $2)',
      [correo, CREADO],
    )
    : base.pool.query(
      'INSERT INTO intentos_login (correo, fallidos, ciclo, actualizado_en) VALUES ($1, $2, gen_random_uuid(), $3)',
      [correo, fallidos, CREADO],
    );
}

async function contar(sql: string, parametros: readonly unknown[] = []): Promise<number> {
  const { rows } = await base.pool.query<{ total: string }>(sql, [...parametros]);
  return Number(rows[0]?.total);
}

function hashDe(bytes: number, relleno = 1): Buffer {
  return Buffer.alloc(bytes, relleno);
}

before(async () => {
  base = await BaseDePruebas.abrir();
});

after(async () => {
  await base.cerrar();
});

beforeEach(async () => {
  await base.limpiar();
  await base.crearCooperativa({ id: C1, nombre: 'cooperativa uno' });
  await base.crearCooperativa({ id: C2, nombre: 'cooperativa dos' });
});

describe('usuarios', () => {
  test('el correo es único, aunque los usuarios sean de cooperativas distintas', async () => {
    await crearUsuario(U1, C1, 'ana@example.test');

    await rechaza(crearUsuario(U2, C2, 'ana@example.test'), { code: '23505', constraint: 'usuarios_correo_unico' });
    assert.equal(await contar('SELECT count(*) AS total FROM usuarios'), 1);
  });

  test('el correo debe guardarse en minúsculas', async () => {
    await rechaza(crearUsuario(U1, C1, 'Ana@example.test'), { code: '23514', constraint: 'usuarios_correo_minusculas' });
    await rechaza(crearUsuario(U1, C1, 'ANA@EXAMPLE.TEST'), { code: '23514', constraint: 'usuarios_correo_minusculas' });

    await crearUsuario(U1, C1, 'ana@example.test');
    assert.equal(await contar('SELECT count(*) AS total FROM usuarios'), 1);
  });

  test('el correo tiene entre 3 y 254 caracteres', async () => {
    const dominio = '@example.test';
    const correo254 = `${'a'.repeat(254 - dominio.length)}${dominio}`;
    const correo255 = `${'a'.repeat(255 - dominio.length)}${dominio}`;
    assert.equal(correo254.length, 254);
    assert.equal(correo255.length, 255);

    await rechaza(crearUsuario(U1, C1, ''), { code: '23514', constraint: 'usuarios_correo_longitud' });
    await rechaza(crearUsuario(U1, C1, 'a@'), { code: '23514', constraint: 'usuarios_correo_longitud' });
    await rechaza(crearUsuario(U1, C1, correo255), { code: '23514', constraint: 'usuarios_correo_longitud' });

    await crearUsuario(U1, C1, 'a@b');
    await crearUsuario(U2, C1, correo254);
    assert.equal(await contar('SELECT count(*) AS total FROM usuarios'), 2);
  });

  test('todo usuario pertenece a una cooperativa', async () => {
    await rechaza(crearUsuario(U1, null, 'ana@example.test'), { code: '23502', column: 'cooperativa_id' });
  });

  test('rechaza una cooperativa inexistente', async () => {
    await rechaza(crearUsuario(U1, C_INEXISTENTE, 'ana@example.test'), {
      code: '23503',
      constraint: 'usuarios_cooperativa_id_fkey',
    });
  });

  test('una cooperativa puede tener varios usuarios', async () => {
    await crearUsuario(U1, C1, 'ana@example.test');
    await crearUsuario(U2, C1, 'beto@example.test');

    assert.equal(await contar('SELECT count(*) AS total FROM usuarios WHERE cooperativa_id = $1', [C1]), 2);
  });

  test('un usuario nuevo queda activo por defecto', async () => {
    await crearUsuario(U1, C1, 'ana@example.test');

    const { rows } = await base.pool.query<{ activo: boolean }>('SELECT activo FROM usuarios WHERE id = $1', [U1]);
    assert.equal(rows[0]?.activo, true);
  });
});

describe('sesiones', () => {
  beforeEach(async () => {
    await crearUsuario(U1, C1, 'ana@example.test');
  });

  test('el hash del token es único', async () => {
    await crearSesion(S1, U1, hashDe(32, 7));

    await rechaza(crearSesion(S2, U1, hashDe(32, 7)), { code: '23505', constraint: 'sesiones_token_hash_unico' });
    assert.equal(await contar('SELECT count(*) AS total FROM sesiones'), 1);
  });

  test('el hash del token tiene exactamente 32 bytes', async () => {
    await rechaza(crearSesion(S1, U1, hashDe(0)), { code: '23514', constraint: 'sesiones_token_hash_longitud' });
    await rechaza(crearSesion(S1, U1, hashDe(31)), { code: '23514', constraint: 'sesiones_token_hash_longitud' });
    await rechaza(crearSesion(S1, U1, hashDe(33)), { code: '23514', constraint: 'sesiones_token_hash_longitud' });

    await crearSesion(S1, U1, hashDe(32));
    assert.equal(await contar('SELECT count(*) AS total FROM sesiones'), 1);
  });

  test('la expiración es posterior a la creación', async () => {
    await rechaza(crearSesion(S1, U1, hashDe(32, 1), CREADO, CREADO), {
      code: '23514',
      constraint: 'sesiones_expiracion_posterior',
    });
    await rechaza(crearSesion(S1, U1, hashDe(32, 1), CREADO, '2026-12-14T11:59:59.999Z'), {
      code: '23514',
      constraint: 'sesiones_expiracion_posterior',
    });

    await crearSesion(S1, U1, hashDe(32, 1), CREADO, '2026-12-14T12:00:00.001Z');
    assert.equal(await contar('SELECT count(*) AS total FROM sesiones'), 1);
  });

  test('rechaza un usuario inexistente', async () => {
    await rechaza(crearSesion(S1, U2, hashDe(32)), { code: '23503', constraint: 'sesiones_usuario_id_fkey' });
  });
});

describe('intentos_login', () => {
  test('la cantidad de intentos fallidos no es negativa', async () => {
    await rechaza(registrarIntentos('ana@example.test', -1), {
      code: '23514',
      constraint: 'intentos_login_fallidos_no_negativos',
    });

    await registrarIntentos('ana@example.test');
    await registrarIntentos('beto@example.test', 5);
    const { rows } = await base.pool.query<{ correo: string; fallidos: number; bloqueado_hasta: Date | null }>(
      'SELECT correo, fallidos, bloqueado_hasta FROM intentos_login ORDER BY correo',
    );
    assert.deepEqual(rows, [
      { correo: 'ana@example.test', fallidos: 0, bloqueado_hasta: null },
      { correo: 'beto@example.test', fallidos: 5, bloqueado_hasta: null },
    ]);
  });

  test('el correo tiene entre 3 y 254 caracteres', async () => {
    const dominio = '@example.test';
    const correo254 = `${'a'.repeat(254 - dominio.length)}${dominio}`;
    const correo255 = `${'a'.repeat(255 - dominio.length)}${dominio}`;
    assert.equal(correo254.length, 254);
    assert.equal(correo255.length, 255);

    await rechaza(registrarIntentos(''), { code: '23514', constraint: 'intentos_login_correo_longitud' });
    await rechaza(registrarIntentos('a@'), { code: '23514', constraint: 'intentos_login_correo_longitud' });
    await rechaza(registrarIntentos(correo255), { code: '23514', constraint: 'intentos_login_correo_longitud' });

    await registrarIntentos('a@b');
    await registrarIntentos(correo254);
    assert.equal(await contar('SELECT count(*) AS total FROM intentos_login'), 2);
  });

  test('el correo es la clave primaria, en minúsculas, y no requiere un usuario existente', async () => {
    await rechaza(registrarIntentos('Ana@example.test'), {
      code: '23514',
      constraint: 'intentos_login_correo_minusculas',
    });

    await registrarIntentos('nadie@example.test');
    await rechaza(registrarIntentos('nadie@example.test'), { code: '23505', constraint: 'intentos_login_pkey' });
    assert.equal(await contar('SELECT count(*) AS total FROM usuarios'), 0);
  });
});

describe('borrados en cascada y restringidos', () => {
  test('no se puede borrar una cooperativa con usuarios (ON DELETE RESTRICT)', async () => {
    await crearUsuario(U1, C1, 'ana@example.test');

    // Desde PostgreSQL 18, RESTRICT informa restrict_violation en lugar de foreign_key_violation.
    const { rows } = await base.pool.query<{ server_version_num: string }>('SHOW server_version_num');
    await rechaza(base.pool.query('DELETE FROM cooperativas WHERE id = $1', [C1]), {
      code: Number(rows[0].server_version_num) >= 180000 ? '23001' : '23503',
      constraint: 'usuarios_cooperativa_id_fkey',
    });
    assert.equal(await contar('SELECT count(*) AS total FROM cooperativas WHERE id = $1', [C1]), 1);
    assert.equal(await contar('SELECT count(*) AS total FROM usuarios WHERE id = $1', [U1]), 1);

    await base.pool.query('DELETE FROM cooperativas WHERE id = $1', [C2]);
    assert.equal(await contar('SELECT count(*) AS total FROM cooperativas WHERE id = $1', [C2]), 0);
  });

  test('borrar un usuario borra solo sus sesiones (ON DELETE CASCADE)', async () => {
    await crearUsuario(U1, C1, 'ana@example.test');
    await crearUsuario(U2, C1, 'beto@example.test');
    await crearSesion(S1, U1, hashDe(32, 1));
    await crearSesion(S2, U1, hashDe(32, 2));
    await crearSesion(S3, U2, hashDe(32, 3));

    await base.pool.query('DELETE FROM usuarios WHERE id = $1', [U1]);

    assert.equal(await contar('SELECT count(*) AS total FROM sesiones WHERE usuario_id = $1', [U1]), 0);
    assert.equal(await contar('SELECT count(*) AS total FROM sesiones WHERE usuario_id = $1', [U2]), 1);
  });
});

describe('reversibilidad de la migración', () => {
  test('DOWN borra solo las tablas nuevas y UP las vuelve a crear, en un esquema aislado', async () => {
    // Esquema propio y descartable: no toca las tablas de `public` que usan las demás pruebas.
    const esquema = `prueba_migracion_${randomBytes(6).toString('hex')}`;
    const tablasPublicas = await base.tablasDe('public');

    try {
      await base.migrarEnEsquema(esquema, 'up', 4);
      assert.deepEqual(await base.tablasDe(esquema), [...TABLAS_ANTERIORES, ...TABLAS_NUEVAS, 'pgmigrations'].sort());

      // Dos pasos: primero 1796860800003 (columna `ciclo`), después esta migración.
      await base.migrarEnEsquema(esquema, 'down', 2);
      assert.deepEqual(await base.tablasDe(esquema), [...TABLAS_ANTERIORES, 'pgmigrations'].sort());
      assert.equal(
        await contar(`SELECT count(*) AS total FROM "${esquema}".pgmigrations WHERE name = $1`, [MIGRACION]),
        0,
      );

      await base.migrarEnEsquema(esquema, 'up', 2);
      assert.deepEqual(await base.tablasDe(esquema), [...TABLAS_ANTERIORES, ...TABLAS_NUEVAS, 'pgmigrations'].sort());
      assert.equal(
        await contar(`SELECT count(*) AS total FROM "${esquema}".pgmigrations WHERE name = $1`, [MIGRACION]),
        1,
      );
    } finally {
      await base.ejecutarEnBaseDePruebas(`DROP SCHEMA IF EXISTS "${esquema}" CASCADE`);
    }

    assert.deepEqual(await base.tablasDe(esquema), []);
    assert.deepEqual(await base.tablasDe('public'), tablasPublicas);
  });
});
