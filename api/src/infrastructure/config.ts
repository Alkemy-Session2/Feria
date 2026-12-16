/** Configuración de Cloudinary para subida de imágenes desde la API. */
export interface CloudinaryConfig {
  readonly cloudName: string;
  readonly apiKey: string;
  readonly apiSecret: string;
}

/** Configuración de Mercado Pago (Checkout Pro) leída de las variables de entorno. */
export interface MercadoPagoConfig {
  readonly accessToken: string;
  readonly webhookSecret: string | null;
  readonly urlRetornoBase: string;
  readonly modoSandbox: boolean;
}

/** Configuración de la API, leída de las variables de entorno. */
export interface Config {
  readonly port: number;
  /** Cadena de conexión a PostgreSQL. Contiene credenciales: nunca se registra. */
  readonly databaseUrl: string;
  /** Orígenes que `origenPermitido` acepta en el encabezado `Origin` (D-11). */
  readonly origenesPermitidos: readonly string[];
  /** `Secure` en la cookie de sesión (D-04). Solo puede ser `false` con `NODE_ENV=development`. */
  readonly sesionCookieSegura: boolean;
  /** Límites de peticiones por origen de conexión (D-08 y D-15). */
  readonly limitesPeticiones: {
    readonly sesion: LimitePeticiones;
    readonly registro: LimitePeticiones;
    readonly pedidos: LimitePeticiones;
    readonly imagenes: LimitePeticiones;
    readonly pagos: LimitePeticiones;
  };
  /** Credenciales de Cloudinary, o `null` cuando ninguna está definida. */
  readonly cloudinary: CloudinaryConfig | null;
  /** Credenciales de Mercado Pago, o `null` cuando ninguna está definida. */
  readonly mercadoPago: MercadoPagoConfig | null;
}

/** Límite de un limitador de peticiones, tal como se configura. */
export interface LimitePeticiones {
  /** Peticiones por ventana: de 1 a 100, por defecto 20. */
  readonly maximo: number;
  /** Ventana en minutos: de 1 a 60, por defecto 15. */
  readonly ventanaMinutos: number;
  /** Claves guardadas como máximo: de 1 a 10 000, por defecto 10 000. */
  readonly capacidad: number;
}

interface RangoEntero {
  readonly minimo: number;
  readonly maximo: number;
  readonly predeterminado: number;
}

/** Rangos aprobados. Un valor fuera de rango impide arrancar, para no desactivar la protección. */
export const RANGOS_LIMITE_PETICIONES = Object.freeze({
  maximo: Object.freeze({ minimo: 1, maximo: 100, predeterminado: 20 }),
  ventanaMinutos: Object.freeze({ minimo: 1, maximo: 60, predeterminado: 15 }),
  capacidad: Object.freeze({ minimo: 1, maximo: 10_000, predeterminado: 10_000 }),
} satisfies Record<keyof LimitePeticiones, RangoEntero>);

/** Entero decimal escrito tal cual: sin signo, espacios, decimales, exponentes ni ceros a la izquierda. */
const ENTERO_DECIMAL = /^(?:0|[1-9][0-9]*)$/;

/**
 * Lee un entero en rango. Sin la variable, usa el predeterminado; con un valor vacío, no numérico,
 * decimal o fuera de rango, falla. El mensaje nombra la variable y el rango, nunca el valor.
 */
function leerEnteroEnRango(env: NodeJS.ProcessEnv, nombre: string, rango: RangoEntero): number {
  const valor = env[nombre];

  if (valor === undefined) {
    return rango.predeterminado;
  }

  const numero = ENTERO_DECIMAL.test(valor) ? Number(valor) : Number.NaN;

  if (!Number.isSafeInteger(numero) || numero < rango.minimo || numero > rango.maximo) {
    throw new Error(`${nombre} debe ser un entero entre ${rango.minimo} y ${rango.maximo}.`);
  }

  return numero;
}

/** Lee `LIMITE_<prefijo>_MAXIMO`, `_VENTANA_MINUTOS` y `_CAPACIDAD`. */
export function leerLimitePeticiones(env: NodeJS.ProcessEnv, prefijo: 'SESION' | 'REGISTRO' | 'PEDIDOS' | 'IMAGENES' | 'PAGOS'): LimitePeticiones {
  return {
    maximo: leerEnteroEnRango(env, `LIMITE_${prefijo}_MAXIMO`, RANGOS_LIMITE_PETICIONES.maximo),
    ventanaMinutos: leerEnteroEnRango(env, `LIMITE_${prefijo}_VENTANA_MINUTOS`, RANGOS_LIMITE_PETICIONES.ventanaMinutos),
    capacidad: leerEnteroEnRango(env, `LIMITE_${prefijo}_CAPACIDAD`, RANGOS_LIMITE_PETICIONES.capacidad),
  };
}

const ESQUEMA_POSTGRES = /^postgres(?:ql)?:\/\//;

/**
 * `SESION_COOKIE_SEGURA` (D-04): `true` por defecto; solo admite `true` o `false`, y `false` solo con
 * `NODE_ENV` exactamente `development`. Cualquier otro caso impide arrancar, sin mostrar valores.
 */
export function leerSesionCookieSegura(env: NodeJS.ProcessEnv): boolean {
  const valor = env.SESION_COOKIE_SEGURA;

  if (valor === undefined || valor === 'true') {
    return true;
  }

  if (valor !== 'false') {
    throw new Error('SESION_COOKIE_SEGURA debe ser true o false.');
  }

  if (env.NODE_ENV !== 'development') {
    throw new Error('SESION_COOKIE_SEGURA=false solo se admite con NODE_ENV=development.');
  }

  return false;
}

/** Orígenes de la web en desarrollo (Vite) y referencia interactiva local (API). Cambiar esta lista requiere autorización. */
export const ORIGENES_PERMITIDOS_PREDETERMINADOS: readonly string[] = Object.freeze([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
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
 * Lee las variables de Cloudinary. Si todas faltan devuelve `null` (subida deshabilitada); si
 * falta solo alguna o contiene un valor vacío, falla nombrando la variable sin mostrar su valor.
 */
export function leerCloudinaryConfig(env: NodeJS.ProcessEnv): CloudinaryConfig | null {
  const nombres = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'] as const;
  const presentes = nombres.filter((nombre) => env[nombre] !== undefined);

  if (presentes.length === 0) {
    return null;
  }

  for (const nombre of nombres) {
    const valor = env[nombre];

    if (valor === undefined || valor.trim() === '') {
      throw new Error(`${nombre} es obligatoria y no puede estar vacía cuando se configura Cloudinary.`);
    }
  }

  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME!.trim(),
    apiKey: env.CLOUDINARY_API_KEY!.trim(),
    apiSecret: env.CLOUDINARY_API_SECRET!.trim(),
  };
}

/**
 * Lee las variables de Mercado Pago. Si ninguna está definida devuelve `null` (pasarela deshabilitada);
 * si falta `MP_ACCESS_TOKEN` o alguna tiene un valor inválido, falla nombrando la variable sin mostrar su valor.
 */
export function leerMercadoPagoConfig(env: NodeJS.ProcessEnv): MercadoPagoConfig | null {
  const nombres = ['MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET', 'MP_URL_RETORNO_BASE', 'MP_MODO_SANDBOX'] as const;
  const presentes = nombres.filter((nombre) => env[nombre] !== undefined);

  if (presentes.length === 0) {
    return null;
  }

  const accessToken = env.MP_ACCESS_TOKEN;

  if (accessToken === undefined || accessToken.trim() === '') {
    throw new Error('MP_ACCESS_TOKEN es obligatoria y no puede estar vacía cuando se configura Mercado Pago.');
  }

  let webhookSecret: string | null = null;

  if (env.MP_WEBHOOK_SECRET !== undefined) {
    if (env.MP_WEBHOOK_SECRET.trim() === '') {
      throw new Error('MP_WEBHOOK_SECRET no puede estar vacía si se define.');
    }
    webhookSecret = env.MP_WEBHOOK_SECRET.trim();
  }

  const urlRetornoBase = env.MP_URL_RETORNO_BASE ?? 'http://127.0.0.1:5173';

  if (motivoDeOrigenInvalido(urlRetornoBase) !== undefined) {
    throw new Error('MP_URL_RETORNO_BASE debe ser un origen http o https canónico.');
  }

  let modoSandbox = false;

  if (env.MP_MODO_SANDBOX !== undefined) {
    if (env.MP_MODO_SANDBOX === 'true') {
      modoSandbox = true;
    } else if (env.MP_MODO_SANDBOX !== 'false') {
      throw new Error('MP_MODO_SANDBOX debe ser true o false.');
    }
  }

  return {
    accessToken: accessToken.trim(),
    webhookSecret,
    urlRetornoBase,
    modoSandbox,
  };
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
  const sesionCookieSegura = leerSesionCookieSegura(env);
  const limitesPeticiones = {
    sesion: leerLimitePeticiones(env, 'SESION'),
    registro: leerLimitePeticiones(env, 'REGISTRO'),
    pedidos: leerLimitePeticiones(env, 'PEDIDOS'),
    imagenes: leerLimitePeticiones(env, 'IMAGENES'),
    pagos: leerLimitePeticiones(env, 'PAGOS'),
  };
  const cloudinary = leerCloudinaryConfig(env);
  const mercadoPago = leerMercadoPagoConfig(env);

  return { port, databaseUrl, origenesPermitidos, sesionCookieSegura, limitesPeticiones, cloudinary, mercadoPago };
}
