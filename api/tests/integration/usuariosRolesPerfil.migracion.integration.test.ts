import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { BaseDePruebas } from '../support/testDatabase.js';

/*
 * Integración de la migración 1796860800006 (roles y perfil en usuarios): verifica sobre un
 * esquema aislado que las filas previas toman rol 'cooperativa', el rol por defecto es 'comprador',
 * las restricciones de consistencia entre rol, cooperativa_id y perfil se cumplen y la migración
 * es reversible.
 */

const MIGRACION = '1796860800006_usuarios_roles_y_perfil';

let base: BaseDePruebas;

before(async () => {
  base = await BaseDePruebas.abrir();
});

after(async () => {
  await base?.cerrar();
});

async function rechazaConstraint(operacion: Promise<unknown>, constraintsEsperados: string | readonly string[]): Promise<void> {
  const permitidos = Array.isArray(constraintsEsperados) ? constraintsEsperados : [constraintsEsperados];
  await assert.rejects(operacion, (error: unknown) => {
    assert.ok(error !== null && typeof error === 'object');
    const { code, constraint } = error as Record<string, unknown>;
    assert.equal(code, '23514');
    assert.ok(typeof constraint === 'string' && permitidos.includes(constraint));
    return true;
  });
}

describe('migración 1796860800006_usuarios_roles_y_perfil', () => {
  test('migra usuarios previos a cooperativa, impone restricciones por rol y revierte limpiamente', async () => {
    const esquema = `prueba_roles_${randomBytes(6).toString('hex')}`;
    const coopId = randomUUID();
    const userPrevioId = randomUUID();

    try {
      // Las 6 migraciones anteriores (0000 a 0005).
      await base.migrarEnEsquema(esquema, 'up', 6);
      await base.pool.query(
        `INSERT INTO "${esquema}".cooperativas (id, nombre) VALUES ($1, 'Altiplano')`,
        [coopId],
      );
      await base.pool.query(
        `INSERT INTO "${esquema}".usuarios (id, cooperativa_id, correo, clave_hash, creado_en, actualizado_en)
         VALUES ($1, $2, 'previo@example.test', 'hash', now(), now())`,
        [userPrevioId, coopId],
      );

      // Aplicar 0006.
      await base.migrarEnEsquema(esquema, 'up', 1);

      const prev = await base.pool.query<{ rol: string; cooperativa_id: string | null }>(
        `SELECT rol, cooperativa_id FROM "${esquema}".usuarios WHERE id = $1`,
        [userPrevioId],
      );
      assert.deepEqual(prev.rows, [{ rol: 'cooperativa', cooperativa_id: coopId }]);

      // El rol por defecto al insertar sin `rol` es 'comprador' y exige nombre y apellido sin cooperativa.
      const compradorId = randomUUID();
      await base.pool.query(
        `INSERT INTO "${esquema}".usuarios (id, correo, clave_hash, nombre, apellido, telefono, creado_en, actualizado_en)
         VALUES ($1, 'comprador@example.test', 'hash', 'Ana', 'Pérez', NULL, now(), now())`,
        [compradorId],
      );
      const comp = await base.pool.query<{ rol: string; cooperativa_id: string | null; telefono: string | null }>(
        `SELECT rol, cooperativa_id, telefono FROM "${esquema}".usuarios WHERE id = $1`,
        [compradorId],
      );
      assert.deepEqual(comp.rows, [{ rol: 'comprador', cooperativa_id: null, telefono: null }]);

      // Admin válido sin cooperativa ni nombre/apellido obligatorio.
      await base.pool.query(
        `INSERT INTO "${esquema}".usuarios (id, rol, cooperativa_id, correo, clave_hash, creado_en, actualizado_en)
         VALUES ($1, 'admin', NULL, 'admin@example.test', 'hash', now(), now())`,
        [randomUUID()],
      );

      // Restricciones de consistencia.
      await rechazaConstraint(
        base.pool.query(
          `INSERT INTO "${esquema}".usuarios (id, rol, cooperativa_id, correo, clave_hash, nombre, apellido, creado_en, actualizado_en)
           VALUES ($1, 'otro', NULL, 'x@example.test', 'hash', 'A', 'B', now(), now())`,
          [randomUUID()],
        ),
        ['usuarios_rol_valido', 'usuarios_rol_cooperativa_consistente'],
      );
      await rechazaConstraint(
        base.pool.query(
          `INSERT INTO "${esquema}".usuarios (id, rol, cooperativa_id, correo, clave_hash, nombre, apellido, creado_en, actualizado_en)
           VALUES ($1, 'comprador', $2, 'c1@example.test', 'hash', 'A', 'B', now(), now())`,
          [randomUUID(), coopId],
        ),
        'usuarios_rol_cooperativa_consistente',
      );
      await rechazaConstraint(
        base.pool.query(
          `INSERT INTO "${esquema}".usuarios (id, rol, cooperativa_id, correo, clave_hash, creado_en, actualizado_en)
           VALUES ($1, 'cooperativa', NULL, 'c2@example.test', 'hash', now(), now())`,
          [randomUUID()],
        ),
        'usuarios_rol_cooperativa_consistente',
      );
      await rechazaConstraint(
        base.pool.query(
          `INSERT INTO "${esquema}".usuarios (id, rol, cooperativa_id, correo, clave_hash, creado_en, actualizado_en)
           VALUES ($1, 'admin', $2, 'a2@example.test', 'hash', now(), now())`,
          [randomUUID(), coopId],
        ),
        'usuarios_rol_cooperativa_consistente',
      );
      await rechazaConstraint(
        base.pool.query(
          `INSERT INTO "${esquema}".usuarios (id, rol, cooperativa_id, correo, clave_hash, creado_en, actualizado_en)
           VALUES ($1, 'comprador', NULL, 'c3@example.test', 'hash', now(), now())`,
          [randomUUID()],
        ),
        'usuarios_comprador_nombre_obligatorio',
      );
      await rechazaConstraint(
        base.pool.query(
          `INSERT INTO "${esquema}".usuarios (id, rol, cooperativa_id, correo, clave_hash, nombre, apellido, telefono, creado_en, actualizado_en)
           VALUES ($1, 'comprador', NULL, 'c4@example.test', 'hash', 'A', 'B', $2, now(), now())`,
          [randomUUID(), '1'.repeat(31)],
        ),
        'usuarios_telefono_longitud',
      );

      // Reversión DOWN: elimina compradores/admins y restaura la estructura previa conservando cooperativas.
      await base.migrarEnEsquema(esquema, 'down', 1);
      const { rows: columnas } = await base.pool.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = $1 AND table_name = 'usuarios'`,
        [esquema],
      );
      const nombres = columnas.map((c) => c.column_name);
      assert.ok(!nombres.includes('rol'));
      assert.ok(!nombres.includes('nombre'));
      assert.ok(!nombres.includes('apellido'));
      assert.ok(!nombres.includes('telefono'));

      const { rows: restantes } = await base.pool.query<{ id: string }>(
        `SELECT id FROM "${esquema}".usuarios`,
      );
      assert.deepEqual(restantes, [{ id: userPrevioId }]);

      const { rows: regDown } = await base.pool.query<{ total: string }>(
        `SELECT count(*) AS total FROM "${esquema}".pgmigrations WHERE name = $1`,
        [MIGRACION],
      );
      assert.equal(Number(regDown[0]?.total), 0);

      // Reaplicar UP sin errores.
      await base.migrarEnEsquema(esquema, 'up', 1);
      const { rows: regUp } = await base.pool.query<{ total: string }>(
        `SELECT count(*) AS total FROM "${esquema}".pgmigrations WHERE name = $1`,
        [MIGRACION],
      );
      assert.equal(Number(regUp[0]?.total), 1);
    } finally {
      await base.ejecutarEnBaseDePruebas(`DROP SCHEMA IF EXISTS "${esquema}" CASCADE`);
    }
  });
});
