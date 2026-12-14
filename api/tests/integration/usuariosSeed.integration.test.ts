import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { insertarUsuariosSeed, prepararUsuariosSeed, USUARIOS_SEED } from '../../src/infrastructure/seeds/usuarios.seed.js';
import { crearServicioClaves, type ServicioClaves } from '../../src/shared/security/claves.js';
import { cambiarNodeEnv } from '../support/nodeEnv.js';
import { BaseDePruebas } from '../support/testDatabase.js';

/*
 * Usuarios del seed de desarrollo sobre feria_andina_test (nunca sobre la base de desarrollo):
 * creación, repetición sin duplicados y sin cambiar contraseñas existentes. scrypt usa aquí los
 * parámetros reducidos; el seed real usa los de producción (`dev.seed.ts`).
 */

const CLAVE = 'clave-de-seed-ficticia';
const OTRA_CLAVE = 'otra-clave-de-seed-ficticia';
const AHORA = new Date('2026-12-14T12:00:00.000Z');

let base: BaseDePruebas;
let claves: ServicioClaves;
let restaurarNodeEnv: () => void;

before(async () => {
  restaurarNodeEnv = cambiarNodeEnv('test');
  base = await BaseDePruebas.abrir();
  claves = crearServicioClaves({ parametros: 'pruebas' });
});

after(async () => {
  await base?.cerrar();
  restaurarNodeEnv?.();
});

beforeEach(async () => {
  await base.limpiar();
  await base.crearCooperativa({ id: '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23', nombre: 'Cooperativa Altiplano' });
  await base.crearCooperativa({ id: '7a2d3c9f-5b4e-4f8a-8d2b-3e6f9a1b2c34', nombre: 'Cooperativa Valle Verde' });
});

async function sembrar(clave: string): Promise<number> {
  const usuarios = await prepararUsuariosSeed(clave, claves);
  const cliente = await base.pool.connect();

  try {
    return await insertarUsuariosSeed(cliente, usuarios, AHORA);
  } finally {
    cliente.release();
  }
}

async function usuarios(): Promise<{ correo: string; cooperativa_id: string; clave_hash: string; activo: boolean }[]> {
  const { rows } = await base.pool.query<{ correo: string; cooperativa_id: string; clave_hash: string; activo: boolean }>(
    'SELECT correo, cooperativa_id, clave_hash, activo FROM usuarios ORDER BY correo',
  );
  return rows;
}

test('crea un usuario activo por cooperativa, con un hash propio que verifica la contraseña', async () => {
  assert.equal(await sembrar(CLAVE), 2);

  const filas = await usuarios();
  assert.deepEqual(filas.map((fila) => [fila.correo, fila.cooperativa_id, fila.activo]), USUARIOS_SEED.map((usuario) => [usuario.correo, usuario.cooperativaId, true]));
  assert.notEqual(filas[0]?.clave_hash, filas[1]?.clave_hash, 'cada hash tiene su propia sal');

  for (const fila of filas) {
    assert.ok(!fila.clave_hash.includes(CLAVE));
    assert.equal(await claves.verificar(CLAVE, fila.clave_hash), 'valida');
  }
});

test('repetir el seed no duplica usuarios ni cambia la contraseña existente, aunque la variable cambie', async () => {
  await sembrar(CLAVE);
  const antes = await usuarios();

  assert.equal(await sembrar(CLAVE), 0);
  assert.equal(await sembrar(OTRA_CLAVE), 0);

  assert.deepEqual(await usuarios(), antes);
  assert.equal(await claves.verificar(OTRA_CLAVE, antes[0]?.clave_hash ?? ''), 'invalida');
});

test('completa solo los usuarios que faltan', async () => {
  await sembrar(CLAVE);
  await base.pool.query('DELETE FROM usuarios WHERE correo = $1', ['valleverde@example.test']);
  const altiplano = (await usuarios())[0];

  assert.equal(await sembrar(OTRA_CLAVE), 1);

  const filas = await usuarios();
  assert.deepEqual(filas[0], altiplano);
  assert.equal(await claves.verificar(OTRA_CLAVE, filas[1]?.clave_hash ?? ''), 'valida');
});
