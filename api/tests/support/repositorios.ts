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
  crearCooperativa: sinUso,
  editarCooperativa: sinUso,
  crearUsuarioCooperativa: sinUso,
  crearRestablecimiento: sinUso,
};
