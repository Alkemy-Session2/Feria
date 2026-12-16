import { useState } from 'react';
import { api } from '../shared/api';
import { acciones, type Detalle, type Estado, type Pagina, type Resumen } from '../shared/model';
import { Consulta, Paginador } from '../shared/ui';
import { useAccion } from '../shared/useAccion';
import { pesos } from '../shared/valores';
import { Recibo } from './Recibo';
import { etiquetaPago } from './pago';

export function Pedidos() {
  const [estado, elegir] = useState('');
  const [desde, ir] = useState(0);
  const params = new URLSearchParams({ limite: '12', desplazamiento: String(desde) });
  if (estado) params.set('estado', estado);
  return <>
    <div className="fila"><h2>Pedidos</h2>
      <select aria-label="Estado" value={estado} onChange={e => { elegir(e.target.value); ir(0); }}>
        <option value="">Todos los estados</option>
        {Object.keys(acciones).map(s => <option key={s}>{s}</option>)}
      </select>
    </div>
    <Consulta<Pagina<Resumen>> ruta={'/pedidos?' + params}>{({ data, paginacion }) => <>
      {!data.length && <p>No hay pedidos para esta selección.</p>}
      {data.map(p => <a className="fila caja" href={'#/panel/pedidos/' + p.id} key={p.id}>
        <div><h3>Pedido {p.id.slice(0, 8)}</h3>{new Date(p.creadoEn).toLocaleString('es-AR')}</div>
        <div className="etiquetasPedido">
          <span className={'pago ' + p.estadoPago}>{etiquetaPago(p.medioPago, p.estadoPago)}</span>
          <span className={p.estado}>{p.estado}</span>
          <strong>{pesos(p.totalCentavos)} →</strong>
        </div>
      </a>)}
      <Paginador pagina={paginacion} ir={ir}/>
    </>}</Consulta>
  </>;
}

const etiquetas = { confirmado: 'Confirmar pedido', entregado: 'Marcar entregado', cancelado: 'Cancelar pedido' };

function Cambios({ pedido, actualizar }: { pedido: Detalle; actualizar: (texto: string) => void }) {
  const { ocupado, ejecutar, alerta } = useAccion();
  function pasar(estado: Estado) {
    if (estado === 'cancelado' && !confirm('¿Cancelar el pedido y devolver el stock? Esta acción es definitiva.')) return;
    ejecutar(async () => {
      await api('/pedidos/' + pedido.id + '/estado', 'PATCH', { estado });
      actualizar('Pedido ' + estado + '.');
    });
  }
  return <>
    <div className="fila">{acciones[pedido.estado].map(s =>
      <button className={s === 'cancelado' ? 'peligro' : ''} key={s} disabled={ocupado} onClick={() => pasar(s)}>{etiquetas[s]}</button>)}</div>
    {alerta && <>{alerta}<button onClick={() => actualizar('')}>Actualizar pedido</button></>}
  </>;
}

export function VerPedido({ id }: { id: string }) {
  const [revision, cambiar] = useState({ n: 0, aviso: '' });
  if (!/^[a-f\d-]{36}$/i.test(id)) return <p>Identificador inválido.</p>;
  return <section className="caja estrecha">
    <a href="#/panel/pedidos">← Todos los pedidos</a>
    <h2>Detalle del pedido</h2>
    {revision.aviso && <p role="status">{revision.aviso}</p>}
    <Consulta<{ data: Detalle }> key={revision.n} ruta={'/pedidos/' + id}>{({ data }) => <>
      <Recibo pedido={data}/>
      <h3>Comprador</h3>
      <p>{data.comprador.nombre} · {data.comprador.contacto}</p>
      <Cambios pedido={data} actualizar={aviso => cambiar({ n: revision.n + 1, aviso })}/>
    </>}</Consulta>
  </section>;
}
