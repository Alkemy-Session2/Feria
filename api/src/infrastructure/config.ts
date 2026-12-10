/** Configuración de la API, leída de las variables de entorno. */
export interface Config {
  readonly port: number;
  /** Cadena de conexión a PostgreSQL. Contiene credenciales: nunca se registra. */
  readonly databaseUrl: string;
}

const ESQUEMA_POSTGRES = /^postgres(?:ql)?:\/\//;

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

  return { port, databaseUrl };
}
