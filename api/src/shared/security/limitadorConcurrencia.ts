import { AppError } from '../errors/AppError.js';

/** Límites de un limitador de concurrencia. */
export interface OpcionesLimitador {
  /** Operaciones que pueden ejecutarse a la vez (al menos 1). */
  readonly maximoActivas: number;
  /** Operaciones que pueden esperar turno (0 o más). Al superarlo, se rechaza con `SERVICE_BUSY`. */
  readonly maximoEnCola: number;
}

/** Semáforo en memoria con una cola acotada, sin temporizadores ni dependencias. */
export interface LimitadorConcurrencia {
  /**
   * Ejecuta la tarea cuando hay un lugar libre. Si no lo hay y la cola está llena, rechaza con
   * `AppError('SERVICE_BUSY')` sin ejecutarla. El lugar se libera siempre, falle o no la tarea.
   */
  ejecutar<T>(tarea: () => Promise<T>): Promise<T>;
  /** Operaciones en ejecución. */
  readonly activas: number;
  /** Operaciones esperando turno. */
  readonly enCola: number;
}

function validarEntero(valor: number, minimo: number, nombre: string): void {
  if (!Number.isSafeInteger(valor) || valor < minimo) {
    throw new RangeError(`${nombre} debe ser un entero mayor o igual a ${minimo}.`);
  }
}

export function crearLimitadorConcurrencia(opciones: OpcionesLimitador): LimitadorConcurrencia {
  validarEntero(opciones.maximoActivas, 1, 'maximoActivas');
  validarEntero(opciones.maximoEnCola, 0, 'maximoEnCola');

  let activas = 0;
  const cola: (() => void)[] = [];

  /** Cede el lugar a la siguiente operación en espera o, si no hay ninguna, lo libera. */
  function liberar(): void {
    const siguiente = cola.shift();

    if (siguiente === undefined) {
      activas -= 1;
    } else {
      siguiente();
    }
  }

  async function ocupar(): Promise<void> {
    if (activas < opciones.maximoActivas) {
      activas += 1;
      return;
    }

    if (cola.length >= opciones.maximoEnCola) {
      throw new AppError('SERVICE_BUSY');
    }

    // El lugar se transfiere desde `liberar`, sin pasar por `activas`: nadie puede adelantarse.
    await new Promise<void>((resolve) => {
      cola.push(resolve);
    });
  }

  return {
    async ejecutar<T>(tarea: () => Promise<T>): Promise<T> {
      await ocupar();

      try {
        return await tarea();
      } finally {
        liberar();
      }
    },
    get activas() {
      return activas;
    },
    get enCola() {
      return cola.length;
    },
  };
}
