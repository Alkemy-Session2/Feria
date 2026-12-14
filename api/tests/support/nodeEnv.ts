/**
 * Cambia `process.env.NODE_ENV` (o la quita con `undefined`) y devuelve una función que restaura el
 * valor anterior, incluida su ausencia. Cada archivo de pruebas corre en su propio proceso; aun así,
 * las pruebas restauran siempre el valor, en `after` o en un `finally`.
 */
export function cambiarNodeEnv(valor: string | undefined): () => void {
  const teniaValor = Object.hasOwn(process.env, 'NODE_ENV');
  const anterior = process.env.NODE_ENV;

  if (valor === undefined) {
    delete process.env.NODE_ENV;
  } else {
    process.env.NODE_ENV = valor;
  }

  return () => {
    if (teniaValor) {
      process.env.NODE_ENV = anterior;
    } else {
      delete process.env.NODE_ENV;
    }
  };
}
