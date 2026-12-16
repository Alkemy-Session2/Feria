import * as z from 'zod';

const CARACTER_DE_CONTROL = /\p{Cc}/u;

function textoRequerido(etiqueta: string, maximo: number) {
  return z.string()
    .trim()
    .refine((valor) => [...valor].length >= 1, `${etiqueta} es obligatorio.`)
    .refine((valor) => [...valor].length <= maximo, `Debe tener como máximo ${maximo} caracteres.`)
    .refine((valor) => !CARACTER_DE_CONTROL.test(valor), 'No puede contener caracteres de control.');
}

function textoOpcional(maximo: number) {
  return z.string()
    .trim()
    .refine((valor) => valor === '' || [...valor].length <= maximo, `Debe tener como máximo ${maximo} caracteres.`)
    .refine((valor) => !CARACTER_DE_CONTROL.test(valor), 'No puede contener caracteres de control.');
}

export const restablecimientoSchema = z.object({
  correo: z.string()
    .refine((valor) => {
      const normalizado = valor.toLowerCase();
      const longitud = [...normalizado].length;
      return longitud >= 3 && longitud <= 254 && z.email().safeParse(normalizado).success;
    }, 'Ingresá un correo electrónico válido.'),
});

export const crearCooperativaSchema = z.object({
  nombre: textoRequerido('El nombre de la cooperativa', 100),
  activa: z.boolean(),
});

export const editarCooperativaSchema = z.object({
  nombre: textoRequerido('El nombre de la cooperativa', 100),
});

export const crearUsuarioCooperativaSchema = z.object({
  cooperativaId: z.string()
    .trim()
    .refine((valor) => valor.length > 0, 'Seleccioná una cooperativa.')
    .refine((valor) => z.uuid().safeParse(valor).success, 'Seleccioná una cooperativa válida.'),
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
  nombre: textoOpcional(100),
  apellido: textoOpcional(100),
  telefono: textoOpcional(30),
});

export type CrearCooperativaValores = z.infer<typeof crearCooperativaSchema>;
export type EditarCooperativaValores = z.infer<typeof editarCooperativaSchema>;
export type CrearUsuarioCooperativaValores = z.infer<typeof crearUsuarioCooperativaSchema>;
export type RestablecimientoValores = z.infer<typeof restablecimientoSchema>;
