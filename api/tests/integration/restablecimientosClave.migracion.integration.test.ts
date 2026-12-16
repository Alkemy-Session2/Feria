import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { BaseDePruebas } from '../support/testDatabase.js';

const MIGRACION = '1796860800009_restablecimientos_clave';

let base: BaseDePruebas;

before(async () => {
  base = await BaseDePruebas.abrir();
});

after(async () => {
  await base?.cerrar();
});

function codigo(esperado: string, constraint?: string) {
  return (error: unknown): boolean => {
    const datos = error as { code?: string; constraint?: string };
    return datos.code === esperado && (constraint === undefined || datos.constraint === constraint);
  };
}

describe('migración 1796860800009_restablecimientos_clave', () => {
  test('crea la tabla con sus restricciones, borra en cascada con el usuario y revierte limpiamente', async () => {
    const esquema = `prueba_restablecimientos_${randomBytes(6).toString('hex')}`;
    const usuarioId = randomUUID();
    const adminId = randomUUID();
    const tabla = `"${esquema}".restablecimientos_clave`;
    const insertar = (hash: Buffer, expira = 'now() + interval \'30 minutes\'', creadoPor: string | null = adminId) => base.pool.query(
      `INSERT INTO ${tabla} (id, usuario_id, creado_por, token_hash, creado_en, expira_en) VALUES ($1, $2, $3, $4, now(), ${expira})`,
      [randomUUID(), usuarioId, creadoPor, hash],
    );

    try {
      await base.migrarEnEsquema(esquema, 'up', 10);
      for (const [id, rol] of [[usuarioId, 'comprador'], [adminId, 'admin']]) {
        await base.pool.query(
          `INSERT INTO "${esquema}".usuarios (id, rol, correo, nombre, apellido, clave_hash, creado_en, actualizado_en)
           VALUES ($1, $2, $3, 'Ana', 'Prueba', 'sin acceso', now(), now())`,
          [id, rol, `${id}@example.test`],
        );
      }

      const hash = randomBytes(32);
      await insertar(hash);
      await assert.rejects(insertar(hash), codigo('23505', 'restablecimientos_clave_token_hash_unico'));
      await assert.rejects(insertar(randomBytes(31)), codigo('23514', 'restablecimientos_clave_token_hash_longitud'));
      await assert.rejects(insertar(randomBytes(32), 'now()'), codigo('23514', 'restablecimientos_clave_expiracion'));

      // Borrar al admin conserva el enlace sin autor; borrar al usuario borra sus enlaces.
      await base.pool.query(`DELETE FROM "${esquema}".usuarios WHERE id = $1`, [adminId]);
      const conservado = await base.pool.query(`SELECT creado_por FROM ${tabla}`);
      assert.deepEqual(conservado.rows, [{ creado_por: null }]);
      await base.pool.query(`DELETE FROM "${esquema}".usuarios WHERE id = $1`, [usuarioId]);
      const restantes = await base.pool.query(`SELECT count(*)::int AS total FROM ${tabla}`);
      assert.equal(restantes.rows[0].total, 0);

      await base.migrarEnEsquema(esquema, 'down', 1);
      const { rows: tablas } = await base.pool.query(
        `SELECT 1 FROM information_schema.tables WHERE table_schema = $1 AND table_name = 'restablecimientos_clave'`,
        [esquema],
      );
      assert.equal(tablas.length, 0);

      await base.migrarEnEsquema(esquema, 'up', 1);
      const { rows: registro } = await base.pool.query<{ total: string }>(
        `SELECT count(*) AS total FROM "${esquema}".pgmigrations WHERE name = $1`,
        [MIGRACION],
      );
      assert.equal(Number(registro[0]?.total), 1);
    } finally {
      await base.ejecutarEnBaseDePruebas(`DROP SCHEMA IF EXISTS "${esquema}" CASCADE`);
    }
  });
});
