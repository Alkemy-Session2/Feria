import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { BaseDePruebas } from '../support/testDatabase.js';

const MIGRACION = '1796860800007_productos_y_cooperativas_detalle';

let base: BaseDePruebas;

before(async () => {
  base = await BaseDePruebas.abrir();
});

after(async () => {
  await base?.cerrar();
});

async function rechazaConstraint(operacion: Promise<unknown>, constraintEsperado: string): Promise<void> {
  await assert.rejects(operacion, (error: unknown) => {
    assert.ok(error !== null && typeof error === 'object');
    const { code, constraint } = error as Record<string, unknown>;
    assert.equal(code, '23514');
    assert.equal(constraint, constraintEsperado);
    return true;
  });
}

describe('migración 1796860800007_productos_y_cooperativas_detalle', () => {
  test('agrega logo_url y atributos de productos, valida restricciones y revierte limpiamente', async () => {
    const esquema = `prueba_detalle_${randomBytes(6).toString('hex')}`;
    const coopId = randomUUID();
    const prodPrevioId = randomUUID();

    try {
      await base.migrarEnEsquema(esquema, 'up', 7);
      await base.pool.query(
        `INSERT INTO "${esquema}".cooperativas (id, nombre) VALUES ($1, 'Altiplano')`,
        [coopId],
      );
      await base.pool.query(
        `INSERT INTO "${esquema}".productos (id, cooperativa_id, nombre, precio_centavos, stock)
         VALUES ($1, $2, 'Miel', 500, 10)`,
        [prodPrevioId, coopId],
      );

      await base.migrarEnEsquema(esquema, 'up', 1);

      const previo = await base.pool.query<{
        rubro: string;
        unidad: string;
        descripcion: string | null;
        imagen_url: string | null;
      }>(
        `SELECT rubro, unidad, descripcion, imagen_url FROM "${esquema}".productos WHERE id = $1`,
        [prodPrevioId],
      );
      assert.deepEqual(previo.rows, [{
        rubro: 'otros',
        unidad: 'unidad',
        descripcion: null,
        imagen_url: null,
      }]);

      await rechazaConstraint(
        base.pool.query(
          `UPDATE "${esquema}".cooperativas SET logo_url = 'https://externo.test/logo.png' WHERE id = $1`,
          [coopId],
        ),
        'cooperativas_logo_url_cloudinary',
      );
      await rechazaConstraint(
        base.pool.query(
          `UPDATE "${esquema}".productos SET rubro = 'invalido' WHERE id = $1`,
          [prodPrevioId],
        ),
        'productos_rubro_valido',
      );
      await rechazaConstraint(
        base.pool.query(
          `UPDATE "${esquema}".productos SET unidad = '' WHERE id = $1`,
          [prodPrevioId],
        ),
        'productos_unidad_longitud',
      );
      await rechazaConstraint(
        base.pool.query(
          `UPDATE "${esquema}".productos SET imagen_url = 'http://res.cloudinary.com/demo/foto.webp' WHERE id = $1`,
          [prodPrevioId],
        ),
        'productos_imagen_url_cloudinary',
      );

      await base.migrarEnEsquema(esquema, 'down', 1);
      const { rows: cols } = await base.pool.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = $1 AND table_name = 'productos'`,
        [esquema],
      );
      const nombres = cols.map((c) => c.column_name);
      assert.ok(!nombres.includes('rubro'));
      assert.ok(!nombres.includes('unidad'));
      assert.ok(!nombres.includes('descripcion'));
      assert.ok(!nombres.includes('imagen_url'));

      await base.migrarEnEsquema(esquema, 'up', 1);
      const { rows: reg } = await base.pool.query<{ total: string }>(
        `SELECT count(*) AS total FROM "${esquema}".pgmigrations WHERE name = $1`,
        [MIGRACION],
      );
      assert.equal(Number(reg[0]?.total), 1);
    } finally {
      await base.ejecutarEnBaseDePruebas(`DROP SCHEMA IF EXISTS "${esquema}" CASCADE`);
    }
  });
});
