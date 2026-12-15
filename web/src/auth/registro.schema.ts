import * as z from 'zod';

const CARACTER_DE_CONTROL = /\p{Cc}/u;

function textoCampo(etiqueta: string, maximo: number) {
  return z.string()
    .trim()
    .refine((valor) => [...valor].length >= 1, `${etiqueta} es obligatorio.`)
    .refine((valor) => [...valor].length <= maximo, `Debe tener como máximo ${maximo} caracteres.`)
    .refine((valor) => !CARACTER_DE_CONTROL.test(valor), 'No puede contener caracteres de control.');
}

export const registroSchema = z.object({
  nombre: textoCampo('El nombre', 100),
  apellido: textoCampo('El apellido', 100),
  telefono: z.string()
    .trim()
    .refine((valor) => valor === '' || [...valor].length <= 30, 'El teléfono debe tener como máximo 30 caracteres.')
    .refine((valor) => !CARACTER_DE_CONTROL.test(valor), 'No puede contener caracteres de control.'),
  correo: z.string()
    .refine((valor) => {
      const normalizado = valor.toLowerCase();
      const longitud = [...normalizado].length;
      return longitud >= 3 && longitud <= 254 && z.email().safeParse(normalizado).success;
    }, 'Ingresá un correo electrónico válido.'),
  clave: z.string()
    .refine((valor) => {
      const longitud = [...valor].length;
      return longitud >= 12 && longitud <= 128;
    }, 'La contraseña debe tener entre 12 y 128 caracteres.'),
  confirmarClave: z.string().min(1, 'Confirmá tu contraseña.'),
}).refine((datos) => datos.clave === datos.confirmarClave, {
  path: ['confirmarClave'],
  message: 'Las contraseñas no coinciden.',
});

export type RegistroValores = z.infer<typeof registroSchema>;
