import * as z from 'zod';
import type { Rol } from '../shared/model';

const CARACTER_DE_CONTROL = /\p{Cc}/u;

function campoTexto(obligatorio: boolean, etiqueta: string, maximo: number) {
  return z.string()
    .trim()
    .refine((valor) => !obligatorio || [...valor].length >= 1, `${etiqueta} es obligatorio.`)
    .refine((valor) => valor === '' || [...valor].length <= maximo, `Debe tener como máximo ${maximo} caracteres.`)
    .refine((valor) => !CARACTER_DE_CONTROL.test(valor), 'No puede contener caracteres de control.');
}

export function crearPerfilSchema(rol: Rol) {
  const obligatorio = rol === 'comprador';
  return z.object({
    nombre: campoTexto(obligatorio, 'El nombre', 100),
    apellido: campoTexto(obligatorio, 'El apellido', 100),
    telefono: campoTexto(false, 'El teléfono', 30),
  });
}

export const cambiarClaveSchema = z.object({
  claveActual: z.string()
    .refine((v) => {
      const n = [...v].length;
      return n >= 12 && n <= 128;
    }, 'La contraseña actual debe tener entre 12 y 128 caracteres.'),
  claveNueva: z.string()
    .refine((v) => {
      const n = [...v].length;
      return n >= 12 && n <= 128;
    }, 'La nueva contraseña debe tener entre 12 y 128 caracteres.'),
  confirmarClave: z.string().min(1, 'Confirmá tu nueva contraseña.'),
})
  .refine((datos) => datos.claveNueva !== datos.claveActual, {
    path: ['claveNueva'],
    message: 'La nueva contraseña debe ser distinta de la actual.',
  })
  .refine((datos) => datos.claveNueva === datos.confirmarClave, {
    path: ['confirmarClave'],
    message: 'Las contraseñas no coinciden.',
  });

export type PerfilValores = z.infer<ReturnType<typeof crearPerfilSchema>>;
export type CambiarClaveValores = z.infer<typeof cambiarClaveSchema>;
