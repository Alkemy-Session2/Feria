/** Configuración de la API, leída de las variables de entorno. */
export interface Config {
  readonly port: number;
  /** Cadena de conexión a PostgreSQL. Contiene credenciales: nunca se registra. */
  readonly databaseUrl: string;
  /** Orígenes que `origenPermitido` acepta en el encabezado `Origin` (D-11). */
  readonly origenesPermitidos: readonly string[];
}

const ESQUEMA_POSTGRES = /^postgres(?:ql)?:\/\//;

/** Orígenes de la web en desarrollo (Vite). Cambiar esta lista requiere autorización. */
export const ORIGENES_PERMITIDOS_PREDETERMINADOS: readonly string[] = Object.freeze([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

/** Motivo por el que una entrada de `ORIGENES_PERMITIDOS` no es válida, sin mostrar su valor. */
function motivoDeOrigenInvalido(entrada: string): string | undefined {
  if (entrada === '') {
    return 'está vacía';
  }

  if (entrada.includes('*')) {
    return 'contiene un comodín';
  }

  let url: URL;

  try {
    url = new URL(entrada);
  } catch {
    return 'no es un origen http o https';
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return 'no es un origen http o https';
  }

  // `origin` no incluye ruta, barra final, query, fragmento ni credenciales, y está en forma
  // canónica (host en minúsculas, sin puerto predeterminado). Se exige igualdad exacta, sin corregir.
  if (url.origin !== entrada) {
    return 'no es exactamente la forma canónica de un origen (esquema, host y puerto opcional)';
  }

  return undefined;
}

/**
 * Valida `ORIGENES_PERMITIDOS`: una lista separada por comas de orígenes `http` o `https` en forma
 * canónica, sin entradas vacías, comodines ni repetidos. Sin la variable, usa la lista
 * predeterminada. No normaliza: una entrada inválida impide arrancar. Los mensajes nombran la
 * variable y la posición de la entrada, nunca su valor.
 */
export function leerOrigenesPermitidos(valor: string | undefined): readonly string[] {
  if (valor === undefined) {
    return ORIGENES_PERMITIDOS_PREDETERMINADOS;
  }

  const entradas = valor.split(',');
  const vistos = new Set<string>();

  entradas.forEach((entrada, indice) => {
    const posicion = indice + 1;
    const motivo = motivoDeOrigenInvalido(entrada);

    if (motivo !== undefined) {
      throw new Error(`ORIGENES_PERMITIDOS: la entrada ${posicion} ${motivo}.`);
    }

    if (vistos.has(entrada)) {
      throw new Error(`ORIGENES_PERMITIDOS: la entrada ${posicion} está repetida.`);
    }

    vistos.add(entrada);
  });

  return Object.freeze([...entradas]);
}

/**
 * Valida y devuelve la configuración. Los mensajes de error nombran la variable,
 * pero nunca incluyen su valor.
 */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const port = Number(env.PORT ?? 3000);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT debe ser un entero entre 1 y 65535.');
  }

  const databaseUrl = env.DATABASE_URL;

  if (databaseUrl === undefined || !ESQUEMA_POSTGRES.test(databaseUrl)) {
    throw new Error('DATABASE_URL debe estar definida y comenzar con postgres:// o postgresql://.');
  }

  const origenesPermitidos = leerOrigenesPermitidos(env.ORIGENES_PERMITIDOS);

  return { port, databaseUrl, origenesPermitidos };
}
