function sinUso(): never {
  throw new Error('La prueba no usa esta operación del repositorio.');
}

export const gestionSinUso = {
  crear: sinUso,
  editar: sinUso,
  listarPropios: sinUso,
  listarCooperativas: sinUso,
  verificarCooperativaActiva: sinUso,
  actualizarLogo: sinUso,
  buscarCatalogoPorId: sinUso,
};

export const adminSinUso = {
  listarCooperativas: sinUso,
  obtenerDashboard: sinUso,
  crearCooperativa: sinUso,
  editarCooperativa: sinUso,
  crearUsuarioCooperativa: sinUso,
  crearRestablecimiento: sinUso,
};

export const pedidosSinUso = {
  crear: sinUso,
  listar: sinUso,
  listarDelComprador: sinUso,
  buscarDelComprador: sinUso,
  buscarPorId: sinUso,
  buscarPorIdComprador: sinUso,
  buscarPorIdSinFiltro: sinUso,
  registrarPreferenciaPago: sinUso,
  aplicarResultadoPago: sinUso,
  actualizarEstado: sinUso,
  cancelar: sinUso,
};

export const pasarelaPagosSinUso = {
  crearPreferencia: sinUso,
  consultarPago: sinUso,
  verificarFirmaWebhook: sinUso,
};
