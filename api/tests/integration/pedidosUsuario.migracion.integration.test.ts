import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { BaseDePruebas } from '../support/testDatabase.js';

const MIGRACION = '1796860800008_pedidos_usuario';

let base: BaseDePruebas;

before(async () => {
  base = await BaseDePruebas.abrir();
});

after(async () => {
  await base?.cerrar();
});

describe('migración 1796860800008_pedidos_usuario', () => {
  test('agrega usuario_id nulo a los pedidos previos, lo anula al borrar el usuario y revierte limpiamente', async () => {
    const esquema = `prueba_pedidos_usuario_${randomBytes(6).toString('hex')}`;
    const cooperativaId = randomUUID();
    const previoId = randomUUID();
    const nuevoId = randomUUID();
    const usuarioId = randomUUID();

    try {
      await base.migrarEnEsquema(esquema, 'up', 8);
      await base.pool.query(`INSERT INTO "${esquema}".cooperativas (id, nombre) VALUES ($1, 'Altiplano')`, [cooperativaId]);
      const insertarPedido = (id: string) => base.pool.query(
        `INSERT INTO "${esquema}".pedidos (id, cooperativa_id, estado, comprador_nombre, comprador_contacto, total_centavos, creado_en, actualizado_en)
         VALUES ($1, $2, 'pendiente', 'Ana', 'ana@example.test', 100, now(), now())`,
        [id, cooperativaId],
      );
      await insertarPedido(previoId);

      await base.migrarEnEsquema(esquema, 'up', 1);

      const previo = await base.pool.query(`SELECT usuario_id FROM "${esquema}".pedidos WHERE id = $1`, [previoId]);
      assert.deepEqual(previo.rows, [{ usuario_id: null }]);

      await base.pool.query(
        `INSERT INTO "${esquema}".usuarios (id, rol, correo, nombre, apellido, clave_hash, creado_en, actualizado_en)
         VALUES ($1, 'comprador', 'ana@example.test', 'Ana', 'Prueba', 'sin acceso', now(), now())`,
        [usuarioId],
      );
      await insertarPedido(nuevoId);
      await base.pool.query(`UPDATE "${esquema}".pedidos SET usuario_id = $1 WHERE id = $2`, [usuarioId, nuevoId]);
      await assert.rejects(
        base.pool.query(`UPDATE "${esquema}".pedidos SET usuario_id = $1 WHERE id = $2`, [randomUUID(), previoId]),
        (error: unknown) => (error as { code?: string }).code === '23503',
      );

      await base.pool.query(`DELETE FROM "${esquema}".usuarios WHERE id = $1`, [usuarioId]);
      const conservado = await base.pool.query(`SELECT usuario_id FROM "${esquema}".pedidos WHERE id = $1`, [nuevoId]);
      assert.deepEqual(conservado.rows, [{ usuario_id: null }]);

      await base.migrarEnEsquema(esquema, 'down', 1);
      const { rows: columnas } = await base.pool.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'pedidos'`,
        [esquema],
      );
      assert.ok(!columnas.some((columna) => columna.column_name === 'usuario_id'));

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
