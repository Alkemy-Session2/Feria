const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT debe ser un entero entre 1 y 65535.');
}

/*
 * Punto de composición. `createApp` necesita una implementación de `PedidosRepository`, que llega
 * con la persistencia en PostgreSQL. Hasta entonces el servidor no se inicia: no se simulan pedidos.
 */
throw new Error('La API no puede iniciarse: la persistencia de pedidos todavía no está implementada.');
