import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { leerOrigenesPermitidos, loadConfig } from '../../../src/infrastructure/config.js';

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

describe('ORIGENES_PERMITIDOS: valores rechazados sin normalizar', () => {
  test('comodines', () => {
    assertRechazo('*', 1);
    assertRechazo('http://*.feria.example', 1);
    assertRechazo('http://localhost:5173,https://*', 2);
    assertRechazo('http://localhost:*', 1);
  });

  test('rutas, barra final, parámetros, fragmentos y credenciales', () => {
    assertRechazo('http://localhost:5173/', 1);
    assertRechazo('http://localhost:5173/ruta', 1);
    assertRechazo('http://localhost:5173?parametro=1', 1);
    assertRechazo('http://localhost:5173#fragmento', 1);
    assertRechazo('http://usuario:clave@localhost:5173', 1);
    assertRechazo('http://usuario@localhost:5173', 1);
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
