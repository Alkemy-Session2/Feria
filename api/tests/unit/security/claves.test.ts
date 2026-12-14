import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { AppError } from '../../../src/shared/errors/AppError.js';
import {
  crearServicioClaves,
  esClaveAceptable,
  LIMITES_SCRYPT,
  type ServicioClaves,
} from '../../../src/shared/security/claves.js';
import { crearLimitadorConcurrencia, type LimitadorConcurrencia } from '../../../src/shared/security/limitadorConcurrencia.js';
import { cambiarNodeEnv } from '../../support/nodeEnv.js';

/*
 * Hash de contraseñas con los parámetros reducidos de pruebas (N = 2^10), que exigen NODE_ENV=test:
 * este archivo lo fija en `before` y restaura el valor anterior en `after`. La prueba con los
 * parámetros de producción está en `claves.produccion.test.ts`. Las contraseñas son ficticias.
 */

let restaurarNodeEnv: () => void;

before(() => {
  restaurarNodeEnv = cambiarNodeEnv('test');
});

after(() => {
  restaurarNodeEnv();
});

const CLAVE = 'clave-ficticia-de-prueba';
const FORMATO_PRUEBAS = /^scrypt\$1024\$8\$1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{86}$/;

function servicio(limitador?: LimitadorConcurrencia): ServicioClaves {
  return crearServicioClaves({ parametros: 'pruebas', ...(limitador === undefined ? {} : { limitador }) });
}

/** Limitador que cuenta cuántas operaciones de scrypt pasan por él. */
function limitadorContador() {
  const limitador = crearLimitadorConcurrencia(LIMITES_SCRYPT);
  let operaciones = 0;
  const contador: LimitadorConcurrencia = {
    ejecutar(tarea) {
      operaciones += 1;
      return limitador.ejecutar(tarea);
    },
    get activas() {
      return limitador.activas;
    },
    get enCola() {
      return limitador.enCola;
    },
  };

  return { limitador: contador, operaciones: () => operaciones };
}

function esValidacionSinValor(clave: string) {
  return (error: unknown) => {
    assert.ok(error instanceof AppError);
    assert.equal(error.code, 'VALIDATION_ERROR');
    // Una cadena vacía está incluida en cualquier texto: solo se comprueba con valores no vacíos.
    if (clave !== '') {
      assert.equal(JSON.stringify({ message: error.message, details: error.details }).includes(clave), false);
    }
    return true;
  };
}

describe('crearServicioClaves: hash y verificación', () => {
  test('genera un hash con el formato del diseño y lo verifica', async () => {
    const claves = servicio();
    const hash = await claves.hashear(CLAVE);

    assert.match(hash, FORMATO_PRUEBAS);
    assert.equal(hash.includes(CLAVE), false);
    assert.equal(await claves.verificar(CLAVE, hash), 'valida');
  });

  test('rechaza una contraseña incorrecta', async () => {
    const claves = servicio();
    const hash = await claves.hashear(CLAVE);

    assert.equal(await claves.verificar('otra-clave-ficticia', hash), 'invalida');
    assert.equal(await claves.verificar(`${CLAVE} `, hash), 'invalida');
    assert.equal(await claves.verificar(CLAVE.toUpperCase(), hash), 'invalida');
  });

  test('la misma contraseña produce hashes distintos, con sales distintas', async () => {
    const claves = servicio();
    const [primero, segundo] = await Promise.all([claves.hashear(CLAVE), claves.hashear(CLAVE)]);

    assert.notEqual(primero, segundo);
    assert.notEqual(primero.split('$')[4], segundo.split('$')[4]);
    assert.equal(await claves.verificar(CLAVE, primero), 'valida');
    assert.equal(await claves.verificar(CLAVE, segundo), 'valida');
  });

  test('no recorta ni normaliza la contraseña', async () => {
    const claves = servicio();
    const conEspacios = `  ${CLAVE}  `;
    const hash = await claves.hashear(conEspacios);

    assert.equal(await claves.verificar(conEspacios, hash), 'valida');
    assert.equal(await claves.verificar(CLAVE, hash), 'invalida');
    // «é» precompuesta (U+00E9) y descompuesta (e + U+0301) son contraseñas distintas.
    const precompuesta = await claves.hashear('contraseña-é-ficticia');
    assert.equal(await claves.verificar('contraseña-é-ficticia', precompuesta), 'invalida');
  });
});

describe('crearServicioClaves: política de longitud', () => {
  test('acepta de 12 a 128 caracteres, contados como puntos de código', async () => {
    const claves = servicio();

    for (const clave of ['a'.repeat(12), 'a'.repeat(128), '\u{1F600}'.repeat(12), '\u{1F600}'.repeat(128)]) {
      assert.equal(esClaveAceptable(clave), true);
      assert.equal(await claves.verificar(clave, await claves.hashear(clave)), 'valida');
    }
  });

  test('rechaza contraseñas fuera de la política sin incluirlas en el error', async () => {
    const claves = servicio();
    const fueraDePolitica = ['', 'a'.repeat(11), 'a'.repeat(129), '\u{1F600}'.repeat(129), `${'a'.repeat(12)}\uD800`, `\uDC00${'a'.repeat(12)}`];

    for (const clave of fueraDePolitica) {
      assert.equal(esClaveAceptable(clave), false);
      await assert.rejects(claves.hashear(clave), esValidacionSinValor(clave));
    }

    assert.equal(esClaveAceptable(undefined), false);
    assert.equal(esClaveAceptable(123456789012), false);
  });

  test('una contraseña fuera de la política nunca verifica y no ejecuta scrypt', async () => {
    const { limitador, operaciones } = limitadorContador();
    const claves = servicio(limitador);
    const hash = await claves.hashear(CLAVE);
    const antes = operaciones();

    assert.equal(await claves.verificar('a'.repeat(129), hash), 'invalida');
    assert.equal(await claves.verificar('corta', hash), 'invalida');
    assert.equal(operaciones(), antes);
  });
});

describe('crearServicioClaves: hashes almacenados inválidos', () => {
  test('rechaza formatos y parámetros distintos de los admitidos antes de ejecutar scrypt con ellos', async () => {
    const { limitador, operaciones } = limitadorContador();
    const claves = servicio(limitador);
    const hash = await claves.hashear(CLAVE);
    const [, , , , sal = '', valor = ''] = hash.split('$');
    const ultimo = valor.at(-1) === 'A' ? 'B' : 'A';
    const invalidos = [
      '',
      'scrypt',
      hash.replace('scrypt$', 'bcrypt$'),
      `scrypt$${2 ** 30}$8$1$${sal}$${valor}`,
      `scrypt$${2 ** 17}$8$1$${sal}$${valor}`,
      `scrypt$1024$0$1$${sal}$${valor}`,
      `scrypt$1024$8$2$${sal}$${valor}`,
      `scrypt$01024$8$1$${sal}$${valor}`,
      `scrypt$1024$8$1$${sal.slice(1)}$${valor}`,
      `scrypt$1024$8$1$${sal}$${valor.slice(1)}`,
      `scrypt$1024$8$1$${sal}$${valor.slice(0, -1)}${ultimo === 'A' ? '/' : '+'}`,
      `scrypt$1024$8$1$${sal}=$${valor.slice(1)}`,
      `scrypt$1024$8$1$${sal}$${valor}$`,
      `${hash} `,
      `${hash}${'A'.repeat(10_000)}`,
    ];

    for (const almacenado of invalidos) {
      assert.equal(await claves.verificar(CLAVE, almacenado), 'hash_almacenado_invalido', almacenado.slice(0, 40));
    }

    assert.equal(await claves.verificar(CLAVE, undefined as unknown as string), 'hash_almacenado_invalido');
    // Cada caso hizo una sola derivación, contra el hash ficticio y con los parámetros propios.
    assert.equal(operaciones(), 1 + invalidos.length + 1);
  });

  test('rechaza una codificación base64url no canónica de la sal o del hash', async () => {
    const claves = servicio();
    const hash = await claves.hashear(CLAVE);
    const partes = hash.split('$');
    const sal = partes[4] ?? '';
    // 16 bytes ocupan 22 caracteres: los 4 bits sobrantes del último deben ser cero.
    const ultimoNoCanonico = sal.at(-1) === 'B' ? 'C' : 'B';
    const alterado = [...partes.slice(0, 4), `${sal.slice(0, -1)}${ultimoNoCanonico}`, partes[5]].join('$');

    assert.equal(await claves.verificar(CLAVE, alterado), 'hash_almacenado_invalido');
  });

  test('un hash generado con los parámetros de pruebas no verifica con otro servicio de otros parámetros', async () => {
    const hash = await servicio().hashear(CLAVE);
    const otro = hash.replace('scrypt$1024$', 'scrypt$2048$');

    assert.equal(await servicio().verificar(CLAVE, otro), 'hash_almacenado_invalido');
  });
});

describe('crearServicioClaves: hash ficticio', () => {
  test('verificarSinUsuario siempre responde invalida y hace una derivación', async () => {
    const { limitador, operaciones } = limitadorContador();
    const claves = servicio(limitador);

    assert.equal(await claves.verificarSinUsuario(CLAVE), 'invalida');
    assert.equal(await claves.verificarSinUsuario('otra-clave-ficticia'), 'invalida');
    assert.equal(operaciones(), 2);
  });

  test('verificarSinUsuario no ejecuta scrypt con una contraseña fuera de la política', async () => {
    const { limitador, operaciones } = limitadorContador();
    const claves = servicio(limitador);

    assert.equal(await claves.verificarSinUsuario('a'.repeat(129)), 'invalida');
    assert.equal(operaciones(), 0);
  });
});

describe('crearServicioClaves: concurrencia', () => {
  test('por defecto admite 2 operaciones y 8 en cola, y rechaza la undécima con SERVICE_BUSY', async () => {
    assert.deepEqual(LIMITES_SCRYPT, { maximoActivas: 2, maximoEnCola: 8 });
    const claves = servicio();
    const resultados = await Promise.allSettled(Array.from({ length: 11 }, () => claves.hashear(CLAVE)));
    const rechazados = resultados.filter((r) => r.status === 'rejected');

    assert.equal(resultados.filter((r) => r.status === 'fulfilled').length, 10);
    assert.equal(rechazados.length, 1);
    assert.ok(rechazados[0]?.status === 'rejected' && rechazados[0].reason instanceof AppError);
    assert.equal((rechazados[0].reason as AppError).code, 'SERVICE_BUSY');
  });

  test('el mismo límite se aplica al hash, a la verificación y al hash ficticio', async () => {
    const claves = servicio(crearLimitadorConcurrencia({ maximoActivas: 1, maximoEnCola: 0 }));
    const hash = await claves.hashear(CLAVE);
    const esOcupado = (error: unknown) => error instanceof AppError && error.code === 'SERVICE_BUSY';

    const enCurso = claves.hashear(CLAVE);
    await assert.rejects(claves.verificar(CLAVE, hash), esOcupado);
    await assert.rejects(claves.verificarSinUsuario(CLAVE), esOcupado);
    await assert.rejects(claves.hashear(CLAVE), esOcupado);
    await enCurso;

    assert.equal(await claves.verificar(CLAVE, hash), 'valida');
  });

  test('dos servicios con el mismo limitador comparten un único límite', async () => {
    const limitador = crearLimitadorConcurrencia({ maximoActivas: 1, maximoEnCola: 0 });
    const primero = servicio(limitador);
    const segundo = servicio(limitador);
    const esOcupado = (error: unknown) => error instanceof AppError && error.code === 'SERVICE_BUSY';

    const enCurso = primero.hashear(CLAVE);
    await assert.rejects(segundo.hashear(CLAVE), esOcupado);
    await assert.rejects(segundo.verificarSinUsuario(CLAVE), esOcupado);
    await enCurso;

    assert.match(await segundo.hashear(CLAVE), FORMATO_PRUEBAS);
    assert.equal(limitador.activas, 0);
  });
});

describe('crearServicioClaves: parámetros reducidos', () => {
  const RECHAZO = /solo se admiten con NODE_ENV=test/;

  /** Crea el servicio con `NODE_ENV` en el valor indicado y lo restaura siempre a `test`. */
  function crearCon(valor: string | undefined, opciones: Parameters<typeof crearServicioClaves>[0]) {
    const restaurar = cambiarNodeEnv(valor);

    try {
      return crearServicioClaves(opciones);
    } finally {
      restaurar();
    }
  }

  test('NODE_ENV=test permite pedir los parámetros reducidos', async () => {
    const hash = await crearCon('test', { parametros: 'pruebas' }).hashear(CLAVE);

    assert.match(hash, FORMATO_PRUEBAS);
  });

  test('NODE_ENV=production los rechaza', () => {
    assert.throws(() => crearCon('production', { parametros: 'pruebas' }), RECHAZO);
  });

  test('NODE_ENV=development los rechaza', () => {
    assert.throws(() => crearCon('development', { parametros: 'pruebas' }), RECHAZO);
  });

  test('NODE_ENV sin definir los rechaza', () => {
    assert.throws(() => crearCon(undefined, { parametros: 'pruebas' }), RECHAZO);
  });

  test('cualquier otro valor los rechaza, sin aceptar variantes de test', () => {
    for (const valor of ['', 'staging', 'TEST', 'Test', ' test', 'test ', 'testing', 'tests']) {
      assert.throws(() => crearCon(valor, { parametros: 'pruebas' }), RECHAZO, JSON.stringify(valor));
    }
  });

  test('cada caso restaura NODE_ENV=test', () => {
    assert.throws(() => crearCon('production', { parametros: 'pruebas' }), RECHAZO);
    assert.equal(process.env.NODE_ENV, 'test');
    assert.throws(() => crearCon(undefined, { parametros: 'pruebas' }), RECHAZO);
    assert.equal(process.env.NODE_ENV, 'test');
  });

  test('los parámetros de producción son los predeterminados, en cualquier entorno', async () => {
    // Un hash con los parámetros de pruebas no tiene el formato que acepta un servicio de producción.
    const hashDePruebas = await servicio().hashear(CLAVE);

    for (const valor of ['test', 'production', 'development', undefined]) {
      const porDefecto = crearCon(valor, {});
      assert.equal(await porDefecto.verificar(CLAVE, hashDePruebas), 'hash_almacenado_invalido', String(valor));
    }
  });
});

