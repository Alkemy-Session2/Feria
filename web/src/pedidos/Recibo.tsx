import type { Pedido } from '../shared/model';
import { pesos } from '../shared/valores';
import { total } from '../carrito/carrito';
import { etiquetaPago } from './pago';

export function Recibo({ pedido }: { pedido: Pedido }) {
  return <>
    <div className="fila"><strong>Pedido {pedido.id}</strong>
      <div className="etiquetasPedido">
        <span className={pedido.estado}>{pedido.estado}</span>
        <span className={'pago ' + pedido.estadoPago}>{etiquetaPago(pedido.medioPago, pedido.estadoPago)}</span>
      </div>
    </div>
    <p>{new Date(pedido.creadoEn).toLocaleString('es-AR')}</p>
    {pedido.lineas.map(l => <div className="fila linea" key={l.productoId}>
      <div><strong>{l.nombreProducto}</strong>
        <p>{l.cantidad} × {pesos(l.precioUnitarioCentavos)} · Descuento {l.descuentoPb / 100}%</p>
      </div>
      {pesos(total([{ ...l, precioCentavos: l.precioUnitarioCentavos }]))}
    </div>)}
    <h3>Total {pesos(pedido.totalCentavos)}</h3>
  </>;
}
