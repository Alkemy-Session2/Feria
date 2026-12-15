import { expect, test } from 'vitest';
import { registroSchema } from './registro.schema';

const CLAVE = 'clave-segura-de-prueba';

test('acepta datos válidos con y sin teléfono opcional', () => {
  const sinTelefono = registroSchema.safeParse({
    nombre: ' Ana ',
    apellido: ' Pérez ',
    telefono: '',
    correo: 'ana@example.test',
    clave: CLAVE,
    confirmarClave: CLAVE,
  });
  expect(sinTelefono.success).toBe(true);

  const conTelefono = registroSchema.safeParse({
    nombre: 'Ana',
    apellido: 'Pérez',
    telefono: ' +54 9 11 5555-1234 ',
    correo: 'ana@example.test',
    clave: CLAVE,
    confirmarClave: CLAVE,
  });
  expect(conTelefono.success).toBe(true);
});

test('informa errores por campo cuando faltan datos o no coinciden las contraseñas', () => {
  const res = registroSchema.safeParse({
    nombre: '',
    apellido: '',
    telefono: '1'.repeat(31),
    correo: 'invalido',
    clave: 'corta',
    confirmarClave: 'otra',
  });
  expect(res.success).toBe(false);
  if (res.success) return;

  const campos = new Set(res.error.issues.map((i) => String(i.path[0])));
  expect(campos).toEqual(new Set(['nombre', 'apellido', 'telefono', 'correo', 'clave', 'confirmarClave']));
});
