import * as z from 'zod';
import { FORMATO_UUID, validar } from '../../shared/validation.js';
import { SIN_NOMBRES_CONOCIDOS } from '../../shared/paginacion.js';
import { claveSchema, correoSchema, textoPerfil } from '../auth/auth.schemas.js';

const NOMBRES_CONOCIDOS: ReadonlySet<string> = new Set([
  'id', 'nombre', 'activa', 'cooperativaId', 'correo', 'clave', 'apellido', 'telefono', 'rol', 'token',
]);

const uuid = z.string({ error: 'Debe ser un UUID válido.' })
  .regex(FORMATO_UUID, { error: 'Debe ser un UUID válido.' })
  .toLowerCase();

const idCooperativaSchema = z.object({ id: uuid });

const crearCooperativaSchema = z.strictObject({
  nombre: textoPerfil(100),
  activa: z.boolean().default(true),
}, { error: 'Debe ser un objeto JSON.' });

const editarCooperativaSchema = z.strictObject({
  nombre: textoPerfil(100).optional(),
  activa: z.boolean().optional(),
}, { error: 'Debe ser un objeto JSON.' })
  .refine((datos) => Object.keys(datos).length > 0, {
    path: ['body'],
    error: 'Debe incluir al menos un campo para modificar.',
  });

const crearUsuarioCooperativaSchema = z.strictObject({
  cooperativaId: uuid,
  correo: correoSchema,
  clave: claveSchema,
  nombre: textoPerfil(100).optional(),
  apellido: textoPerfil(100).optional(),
  telefono: textoPerfil(30).optional(),
}, { error: 'Debe ser un objeto JSON.' });

export type CrearCooperativaDto = z.output<typeof crearCooperativaSchema>;
export type EditarCooperativaDto = z.output<typeof editarCooperativaSchema>;
export type CrearUsuarioCooperativaDto = z.output<typeof crearUsuarioCooperativaSchema>;

export function validarConsultaAdmin(query: unknown): void {
  validar(z.strictObject({}), query, SIN_NOMBRES_CONOCIDOS, 'query');
}

export function validarIdCooperativa(params: unknown): string {
  return validar(idCooperativaSchema, params, NOMBRES_CONOCIDOS).id;
}

export function validarCrearCooperativa(cuerpo: unknown): CrearCooperativaDto {
  return validar(crearCooperativaSchema, cuerpo, NOMBRES_CONOCIDOS);
}

export function validarEditarCooperativa(cuerpo: unknown): EditarCooperativaDto {
  return validar(editarCooperativaSchema, cuerpo, NOMBRES_CONOCIDOS);
}

export function validarCrearUsuarioCooperativa(cuerpo: unknown): CrearUsuarioCooperativaDto {
  return validar(crearUsuarioCooperativaSchema, cuerpo, NOMBRES_CONOCIDOS);
}

const restablecimientoSchema = z.strictObject({ correo: correoSchema }, { error: 'Debe ser un objeto JSON.' });

/** Valida el cuerpo de `POST /api/admin/restablecimientos` y devuelve el correo normalizado. */
export function validarRestablecimiento(cuerpo: unknown): string {
  return validar(restablecimientoSchema, cuerpo, NOMBRES_CONOCIDOS).correo;
}
