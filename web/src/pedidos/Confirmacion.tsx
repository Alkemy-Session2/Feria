import { useEffect, useState } from 'react';
import { api, mensaje } from '../shared/api';
import type { Pedido } from '../shared/model';
import { useAccion } from '../shared/useAccion';
import { Recibo } from './Recibo';

export function Confirmacion({
  pedidoId,
  paymentId,
  pedidoInicial,
}: {
  pedidoId: string | null;
  paymentId: string | null;
  pedidoInicial?: Pedido;
}) {
  const [pedido, setPedido] = useState<Pedido | undefined>(
    pedidoInicial && (pedidoId === null || pedidoInicial.id === pedidoId) ? pedidoInicial : undefined,
  );
  const [cargando, setCargando] = useState(pedidoId !== null);
  const [errorCarga, setErrorCarga] = useState('');
  const { ocupado, ejecutar, alerta } = useAccion();

  useEffect(() => {
    if (!pedidoId) return;
    let cancelado = false;

    async function cargar() {
      try {
        const res = paymentId
          ? await api<{ data: Pedido }>(`/pedidos/${pedidoId}/pago/sincronizar`, 'POST', { paymentId })
          : await api<{ data: Pedido }>(`/pedidos/${pedidoId}/comprobante`);
        if (cancelado) return;
        setPedido(res.data);
        setErrorCarga('');
        if (paymentId && typeof window !== 'undefined') {
          history.replaceState(null, '', '#/confirmacion/' + pedidoId);
        }
      } catch (e) {
        if (cancelado) return;
        setErrorCarga(mensaje(e));
      } finally {
        if (!cancelado) setCargando(false);
      }
    }

    void cargar();
    return () => { cancelado = true; };
  }, [pedidoId, paymentId]);

  function pagarAhora() {
    if (!pedido) return;
    ejecutar(async () => {
      const pref = await api<{ data: { preferenciaId: string; urlPago: string } }>(
        `/pedidos/${pedido.id}/pago/preferencia`,
        'POST',
      );
      location.assign(pref.data.urlPago);
    });
  }

  return <section className="estrecha caja">
    {cargando && <p role="status">Verificando el estado del pago…</p>}
    {errorCarga && <p role="alert">{errorCarga}</p>}
    {pedido ? <>
      <h2>{pedido.estadoPago === 'aprobado' ? '¡Pago aprobado y pedido confirmado!' : '¡Pedido recibido!'}</h2>
      <Recibo pedido={pedido}/>
      {pedido.medioPago === 'mercadopago' && pedido.estado === 'pendiente' && pedido.estadoPago !== 'aprobado' && (
        <div className="caja avisoPago">
          <p>
            {pedido.estadoPago === 'rechazado'
              ? 'El pago no se completó. Podés intentarlo nuevamente con Mercado Pago.'
              : 'Tu pedido quedó reservado. Completá el pago con Mercado Pago para confirmarlo automáticamente.'}
          </p>
          {alerta}
          <button type="button" className="botonPrimario" disabled={ocupado} onClick={pagarAhora}>
            {ocupado ? 'Redirigiendo…' : 'Pagar con Mercado Pago'}
          </button>
        </div>
      )}
    </> : !cargando && !errorCarga && (
      <p>El comprobante solo está disponible durante la compra.</p>
    )}
    <div className="fila">
      <a href={pedido ? '#/mis-pedidos/' + pedido.id : '#/mis-pedidos'}>Ver en Mis pedidos</a>
      <a href="#/">Volver a la feria</a>
    </div>
  </section>;
}
