import { Icono } from '../shared/Icono';
import { useState } from 'react';
import type { Publico, Cooperativa, Pagina } from '../shared/model';
import { Consulta, Paginador } from '../shared/ui';
import { pesos } from '../shared/valores';
import { total } from '../carrito/carrito';
import { Ilustracion } from './Ilustracion';

export function Catalogo({ filtro, sumar }: { filtro: string; sumar: (p: Publico) => boolean }) {
  const [desde, ir] = useState(0);
  const [aviso, avisar] = useState('');
  const params = new URLSearchParams({ limite: '12', desplazamiento: String(desde) });
  if (filtro) params.set('cooperativaId', filtro);
  return <>
    <section className="introduccion">
      <h1>Feria Andina</h1>
      <p>Catálogo de productos de cooperativas locales</p>
    </section>
    <Consulta<{ data: Cooperativa[] }> ruta="/cooperativas">{({ data: grupos }) => <div className="catalogo">
      <section className="filtros caja"><h2><Icono tipo="filtro"/>Cooperativa</h2>
        <select aria-label="Cooperativa" value={filtro} onChange={e => {
          location.hash = e.target.value ? '/catalogo/' + e.target.value : '/';
        }}>
          <option value="">Todas las cooperativas</option>
          {grupos.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </section>
      <div><Consulta<Pagina<Publico>> ruta={'/productos?' + params}>{({ data, paginacion }) => <>
        {!data.length && <p>No hay productos en esta selección.</p>}
        <div className="grilla">{data.map(p => <article className="tarjeta" key={p.id}>
          <Ilustracion nombre={p.nombre}/>
          {p.descuentoPb > 0 && <b className="oferta">−{p.descuentoPb / 100}%</b>}
          <div className="contenido">
            <small><a href={'#/catalogo/' + p.cooperativaId}>{grupos.find(c => c.id === p.cooperativaId)?.nombre}</a></small>
            <h3>{p.nombre}</h3>
            <div className="compra">
              <div className="precio">{pesos(total([{ ...p, cantidad: 1 }]))} {p.descuentoPb > 0 && <del>{pesos(p.precioCentavos)}</del>}</div>
              <button disabled={!p.disponible} onClick={() => {
                if (sumar(p)) avisar(p.nombre + ' en el carrito');
              }}>{p.disponible ? '＋ Agregar al carrito' : 'Agotado'}</button>
            </div>
          </div>
        </article>)}</div>
        <Paginador pagina={paginacion} ir={n => { ir(n); window.scrollTo(0, 0); }}/>
        {aviso && <aside role="status">{aviso} · <a href="#/carrito">Ver carrito</a>
          <button aria-label="Cerrar aviso" onClick={() => avisar('')}>×</button></aside>}
      </>}</Consulta></div>
    </div>}</Consulta>
  </>;
}
