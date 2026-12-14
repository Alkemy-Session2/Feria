import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  leerOrigenesPermitidos,
  loadConfig,
  ORIGENES_PERMITIDOS_PREDETERMINADOS,
} from '../../../src/infrastructure/config.js';

/*
 * Configuración de ORIGENES_PERMITIDOS (D-11, regla 8): lista explícita de orígenes http o https en
 * forma canónica, validada al arrancar y sin normalizar. Los mensajes nombran la variable y la
 * posición, nunca el valor.
 */

const DATABASE_URL = 'postgres://usuario:clave-ficticia@127.0.0.1:5432/base_ficticia';

/** Exige el rechazo con la variable y la posición en el mensaje, sin mostrar ningún valor de la lista. */
function assertRechazo(valor: string, posicion: number): void {
  assert.throws(
    () => leerOrigenesPermitidos(valor),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /^ORIGENES_PERMITIDOS: /);
      assert.match(error.message, new RegExp(`la entrada ${posicion} `));

      for (const entrada of valor.split(',')) {
        if (entrada.trim().length > 1) {
          assert.ok(!error.message.includes(entrada.trim()), 'el mensaje no debe incluir el valor');
        }
      }

      return true;
    },
  );
}

describe('ORIGENES_PERMITIDOS: valores aceptados', () => {
  test('sin la variable se usan los dos orígenes predeterminados de Vite', () => {
    assert.deepEqual(leerOrigenesPermitidos(undefined), ['http://localhost:5173', 'http://127.0.0.1:5173']);
    assert.equal(leerOrigenesPermitidos(undefined), ORIGENES_PERMITIDOS_PREDETERMINADOS);
    assert.ok(Object.isFrozen(ORIGENES_PERMITIDOS_PREDETERMINADOS));
  });

  test('acepta una lista válida de orígenes http y https, en el orden recibido', () => {
    const valor = 'http://localhost:5173,https://feria.example,http://[::1]:8080,https://feria.example:8443';

    const origenes = leerOrigenesPermitidos(valor);

    assert.deepEqual(origenes, valor.split(','));
    assert.ok(Object.isFrozen(origenes));
  });

  test('acepta un único origen https', () => {
    assert.deepEqual(leerOrigenesPermitidos('https://feria.example'), ['https://feria.example']);
  });

  test('loadConfig incluye la lista predeterminada o la configurada', () => {
    assert.deepEqual(loadConfig({ DATABASE_URL }).origenesPermitidos, ORIGENES_PERMITIDOS_PREDETERMINADOS);
    assert.deepEqual(
      loadConfig({ DATABASE_URL, ORIGENES_PERMITIDOS: 'https://feria.example' }).origenesPermitidos,
      ['https://feria.example'],
    );
  });
});

describe('ORIGENES_PERMITIDOS: valores rechazados sin normalizar', () => {
  test('lista vacía y entradas vacías', () => {
    assertRechazo('', 1);
    assertRechazo(',', 1);
    assertRechazo('http://localhost:5173,', 2);
    assertRechazo('http://localhost:5173,,http://127.0.0.1:5173', 2);
  });

  test('comodines', () => {
    assertRechazo('*', 1);
    assertRechazo('http://*.feria.example', 1);
    assertRechazo('http://localhost:5173,https://*', 2);
    assertRechazo('http://localhost:*', 1);
  });

  test('el valor null y valores que no son URL', () => {
    assertRechazo('null', 1);
    assertRechazo('localhost', 1);
    assertRechazo('//localhost:5173', 1);
  });

  test('esquemas distintos de http y https', () => {
    assertRechazo('ftp://localhost:5173', 1);
    assertRechazo('file:///tmp', 1);
    assertRechazo('ws://localhost:5173', 1);
    assertRechazo('localhost:5173', 1);
  });

  test('rutas, barra final, parámetros, fragmentos y credenciales', () => {
    assertRechazo('http://localhost:5173/', 1);
    assertRechazo('http://localhost:5173/ruta', 1);
    assertRechazo('http://localhost:5173?parametro=1', 1);
    assertRechazo('http://localhost:5173#fragmento', 1);
    assertRechazo('http://usuario:clave@localhost:5173', 1);
    assertRechazo('http://usuario@localhost:5173', 1);
  });

  test('orígenes no canónicos', () => {
    assertRechazo('http://LOCALHOST:5173', 1);
    assertRechazo('HTTP://localhost:5173', 1);
    assertRechazo('https://feria.example:443', 1);
    assertRechazo('http://localhost:80', 1);
    assertRechazo('http://localhost:05173', 1);
    assertRechazo('http://127.1:5173', 1);
    assertRechazo('http://[0:0:0:0:0:0:0:1]:5173', 1);
  });

  test('espacios alrededor de una entrada', () => {
    assertRechazo(' http://localhost:5173', 1);
    assertRechazo('http://localhost:5173 ', 1);
    assertRechazo('http://localhost:5173, http://127.0.0.1:5173', 2);
  });

  test('orígenes repetidos', () => {
    assertRechazo('http://localhost:5173,http://localhost:5173', 2);
    assertRechazo('https://feria.example,http://localhost:5173,https://feria.example', 3);
  });

  test('loadConfig no arranca con una lista inválida y no muestra su valor', () => {
    assert.throws(
      () => loadConfig({ DATABASE_URL, ORIGENES_PERMITIDOS: 'https://secreto.example/ruta' }),
      (error: unknown) => error instanceof Error
        && error.message.startsWith('ORIGENES_PERMITIDOS: la entrada 1 ')
        && !error.message.includes('secreto'),
    );
  });
});
