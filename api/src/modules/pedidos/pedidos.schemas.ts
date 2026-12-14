import * as z from 'zod';
import { FORMATO_UUID, validar } from '../../shared/validation.js';
import { camposPagina, SIN_NOMBRES_CONOCIDOS } from '../../shared/paginacion.js';
import { ESTADOS_PEDIDO } from './pedido.model.js';

/**
 * Nombres del modelo y del contrato que, como claves desconocidas, se informan con su ruta completa.
 * Cualquier otra clave se informa en el objeto que la contiene, sin revelar su nombre.
 */
const NOMBRES_CONOCIDOS: ReadonlySet<string> = new Set([
  'id', 'cooperativaId', 'nombre', 'activa', 'activo', 'creadaEn', 'creadoEn', 'actualizadoEn',
  'precioCentavos', 'descuentoPb', 'stock', 'estado', 'comprador', 'contacto', 'compradorNombre',
  'compradorContacto', 'totalCentavos', 'moneda', 'lineas', 'pedidoId', 'productoId',
  'nombreProducto', 'precioUnitarioCentavos', 'cantidad', 'precio', 'descuento', 'total', 'subtotal',
]);

const CARACTER_DE_CONTROL = /\p{Cc}/u;

const uuid = z.string({ error: 'Debe ser un UUID válido.' })
  .regex(FORMATO_UUID, { error: 'Debe ser un UUID válido.' })
  .toLowerCase();

/** Texto con `trim`, de 1 a 100 puntos de código Unicode y sin caracteres de control. */
const texto = z.string({ error: 'Debe ser un texto.' })
  .trim()
  .refine((valor) => {
    const longitud = [...valor].length;
    return longitud >= 1 && longitud <= 100;
  }, { error: 'Debe tener entre 1 y 100 caracteres.', abort: true })
  .refine((valor) => !CARACTER_DE_CONTROL.test(valor), { error: 'No puede contener caracteres de control.' });

const cantidad = z.number({ error: 'Debe ser un entero mayor que 0.' })
  .refine((valor) => Number.isSafeInteger(valor) && valor > 0, { error: 'Debe ser un entero mayor que 0.' });

const crearPedidoSchema = z.strictObject({
  cooperativaId: uuid,
  comprador: z.strictObject({
    nombre: texto,
    contacto: texto,
  }, { error: 'Debe ser un objeto.' }),
  lineas: z.array(z.strictObject({
    productoId: uuid,
    cantidad,
  }, { error: 'Debe ser un objeto.' }), { error: 'Debe ser una lista con al menos un elemento.' })
    .min(1, { error: 'Debe ser una lista con al menos un elemento.' }),
}, { error: 'Debe ser un objeto JSON.' });

const idPedidoSchema = z.object({ id: uuid });

const cambioEstadoSchema = z.strictObject({
  estado: z.enum(ESTADOS_PEDIDO, { error: 'Debe ser uno de: pendiente, confirmado, entregado, cancelado.' }),
}, { error: 'Debe ser un objeto JSON.' });

/** Cuerpo validado de `POST /api/pedidos`: UUID en minúsculas y textos sin espacios en los extremos. */
export type CrearPedidoDto = z.output<typeof crearPedidoSchema>;

/** Cuerpo validado de `PATCH /api/pedidos/:id/estado`. */
export type CambioEstadoDto = z.output<typeof cambioEstadoSchema>;

/** Valida el cuerpo de `POST /api/pedidos`. Lanza `VALIDATION_ERROR` si es inválido. */
export function validarCrearPedido(cuerpo: unknown): CrearPedidoDto {
  return validar(crearPedidoSchema, cuerpo, NOMBRES_CONOCIDOS);
}

/** Valida y normaliza el parámetro `:id`. Lanza `VALIDATION_ERROR` si es inválido. */
export function validarIdPedido(params: unknown): string {
  return validar(idPedidoSchema, params, NOMBRES_CONOCIDOS).id;
}

/** Valida el cuerpo de `PATCH /api/pedidos/:id/estado`. Lanza `VALIDATION_ERROR` si es inválido. */
export function validarCambioEstado(cuerpo: unknown): CambioEstadoDto {
  return validar(cambioEstadoSchema, cuerpo, NOMBRES_CONOCIDOS);
}

const filtroPedidos = z.strictObject({
  ...camposPagina,
  estado: z.enum(ESTADOS_PEDIDO, { error: 'Debe ser uno de: pendiente, confirmado, entregado, cancelado.' }).optional(),
});

export type FiltroPedidos = z.output<typeof filtroPedidos>;

export function validarFiltroPedidos(query: unknown): FiltroPedidos {
  return validar(filtroPedidos, query, SIN_NOMBRES_CONOCIDOS, 'query');
}
