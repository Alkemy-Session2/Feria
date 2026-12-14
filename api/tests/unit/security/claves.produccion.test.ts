import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { describe, test } from 'node:test';
import { crearServicioClaves, MAXMEM_SCRYPT, PARAMETROS_SCRYPT } from '../../../src/shared/security/claves.js';
import { cambiarNodeEnv } from '../../support/nodeEnv.js';

/*
 * Verificación de D-09 con los parámetros reales de producción (N = 2^17, r = 8, p = 1 y maxmem de
 * 129 MiB). Se ejecuta en `npm test` y, por lo tanto, en el job Verificar del CI. Informa las
 * duraciones como diagnóstico, sin exigir un tiempo máximo que dependa del equipo.
 */

const CLAVE = 'clave-ficticia-de-produccion';

describe('scrypt con los parámetros de producción', () => {
  test('genera y verifica un hash, y rechaza una contraseña incorrecta', async (t) => {
    assert.deepEqual(PARAMETROS_SCRYPT, { N: 131072, r: 8, p: 1 });
    assert.equal(MAXMEM_SCRYPT, 135_266_304);
    assert.ok(MAXMEM_SCRYPT >= 128 * PARAMETROS_SCRYPT.r * (PARAMETROS_SCRYPT.N + 2) + 128 * PARAMETROS_SCRYPT.r * PARAMETROS_SCRYPT.p);

    const claves = crearServicioClaves();
    const inicio = performance.now();
    const hash = await claves.hashear(CLAVE);
    const hashMs = performance.now() - inicio;

    assert.match(hash, /^scrypt\$131072\$8\$1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{86}$/);

    const inicioVerificacion = performance.now();
    assert.equal(await claves.verificar(CLAVE, hash), 'valida');
    const verificacionMs = performance.now() - inicioVerificacion;

    assert.equal(await claves.verificar('otra-clave-ficticia', hash), 'invalida');

    t.diagnostic(`scrypt N=2^17: hash ${hashMs.toFixed(0)} ms, verificación ${verificacionMs.toFixed(0)} ms`);
  });

  test('no acepta hashes generados con los parámetros reducidos de pruebas', async () => {
    const restaurar = cambiarNodeEnv('test');
    let hashDePruebas: string;

    try {
      hashDePruebas = await crearServicioClaves({ parametros: 'pruebas' }).hashear(CLAVE);
    } finally {
      restaurar();
    }

    assert.equal(await crearServicioClaves().verificar(CLAVE, hashDePruebas), 'hash_almacenado_invalido');
  });
});
