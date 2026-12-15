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
});

describe('crearServicioClaves: hash ficticio', () => {
  test('verificarSinUsuario siempre responde invalida y hace una derivación', async () => {
    const { limitador, operaciones } = limitadorContador();
    const claves = servicio(limitador);

    assert.equal(await claves.verificarSinUsuario(CLAVE), 'invalida');
    assert.equal(await claves.verificarSinUsuario('otra-clave-ficticia'), 'invalida');
    assert.equal(operaciones(), 2);
  });
});

describe('crearServicioClaves: concurrencia', () => {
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

  test('NODE_ENV=production los rechaza', () => {
    assert.throws(() => crearCon('production', { parametros: 'pruebas' }), RECHAZO);
  });
});

