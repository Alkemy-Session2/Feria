import { useState } from 'react';
import { acciones, type DetalleComprador, type Pagina, type ResumenComprador } from '../shared/model';
import { Consulta, Paginador } from '../shared/ui';
import { pesos } from '../shared/valores';
import { Recibo } from './Recibo';

/** Pedidos creados por la cuenta de la sesión, con filtro por estado y paginación. */
export function MisPedidos() {
  const [estado, elegir] = useState('');
  const [desde, ir] = useState(0);
  const params = new URLSearchParams({ limite: '12', desplazamiento: String(desde) });
  if (estado) params.set('estado', estado);
  return <>
    <div className="fila"><h2>Mis pedidos</h2>
      <select aria-label="Estado" value={estado} onChange={e => { elegir(e.target.value); ir(0); }}>
        <option value="">Todos los estados</option>
        {Object.keys(acciones).map(s => <option key={s}>{s}</option>)}
      </select>
    </div>
    <Consulta<Pagina<ResumenComprador>> ruta={'/mis-pedidos?' + params}>{({ data, paginacion }) => <>
      {!data.length && <p>{estado ? 'No hay pedidos para esta selección.' : 'Todavía no hiciste pedidos.'} <a href="#/">Explorar catálogo</a></p>}
      {data.map(p => <a className="fila caja" href={'#/mis-pedidos/' + p.id} key={p.id}>
        <div><h3>{p.cooperativaNombre}</h3>Pedido {p.id.slice(0, 8)} · {new Date(p.creadoEn).toLocaleString('es-AR')}</div>
        <span className={p.estado}>{p.estado}</span><strong>{pesos(p.totalCentavos)} →</strong>
      </a>)}
      <Paginador pagina={paginacion} ir={ir}/>
    </>}</Consulta>
  </>;
}

/** Detalle de un pedido propio: solo lectura, el estado lo cambia la cooperativa. */
export function VerMiPedido({ id }: { id: string }) {
  if (!/^[a-f\d-]{36}$/i.test(id)) return <p>Identificador inválido.</p>;
  return <section className="caja estrecha">
    <a href="#/mis-pedidos">← Mis pedidos</a>
    <h2>Detalle del pedido</h2>
    <Consulta<{ data: DetalleComprador }> ruta={'/mis-pedidos/' + id}>{({ data }) => <>
      <p>Cooperativa: <strong>{data.cooperativaNombre}</strong></p>
      <Recibo pedido={data}/>
      <h3>Datos de contacto</h3>
      <p>{data.comprador.nombre} · {data.comprador.contacto}</p>
    </>}</Consulta>
  </section>;
}
