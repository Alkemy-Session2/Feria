import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { BaseDePruebas } from '../support/testDatabase.js';

/*
 * Migración 1796860800003 (columna `ciclo` de intentos_login), en un esquema propio y descartable
 * para no tocar `public`: UP con filas existentes (les asigna un ciclo distinto y no nulo), DOWN que
 * conserva las filas y UP de nuevo. `gen_random_uuid()` no requiere extensiones desde PostgreSQL 13.
 */

const MIGRACION = '1796860800003_intentos_login_ciclo';

let base: BaseDePruebas;

before(async () => {
  base = await BaseDePruebas.abrir();
});

after(async () => {
  await base?.cerrar();
});

async function columnasDe(esquema: string): Promise<{ column_name: string; is_nullable: string; data_type: string }[]> {
  const { rows } = await base.pool.query<{ column_name: string; is_nullable: string; data_type: string }>(
    `SELECT column_name, is_nullable, data_type FROM information_schema.columns
     WHERE table_schema = $1 AND table_name = 'intentos_login' ORDER BY column_name`,
    [esquema],
  );
  return rows;
}

test('UP asigna un ciclo propio a las filas existentes, DOWN lo quita conservándolas y UP lo repite', async () => {
  const esquema = `prueba_ciclo_${randomBytes(6).toString('hex')}`;

  try {
    // Las tres migraciones anteriores, hasta 1796860800002.
    await base.migrarEnEsquema(esquema, 'up', 3);
    assert.ok(!(await columnasDe(esquema)).some((columna) => columna.column_name === 'ciclo'));
    await base.pool.query(
      `INSERT INTO "${esquema}".intentos_login (correo, fallidos, bloqueado_hasta, actualizado_en) VALUES
       ('ana@example.test', 2, NULL, now()), ('beto@example.test', 5, now() + interval '15 minutes', now())`,
    );

    await base.migrarEnEsquema(esquema, 'up', 1);
    assert.deepEqual(
      (await columnasDe(esquema)).find((columna) => columna.column_name === 'ciclo'),
      { column_name: 'ciclo', is_nullable: 'NO', data_type: 'uuid' },
    );
    const { rows } = await base.pool.query<{ correo: string; fallidos: number; ciclo: string | null }>(
      `SELECT correo, fallidos, ciclo FROM "${esquema}".intentos_login ORDER BY correo`,
    );
    assert.deepEqual(rows.map((fila) => [fila.correo, fila.fallidos]), [['ana@example.test', 2], ['beto@example.test', 5]]);
    assert.ok(rows.every((fila) => typeof fila.ciclo === 'string'));
    assert.notEqual(rows[0]?.ciclo, rows[1]?.ciclo);
    await assert.rejects(
      base.pool.query(`INSERT INTO "${esquema}".intentos_login (correo, actualizado_en) VALUES ('c@example.test', now())`),
      { code: '23502', column: 'ciclo' },
    );

    await base.migrarEnEsquema(esquema, 'down', 1);
    assert.ok(!(await columnasDe(esquema)).some((columna) => columna.column_name === 'ciclo'));
    const { rows: conservadas } = await base.pool.query<{ total: string }>(
      `SELECT count(*) AS total FROM "${esquema}".intentos_login`,
    );
    assert.equal(Number(conservadas[0]?.total), 2);
    const { rows: registro } = await base.pool.query<{ total: string }>(
      `SELECT count(*) AS total FROM "${esquema}".pgmigrations WHERE name = $1`,
      [MIGRACION],
    );
    assert.equal(Number(registro[0]?.total), 0);

    await base.migrarEnEsquema(esquema, 'up', 1);
    assert.ok((await columnasDe(esquema)).some((columna) => columna.column_name === 'ciclo'));
  } finally {
    await base.ejecutarEnBaseDePruebas(`DROP SCHEMA IF EXISTS "${esquema}" CASCADE`);
  }
});
