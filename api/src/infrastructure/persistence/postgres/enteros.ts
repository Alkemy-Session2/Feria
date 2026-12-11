const ENTERO = /^-?\d+$/;

/** Convierte un bigint de PostgreSQL a number solo si es un entero seguro; si no, es un error interno. */
export function aEnteroSeguro(valor: string | number): number {
  const numero = typeof valor === 'string' && ENTERO.test(valor) ? Number(valor) : valor;

  if (typeof numero !== 'number' || !Number.isSafeInteger(numero)) {
    throw new Error('Entero fuera de rango leído de la base de datos.');
  }

  return numero;
}
