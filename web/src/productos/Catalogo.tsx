import { useState } from 'react';
import { total } from '../carrito/carrito';
import paisaje from '../paisaje.svg';
import { Icono } from '../shared/Icono';
import {
  type Cooperativa,
  ETIQUETAS_RUBRO,
  type Pagina,
  type Publico,
  RUBROS_PRODUCTO,
  type RubroProducto,
} from '../shared/model';
import { Consulta, Paginador } from '../shared/ui';
import { pesos } from '../shared/valores';
import { ImagenProducto, LogoCooperativa } from './ImagenProducto';

function CatalogoContenido({
  filtro,
  sumar,
}: {
  filtro: string;
  sumar: (p: Publico) => boolean;
}) {
  const [desde, ir] = useState(0);
  const [rubro, elegirRubro] = useState<RubroProducto | ''>('');
  const [aviso, avisar] = useState('');
  const params = new URLSearchParams({ limite: '12', desplazamiento: String(desde) });
  if (filtro) params.set('cooperativaId', filtro);
  if (rubro) params.set('rubro', rubro);

  return <Consulta<{ data: Cooperativa[] }> ruta="/cooperativas">{({ data: grupos }) => {
    const coopActiva = filtro ? grupos.find(c => c.id === filtro) : undefined;
    return <>
      {coopActiva && <div className="caja coopCabecera">
        <LogoCooperativa nombre={coopActiva.nombre} logoUrl={coopActiva.logoUrl}/>
        <div className="coopCabeceraTexto">
          <h3>{coopActiva.nombre}</h3>
          <p>Productos disponibles de esta cooperativa</p>
        </div>
        <a className="botonSecundario coopVerTodas" href="#/">Ver todas</a>
      </div>}
      <div className="catalogo">
        <section className="filtros caja">
          <h2><Icono tipo="filtro"/>Filtros</h2>
          <label htmlFor="filtro-cooperativa">Cooperativa
            <select id="filtro-cooperativa" aria-label="Cooperativa" value={filtro} onChange={e => {
              location.hash = e.target.value ? '/catalogo/' + e.target.value : '/';
            }}>
              <option value="">Todas las cooperativas</option>
              {grupos.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </label>
          <label htmlFor="filtro-rubro">Rubro
            <select id="filtro-rubro" aria-label="Rubro" value={rubro} onChange={e => {
              elegirRubro(e.target.value as RubroProducto | '');
              ir(0);
            }}>
              <option value="">Todos los rubros</option>
              {RUBROS_PRODUCTO.map(r => <option key={r} value={r}>{ETIQUETAS_RUBRO[r]}</option>)}
            </select>
          </label>
          {(filtro || rubro) && (
            <button
              type="button"
              className="simple limpiarFiltros"
              onClick={() => {
                elegirRubro('');
                ir(0);
                if (filtro) location.hash = '/';
              }}
            >
              Limpiar filtros
            </button>
          )}
        </section>
        <div><Consulta<Pagina<Publico>> ruta={'/productos?' + params}>{({ data, paginacion }) => <>
          {!data.length && <div className="caja estadoVacio"><p>No hay productos en esta selección.</p></div>}
          <div className="grilla">{data.map(p => <article className="tarjeta" key={p.id}>
            <a className="enlaceTarjeta" href={'#/producto/' + p.id} aria-label={`Ver ${p.nombre}`}>
              <ImagenProducto nombre={p.nombre} imagenUrl={p.imagenUrl}/>
            </a>
            {p.descuentoPb > 0 && <b className="oferta">−{p.descuentoPb / 100}%</b>}
            <div className="contenido">
              <small><a href={'#/catalogo/' + p.cooperativaId}>{grupos.find(c => c.id === p.cooperativaId)?.nombre}</a></small>
              <h3><a className="tituloProducto" href={'#/producto/' + p.id}>{p.nombre}</a></h3>
              <p className="metaProducto">{ETIQUETAS_RUBRO[p.rubro ?? 'otros']} · {p.unidad ?? 'unidad'}</p>
              <div className="compra">
                <div className="precio">{pesos(total([{ ...p, cantidad: 1 }]))} {p.descuentoPb > 0 && <del>{pesos(p.precioCentavos)}</del>}</div>
                <button disabled={!p.disponible} onClick={() => {
                  if (sumar(p)) avisar(p.nombre + ' en el carrito');
                }}>{p.disponible ? '＋ Agregar al carrito' : 'Agotado'}</button>
              </div>
            </div>
          </article>)}</div>
          <Paginador pagina={paginacion} ir={n => { ir(n); window.scrollTo(0, 0); }}/>
          {aviso && <aside role="status"><span>{aviso}</span> · <a href="#/carrito">Ver carrito</a>
            <button aria-label="Cerrar aviso" onClick={() => avisar('')}>×</button></aside>}
        </>}</Consulta></div>
      </div>
    </>;
  }}</Consulta>;
}

export function Catalogo({ filtro, sumar }: { filtro: string; sumar: (p: Publico) => boolean }) {
  return <>
    <section className="heroFeria">
      <div className="heroTexto">
        <span className="heroEtiqueta">Directo de productores</span>
        <h1>Feria Andina</h1>
        <p>Catálogo de productos de cooperativas locales</p>
        <div className="heroSellos" aria-label="Valores de la feria">
          <span>Producción regional</span>
          <span>Trato directo</span>
          <span>Precios transparentes</span>
        </div>
      </div>
      <div className="heroArte" aria-hidden="true">
        <img src={paisaje} alt=""/>
      </div>
    </section>
    <CatalogoContenido key={filtro} filtro={filtro} sumar={sumar}/>
  </>;
}
