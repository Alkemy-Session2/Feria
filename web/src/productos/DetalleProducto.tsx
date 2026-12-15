import { useState } from 'react';
import { total } from '../carrito/carrito';
import {
  ETIQUETAS_RUBRO,
  type Pagina,
  type ProductoDetalle,
  type Publico,
} from '../shared/model';
import { Consulta } from '../shared/ui';
import { pesos } from '../shared/valores';
import { ImagenProducto, LogoCooperativa } from './ImagenProducto';

function FichaDetalle({
  producto,
  sumar,
}: {
  producto: ProductoDetalle;
  sumar: (p: Publico, cantidad: number) => boolean;
}) {
  const [cantidad, setCantidad] = useState(1);
  const [aviso, setAviso] = useState('');

  return <>
    <p className="volverCatalogo"><a href="#/">← Volver al catálogo</a></p>
    <article className="caja detalleProducto">
      <div className="detalleMedia">
        <ImagenProducto nombre={producto.nombre} imagenUrl={producto.imagenUrl}/>
        {producto.descuentoPb > 0 && <b className="oferta">−{producto.descuentoPb / 100}%</b>}
      </div>
      <div className="detalleInfo">
        <div className="detalleEtiquetas">
          <a className="coopChip" href={'#/catalogo/' + producto.cooperativa.id}>
            <LogoCooperativa nombre={producto.cooperativa.nombre} logoUrl={producto.cooperativa.logoUrl}/>
            {producto.cooperativa.nombre}
          </a>
          <span className="etiquetaRubro">{ETIQUETAS_RUBRO[producto.rubro ?? 'otros']}</span>
        </div>
        <h2>{producto.nombre}</h2>
        <p className="unidadProducto">Presentación: {producto.unidad ?? 'unidad'}</p>
        <div className="detallePrecio">
          <span className="precio">{pesos(total([{ ...producto, cantidad: 1 }]))}</span>
          {producto.descuentoPb > 0 && <del>{pesos(producto.precioCentavos)}</del>}
          <span className={producto.disponible ? 'activo' : 'inactivo'}>
            {producto.disponible ? 'Disponible' : 'Agotado'}
          </span>
        </div>
        <div className="detalleCompra">
          <div className="contador">
            <button
              type="button"
              aria-label="Disminuir cantidad"
              disabled={!producto.disponible || cantidad <= 1}
              onClick={() => setCantidad((actual) => Math.max(1, actual - 1))}
            >
              −
            </button>
            <span aria-live="polite">{cantidad}</span>
            <button
              type="button"
              aria-label="Aumentar cantidad"
              disabled={!producto.disponible || cantidad >= 1_000_000_000}
              onClick={() => setCantidad((actual) => actual + 1)}
            >
              ＋
            </button>
          </div>
          <button
            type="button"
            disabled={!producto.disponible}
            onClick={() => {
              if (sumar(producto, cantidad)) {
                setAviso(`${cantidad} × ${producto.nombre} en el carrito`);
              }
            }}
          >
            {producto.disponible ? 'Agregar al carrito' : 'Agotado'}
          </button>
        </div>
        <section className="detalleDescripcion">
          <h3>Descripción</h3>
          <p>{producto.descripcion || 'Sin descripción adicional.'}</p>
        </section>
      </div>
    </article>

    <Consulta<Pagina<Publico>> ruta={`/productos?cooperativaId=${producto.cooperativaId}&limite=5`}>
      {({ data }) => {
        const relacionados = data.filter((item) => item.id !== producto.id).slice(0, 4);
        if (relacionados.length === 0) return null;
        return <section className="relacionados">
          <h3>Más productos de {producto.cooperativa.nombre}</h3>
          <div className="grilla relacionadosGrilla">
            {relacionados.map((item) => (
              <article className="tarjeta" key={item.id}>
                <a className="enlaceTarjeta" href={'#/producto/' + item.id} aria-label={`Ver ${item.nombre}`}>
                  <ImagenProducto nombre={item.nombre} imagenUrl={item.imagenUrl}/>
                </a>
                <div className="contenido">
                  <h4><a className="tituloProducto" href={'#/producto/' + item.id}>{item.nombre}</a></h4>
                  <p className="metaProducto">{ETIQUETAS_RUBRO[item.rubro ?? 'otros']} · {item.unidad ?? 'unidad'}</p>
                  <div className="compra">
                    <div className="precio">{pesos(total([{ ...item, cantidad: 1 }]))}</div>
                    <a className="botonSecundario enlaceDetalle" href={'#/producto/' + item.id}>Ver detalle</a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>;
      }}
    </Consulta>

    {aviso && <aside role="status"><span>{aviso}</span> · <a href="#/carrito">Ver carrito</a>
      <button aria-label="Cerrar aviso" onClick={() => setAviso('')}>×</button></aside>}
  </>;
}

export function DetalleProducto({
  id,
  sumar,
}: {
  id: string;
  sumar: (p: Publico, cantidad: number) => boolean;
}) {
  return <Consulta<{ data: ProductoDetalle }> ruta={`/productos/${encodeURIComponent(id)}`}>
    {({ data }) => <FichaDetalle key={data.id} producto={data} sumar={sumar}/>}
  </Consulta>;
}
