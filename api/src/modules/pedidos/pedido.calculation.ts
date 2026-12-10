import { AppError } from '../../shared/errors/AppError.js';
import type { LineaPedido } from './pedido.model.js';

/** Datos de una línea que intervienen en el importe. */
export type ImporteLinea = Pick<LineaPedido, 'precioUnitarioCentavos' | 'descuentoPb' | 'cantidad'>;

const DESCUENTO_MAXIMO_PB = 10000n;
const MAXIMO_SEGURO = BigInt(Number.MAX_SAFE_INTEGER);

/** Los datos vienen de la persistencia y de un DTO validado: un valor fuera de rango es un error interno. */
function comprobarLinea(linea: ImporteLinea): void {
  const valida = Number.isSafeInteger(linea.precioUnitarioCentavos) && linea.precioUnitarioCentavos > 0
    && Number.isSafeInteger(linea.cantidad) && linea.cantidad > 0
    && Number.isInteger(linea.descuentoPb) && linea.descuentoPb >= 0 && linea.descuentoPb <= 10000;

  if (!valida) {
    throw new Error('Línea con importes fuera de rango.');
  }
}

/**
 * Total del pedido en centavos (R4, R5 y R7).
 *
 * Cada línea vale `precio × cantidad × (10000 − descuentoPb)` diezmilésimos de centavo, sin redondeo.
 * La suma se divide por 10000 y se redondea una sola vez, con la mitad hacia arriba.
 * Los cálculos intermedios usan `BigInt` para no perder precisión.
 *
 * @throws {AppError} `AMOUNT_OUT_OF_RANGE` si el total no es un entero seguro.
 */
export function calcularTotalCentavos(lineas: readonly ImporteLinea[]): number {
  let suma = 0n;

  for (const linea of lineas) {
    comprobarLinea(linea);
    suma += BigInt(linea.precioUnitarioCentavos)
      * BigInt(linea.cantidad)
      * (DESCUENTO_MAXIMO_PB - BigInt(linea.descuentoPb));
  }

  const total = (suma + DESCUENTO_MAXIMO_PB / 2n) / DESCUENTO_MAXIMO_PB;

  if (total > MAXIMO_SEGURO) {
    throw new AppError('AMOUNT_OUT_OF_RANGE');
  }

  return Number(total);
}
