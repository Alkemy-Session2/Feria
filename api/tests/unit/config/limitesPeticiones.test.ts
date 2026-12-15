import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { loadConfig } from '../../../src/infrastructure/config.js';

/*
 * Configuración de los límites de peticiones (D-08, D-15 y decisiones de RF1.4): por limitador,
 * `LIMITE_<SESION|PEDIDOS>_MAXIMO` (1 a 100, por defecto 20), `_VENTANA_MINUTOS` (1 a 60, por
 * defecto 15) y `_CAPACIDAD` (1 a 10 000, por defecto 10 000). Un valor inválido impide arrancar.
 */

const DATABASE_URL = 'postgres://usuario:clave-ficticia@127.0.0.1:5432/base_ficticia';

describe('Límites de peticiones: arranque', () => {
  test('loadConfig no arranca con un límite inválido y el mensaje no incluye el valor', () => {
    assert.throws(
      () => loadConfig({ DATABASE_URL, LIMITE_PEDIDOS_CAPACIDAD: '123456789' }),
      (error: unknown) => error instanceof Error
        && error.message === 'LIMITE_PEDIDOS_CAPACIDAD debe ser un entero entre 1 y 10000.'
        && !error.message.includes('123456789'),
    );
  });
});
