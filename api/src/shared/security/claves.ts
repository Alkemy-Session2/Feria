import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { AppError } from '../errors/AppError.js';
import { crearLimitadorConcurrencia, type LimitadorConcurrencia } from './limitadorConcurrencia.js';

/*
 * Hash y verificación de contraseñas con scrypt (D-09, docs/mvp/diseno-autenticacion.md, sección 3).
 * Las contraseñas nunca se registran, devuelven ni modifican: no se recortan ni se normalizan.
 */

/** Parámetros de costo de scrypt. */
export interface ParametrosScrypt {
  readonly N: number;
  readonly r: number;
  readonly p: number;
}

/** Parámetros aprobados para producción (D-09): unos 128 MiB y 330 ms por hash en la máquina de desarrollo. */
export const PARAMETROS_SCRYPT: ParametrosScrypt = Object.freeze({ N: 2 ** 17, r: 8, p: 1 });

/**
 * Parámetros reducidos, solo para pruebas automatizadas. Únicamente se aceptan si `NODE_ENV` es
 * exactamente `test` al crear el servicio; un hash generado con ellos nunca verifica con los de producción.
 */
export const PARAMETROS_SCRYPT_PRUEBAS: ParametrosScrypt = Object.freeze({ N: 2 ** 10, r: 8, p: 1 });

/** Límite de memoria de scrypt: 129 MiB. `N = 2^17` y `r = 8` necesitan 134 220 800 bytes. */
export const MAXMEM_SCRYPT = 129 * 1024 * 1024;

export const LONGITUD_SAL = 16;
export const LONGITUD_HASH = 64;
export const LONGITUD_MINIMA_CLAVE = 12;
export const LONGITUD_MAXIMA_CLAVE = 128;

/** Límites aprobados de operaciones de scrypt simultáneas y en espera. */
export const LIMITES_SCRYPT = Object.freeze({ maximoActivas: 2, maximoEnCola: 8 });

/** `hash_almacenado_invalido`: el hash guardado no tiene el formato o los parámetros admitidos. */
export type ResultadoVerificacion = 'valida' | 'invalida' | 'hash_almacenado_invalido';

export interface ServicioClaves {
  /** Devuelve `scrypt$<N>$<r>$<p>$<sal base64url>$<hash base64url>`. Rechaza contraseñas fuera de la política. */
  hashear(clave: string): Promise<string>;
  /** Compara la contraseña con un hash almacenado, en tiempo constante. */
  verificar(clave: string, hashAlmacenado: string): Promise<ResultadoVerificacion>;
  /**
   * Hace el mismo trabajo que una verificación, contra un hash ficticio, y siempre responde
   * `invalida`. Para iniciar sesión con un correo inexistente sin revelarlo por el tiempo de respuesta.
   */
  verificarSinUsuario(clave: string): Promise<'invalida'>;
}

export interface OpcionesServicioClaves {
  /**
   * Limitador de todas las operaciones de scrypt. La composición debe crear uno solo y pasarlo a
   * todo servicio que calcule hashes, para que el límite sea global. Por defecto, uno nuevo con `LIMITES_SCRYPT`.
   */
  readonly limitador?: LimitadorConcurrencia;
  /** `pruebas` usa `PARAMETROS_SCRYPT_PRUEBAS` y exige `NODE_ENV=test`. Por defecto, `produccion`. */
  readonly parametros?: 'produccion' | 'pruebas';
}

const BASE64URL = /^[A-Za-z0-9_-]+$/;
const LONGITUD_SAL_CODIFICADA = Math.ceil((LONGITUD_SAL * 4) / 3);
const LONGITUD_HASH_CODIFICADA = Math.ceil((LONGITUD_HASH * 4) / 3);
const SUSTITUTO_SOLITARIO = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const MENSAJE_CLAVE = `La contraseña debe tener entre ${LONGITUD_MINIMA_CLAVE} y ${LONGITUD_MAXIMA_CLAVE} caracteres válidos.`;

/**
 * Indica si la contraseña cumple la política (D-09): de 12 a 128 caracteres, contados como puntos de
 * código, y sin sustitutos UTF-16 solitarios, que UTF-8 reemplazaría en silencio.
 */
export function esClaveAceptable(clave: unknown): clave is string {
  if (typeof clave !== 'string' || SUSTITUTO_SOLITARIO.test(clave)) {
    return false;
  }

  const longitud = [...clave].length;
  return longitud >= LONGITUD_MINIMA_CLAVE && longitud <= LONGITUD_MAXIMA_CLAVE;
}

/** Decodifica base64url solo si es la codificación canónica de exactamente `bytes` bytes. */
function decodificar(texto: string, bytes: number): Buffer | undefined {
  if (!BASE64URL.test(texto)) {
    return undefined;
  }

  const buffer = Buffer.from(texto, 'base64url');
  return buffer.length === bytes && buffer.toString('base64url') === texto ? buffer : undefined;
}

function derivar(clave: string, sal: Buffer, parametros: ParametrosScrypt): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      Buffer.from(clave, 'utf8'),
      sal,
      LONGITUD_HASH,
      { N: parametros.N, r: parametros.r, p: parametros.p, maxmem: MAXMEM_SCRYPT },
      (error, claveDerivada) => {
        if (error === null) {
          resolve(claveDerivada);
        } else {
          reject(error);
        }
      },
    );
  });
}

function elegirParametros(opciones: OpcionesServicioClaves): ParametrosScrypt {
  if (opciones.parametros === undefined || opciones.parametros === 'produccion') {
    return PARAMETROS_SCRYPT;
  }

  // Se lee del proceso y no de una opción, para que ningún llamador pueda declarar otro entorno.
  // Sin `NODE_ENV`, o con cualquier valor distinto de `test`, se rechazan.
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Los parámetros reducidos de scrypt solo se admiten con NODE_ENV=test.');
  }

  return PARAMETROS_SCRYPT_PRUEBAS;
}

export function crearServicioClaves(opciones: OpcionesServicioClaves = {}): ServicioClaves {
  const parametros = elegirParametros(opciones);
  const limitador = opciones.limitador ?? crearLimitadorConcurrencia(LIMITES_SCRYPT);
  // Prefijo exacto: solo se aceptan hashes con los parámetros de este servicio, así ningún valor
  // almacenado puede pedir más memoria o CPU.
  const prefijo = `scrypt$${parametros.N}$${parametros.r}$${parametros.p}$`;
  const longitudFormato = prefijo.length + LONGITUD_SAL_CODIFICADA + 1 + LONGITUD_HASH_CODIFICADA;
  // Hash ficticio: valores aleatorios que no corresponden a ninguna contraseña.
  const salFicticia = randomBytes(LONGITUD_SAL);
  const hashFicticio = randomBytes(LONGITUD_HASH);

  function leerHash(hashAlmacenado: string): { sal: Buffer; hash: Buffer } | undefined {
    if (typeof hashAlmacenado !== 'string'
      || hashAlmacenado.length !== longitudFormato
      || !hashAlmacenado.startsWith(prefijo)) {
      return undefined;
    }

    const [salCodificada = '', hashCodificado = ''] = hashAlmacenado.slice(prefijo.length).split('$');
    const sal = decodificar(salCodificada, LONGITUD_SAL);
    const hash = decodificar(hashCodificado, LONGITUD_HASH);
    return sal === undefined || hash === undefined ? undefined : { sal, hash };
  }

  async function coincide(clave: string, sal: Buffer, esperado: Buffer): Promise<boolean> {
    const obtenido = await limitador.ejecutar(() => derivar(clave, sal, parametros));
    return timingSafeEqual(obtenido, esperado);
  }

  async function verificarSinUsuario(clave: string): Promise<'invalida'> {
    if (esClaveAceptable(clave)) {
      await coincide(clave, salFicticia, hashFicticio);
    }

    return 'invalida';
  }

  return {
    async hashear(clave) {
      if (!esClaveAceptable(clave)) {
        throw new AppError('VALIDATION_ERROR', { details: [{ field: 'clave', message: MENSAJE_CLAVE }] });
      }

      const sal = randomBytes(LONGITUD_SAL);
      const hash = await limitador.ejecutar(() => derivar(clave, sal, parametros));
      return `${prefijo}${sal.toString('base64url')}$${hash.toString('base64url')}`;
    },

    async verificar(clave, hashAlmacenado) {
      // Una contraseña fuera de la política no puede coincidir con ningún hash creado por `hashear`.
      if (!esClaveAceptable(clave)) {
        return 'invalida';
      }

      const leido = leerHash(hashAlmacenado);

      if (leido === undefined) {
        await verificarSinUsuario(clave);
        return 'hash_almacenado_invalido';
      }

      return await coincide(clave, leido.sal, leido.hash) ? 'valida' : 'invalida';
    },

    verificarSinUsuario,
  };
}
