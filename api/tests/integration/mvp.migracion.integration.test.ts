import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { BaseDePruebas } from '../support/testDatabase.js';

test('migraciones 0004 y 0005: índice, versión inicial de productos existentes y reversibilidad', async (context) => {
  const base = await BaseDePruebas.abrir();
  const esquema = `mvp_${randomUUID().replaceAll('-', '')}`;
  context.after(async () => {
    try {
      await base.ejecutarEnBaseDePruebas(`DROP SCHEMA IF EXISTS "${esquema}" CASCADE`);
    } finally {
      await base.cerrar();
    }
  });

  const indice = async () => (await base.pool.query(
    'SELECT 1 FROM pg_indexes WHERE schemaname = $1 AND indexname = $2', [esquema, 'pedidos_listado_idx'],
  )).rowCount;
  await base.migrarEnEsquema(esquema, 'up', 4);
  const cooperativaId = randomUUID();
  await base.pool.query(`INSERT INTO "${esquema}".cooperativas (id, nombre) VALUES ($1, $2)`, [cooperativaId, 'Prueba']);
  await base.pool.query(
    `INSERT INTO "${esquema}".productos (id, cooperativa_id, nombre, precio_centavos) VALUES ($1, $2, $3, $4)`,
    [randomUUID(), cooperativaId, 'Arroz', 100],
  );
  await base.migrarEnEsquema(esquema, 'up', 2);
  assert.equal(await indice(), 1);
  assert.deepEqual((await base.pool.query(`SELECT version FROM "${esquema}".productos`)).rows, [{ version: 1 }]);
  await assert.rejects(base.pool.query(`UPDATE "${esquema}".productos SET version = 0`), { code: '23514' });
  await base.migrarEnEsquema(esquema, 'down', 2);
  assert.equal(await indice(), 0);
  const { rows } = await base.pool.query(`SELECT * FROM "${esquema}".productos`);
  assert.equal(rows[0].nombre, 'Arroz');
  assert.ok(!('version' in rows[0]));
});
