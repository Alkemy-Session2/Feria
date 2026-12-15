/**
 * Limitador de peticiones por clave (origen de conexión), en memoria y con ventana fija (D-08, D-15).
 * No confundir con `limitadorConcurrencia`, que acota cuántas operaciones de scrypt corren a la vez.
 *
 * Limitaciones (documentadas en el diseño y el README):
 * - El estado vive en memoria: se pierde al reiniciar el proceso y no se comparte entre instancias,
 *   así que con N procesos el límite efectivo se multiplica por N.
 * - La clave es la dirección de la conexión: detrás de un proxy o NAT, varios clientes comparten
 *   contador, y un atacante con muchas direcciones reparte sus peticiones entre ellas.
 * - Con la capacidad llena, una clave nueva expulsa a la más antigua todavía vigente, que vuelve a
 *   empezar de cero. Una capacidad pequeña frente a la cantidad de clientes produce expulsiones
 *   frecuentes y reduce la efectividad del límite.
 * - No reemplaza el bloqueo por correo ni la autenticación.
 */

/** Configuración de un limitador. Todos los valores son enteros positivos. */
export interface OpcionesLimitadorPeticiones {
  /** Peticiones permitidas por clave dentro de una ventana. */
  readonly maximo: number;
  /** Duración de la ventana, en milisegundos. */
  readonly ventanaMs: number;
  /** Claves que se guardan como máximo. */
  readonly capacidad: number;
  /** Reloj inyectado, en milisegundos (por defecto `Date.now`). */
  readonly ahora?: () => number;
}

/** Resultado de registrar una petición. */
export type ResultadoLimite =
  | { readonly permitida: true }
  | { readonly permitida: false; readonly reintentarEnSegundos: number };

export interface LimitadorPeticiones {
  /** Registra una petición de la clave y dice si se permite; si no, cuántos segundos faltan. */
  consumir(clave: string): ResultadoLimite;
  /** Claves guardadas en este momento (nunca más que la capacidad). */
  readonly tamano: number;
}

/** Intervalo mínimo entre dos barridos periódicos de entradas vencidas. */
export const INTERVALO_BARRIDO_MS = 60_000;

interface Entrada {
  cantidad: number;
  /** Momento en que vence la ventana: la ventana cubre `[inicio, reinicio)`. */
  readonly reinicio: number;
}

function validarEnteroPositivo(valor: number, nombre: string): void {
  if (!Number.isSafeInteger(valor) || valor < 1) {
    throw new RangeError(`${nombre} debe ser un entero mayor o igual a 1.`);
  }
}

/**
 * Crea un limitador de ventana fija por clave. Sin temporizadores: la limpieza la disparan las
 * peticiones. El `Map` conserva el orden de inserción, que se usa para expulsar la clave más antigua.
 */
export function crearLimitadorPeticiones(opciones: OpcionesLimitadorPeticiones): LimitadorPeticiones {
  validarEnteroPositivo(opciones.maximo, 'maximo');
  validarEnteroPositivo(opciones.ventanaMs, 'ventanaMs');
  validarEnteroPositivo(opciones.capacidad, 'capacidad');

  const { maximo, ventanaMs, capacidad } = opciones;
  const ahora = opciones.ahora ?? Date.now;
  const entradas = new Map<string, Entrada>();
  let ultimoBarrido = Number.NEGATIVE_INFINITY;

  function barrerVencidas(momento: number): void {
    for (const [clave, entrada] of entradas) {
      if (entrada.reinicio <= momento) {
        entradas.delete(clave);
      }
    }

    ultimoBarrido = momento;
  }

  /** Hace lugar para una clave nueva: primero borra las vencidas y, si no alcanza, la más antigua. */
  function hacerLugar(momento: number): void {
    if (entradas.size < capacidad) {
      return;
    }

    barrerVencidas(momento);

    while (entradas.size >= capacidad) {
      const masAntigua = entradas.keys().next().value;

      if (masAntigua === undefined) {
        return;
      }

      entradas.delete(masAntigua);
    }
  }

  return {
    consumir(clave: string): ResultadoLimite {
      const momento = ahora();

      if (momento - ultimoBarrido >= INTERVALO_BARRIDO_MS) {
        barrerVencidas(momento);
      }

      const entrada = entradas.get(clave);

      if (entrada !== undefined && entrada.reinicio > momento) {
        if (entrada.cantidad < maximo) {
          entrada.cantidad += 1;
          return { permitida: true };
        }

        return { permitida: false, reintentarEnSegundos: Math.max(1, Math.ceil((entrada.reinicio - momento) / 1000)) };
      }

      // Clave nueva o con la ventana vencida: se reinicia y pasa al final del orden de inserción.
      entradas.delete(clave);
      hacerLugar(momento);
      entradas.set(clave, { cantidad: 1, reinicio: momento + ventanaMs });
      return { permitida: true };
    },

    get tamano(): number {
      return entradas.size;
    },
  };
}
