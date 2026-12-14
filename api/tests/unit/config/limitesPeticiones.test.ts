import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { leerLimitePeticiones, loadConfig } from '../../../src/infrastructure/config.js';

/*
 * Configuración de los límites de peticiones (D-08, D-15 y decisiones de RF1.4): por limitador,
 * `LIMITE_<SESION|PEDIDOS>_MAXIMO` (1 a 100, por defecto 20), `_VENTANA_MINUTOS` (1 a 60, por
 * defecto 15) y `_CAPACIDAD` (1 a 10 000, por defecto 10 000). Un valor inválido impide arrancar.
 */

const DATABASE_URL = 'postgres://usuario:clave-ficticia@127.0.0.1:5432/base_ficticia';
const PREFIJOS = ['SESION', 'PEDIDOS'] as const;
const VARIABLES = [
  { sufijo: 'MAXIMO', campo: 'maximo', minimo: 1, maximo: 100, predeterminado: 20 },
  { sufijo: 'VENTANA_MINUTOS', campo: 'ventanaMinutos', minimo: 1, maximo: 60, predeterminado: 15 },
  { sufijo: 'CAPACIDAD', campo: 'capacidad', minimo: 1, maximo: 10_000, predeterminado: 10_000 },
] as const;

/** Exige el rechazo con el nombre de la variable y el rango, sin mostrar el valor recibido. */
function assertRechazo(nombre: string, valor: string, minimo: number, maximo: number): void {
  const prefijo = nombre.includes('SESION') ? 'SESION' : 'PEDIDOS';

  assert.throws(
    () => leerLimitePeticiones({ [nombre]: valor }, prefijo),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, `${nombre} debe ser un entero entre ${minimo} y ${maximo}.`);
      return true;
    },
    `${nombre}=${JSON.stringify(valor)} debe rechazarse`,
  );
}

describe('Límites de peticiones: valores predeterminados', () => {
  test('sin variables: 20 peticiones, 15 minutos y 10 000 claves en ambos limitadores', () => {
    const esperado = { maximo: 20, ventanaMinutos: 15, capacidad: 10_000 };

    assert.deepEqual(leerLimitePeticiones({}, 'SESION'), esperado);
    assert.deepEqual(leerLimitePeticiones({}, 'PEDIDOS'), esperado);
    assert.deepEqual(loadConfig({ DATABASE_URL }).limitesPeticiones, { sesion: esperado, pedidos: esperado });
  });

  test('los dos limitadores se configuran por separado', () => {
    const config = loadConfig({ DATABASE_URL, LIMITE_SESION_MAXIMO: '5', LIMITE_PEDIDOS_VENTANA_MINUTOS: '60' });

    assert.deepEqual(config.limitesPeticiones.sesion, { maximo: 5, ventanaMinutos: 15, capacidad: 10_000 });
    assert.deepEqual(config.limitesPeticiones.pedidos, { maximo: 20, ventanaMinutos: 60, capacidad: 10_000 });
  });
});

for (const prefijo of PREFIJOS) {
  describe(`LIMITE_${prefijo}_*: mínimos, máximos y valores fuera de rango`, () => {
    for (const variable of VARIABLES) {
      const nombre = `LIMITE_${prefijo}_${variable.sufijo}`;

      test(`${nombre} acepta el mínimo, el máximo y el predeterminado`, () => {
        for (const valor of [variable.minimo, variable.maximo, variable.predeterminado]) {
          assert.equal(leerLimitePeticiones({ [nombre]: String(valor) }, prefijo)[variable.campo], valor);
        }
      });

      test(`${nombre} rechaza cero, negativos y valores fuera de rango`, () => {
        for (const valor of ['0', '-1', `-${variable.predeterminado}`, String(variable.maximo + 1), '9007199254740993']) {
          assertRechazo(nombre, valor, variable.minimo, variable.maximo);
        }
      });

      test(`${nombre} rechaza decimales, valores no numéricos y formas no canónicas`, () => {
        for (const valor of ['', ' ', '1.5', '20.0', '1e1', '0x14', '+20', ' 20', '20 ', '020', 'veinte', 'Infinity', 'NaN', '20abc', '٢٠']) {
          assertRechazo(nombre, valor, variable.minimo, variable.maximo);
        }
      });
    }
  });
}

describe('Límites de peticiones: arranque', () => {
  test('loadConfig no arranca con un límite inválido y el mensaje no incluye el valor', () => {
    assert.throws(
      () => loadConfig({ DATABASE_URL, LIMITE_PEDIDOS_CAPACIDAD: '123456789' }),
      (error: unknown) => error instanceof Error
        && error.message === 'LIMITE_PEDIDOS_CAPACIDAD debe ser un entero entre 1 y 10000.'
        && !error.message.includes('123456789'),
    );
  });

  test('un límite inválido de sesión también impide arrancar, aunque todavía no haya ruta de sesión', () => {
    assert.throws(() => loadConfig({ DATABASE_URL, LIMITE_SESION_VENTANA_MINUTOS: '61' }), /LIMITE_SESION_VENTANA_MINUTOS/);
  });
});
