import { Ilustracion } from '../productos/Ilustracion';
import { api } from '../shared/api';
import { useAccion } from '../shared/useAccion';
import { pesos, texto } from '../shared/valores';
import type { Pedido, Sesion } from '../shared/model';
import { cantidadValida, total, type Item } from './carrito';

export function Carrito({ items, sesion, cambiar, confirmar, bloquear }: {
  bloquear: (enviando: boolean) => void;
  items: Item[];
  sesion: Sesion | null | undefined;
  cambiar: (items: Item[]) => void;
  confirmar: (p: Pedido) => void;
}) {
  const { ejecutar, ocupado, alerta } = useAccion();
  if (!items.length) return <section className="caja"><h2>Tu carrito está vacío</h2><a href="#/">Explorar la feria →</a></section>;
  const bruto = total(items.map(i => ({ ...i, descuentoPb: 0 })));
  const neto = total(items);
  const nombreDefault = sesion ? [sesion.usuario.nombre, sesion.usuario.apellido].filter(Boolean).join(' ') : '';
  const contactoDefault = sesion ? (sesion.usuario.telefono || sesion.usuario.correo) : '';
  return <>
    <h2 className="tituloCarrito">Tu carrito</h2>
    <form onSubmit={e => {
      e.preventDefault();
      const datos = new FormData(e.currentTarget);
      bloquear(true);
      ejecutar(async () => {
        const r = await api<{ data: Pedido }>('/pedidos', 'POST', {
          cooperativaId: items[0].cooperativaId,
          comprador: { nombre: texto(String(datos.get('nombre'))), contacto: texto(String(datos.get('contacto'))) },
          lineas: items.map(({ id, cantidad }) => ({ productoId: id, cantidad })),
        });
        confirmar(r.data);
      }).finally(() => bloquear(false));
    }}>
      <fieldset disabled={ocupado} className="carrito">
        <section>
          <div className="fila"><a href={'#/catalogo/' + items[0].cooperativaId}>Seguir comprando</a>
            <button type="button" className="simple" onClick={() => cambiar([])}>Vaciar carrito</button>
          </div>
          {items.map(i => {
            function ajustar(n: number) {
              if (cantidadValida(n)) cambiar(items.map(x => x === i ? { ...i, cantidad: n } : x));
            }
            return <div className="caja articulo" key={i.id}>
              <Ilustracion nombre={i.nombre}/><div>
              <h3>{i.nombre}</h3>
              <p>{pesos(i.precioCentavos)} por unidad · Descuento {i.descuentoPb / 100}%</p></div>
              <div className="fila">
                <div className="contador">
                  <button type="button" aria-label={'Disminuir ' + i.nombre} disabled={i.cantidad === 1} onClick={() => ajustar(i.cantidad - 1)}>−</button>
                  {i.cantidad}
                  <button type="button" aria-label={'Aumentar ' + i.nombre} disabled={!cantidadValida(i.cantidad + 1)} onClick={() => ajustar(i.cantidad + 1)}>+</button>
                </div>
                <button type="button" className="simple" onClick={() => cambiar(items.filter(x => x !== i))}>Eliminar</button>
                <strong>{pesos(total([i]))}</strong>
              </div>
            </div>;
          })}
        </section>
        <section className="caja resumen">
          <h3>Resumen</h3>
          <p className="fila">Subtotal <b>{pesos(bruto)}</b></p>
          <p className="fila">Descuento <b>−{pesos(bruto - neto)}</b></p>
          <h3 className="fila">Total estimado <b>{pesos(neto)}</b></h3>
          <p>Al confirmar se verifican los precios y el stock vigentes.</p>
          {sesion === undefined ? <p role="status">Verificando sesión…</p>
            : sesion === null ? <div className="caja avisoAcceso">
              <p>Iniciá sesión o creá tu cuenta para confirmar el pedido.</p>
              <div className="fila">
                <a className="botonSecundario" href="#/ingresar">Ingresar</a>
                <a className="botonPrimario" href="#/registro">Registrarse</a>
              </div>
            </div>
            : <>
              <label>Nombre y apellido<input name="nombre" required autoComplete="off" defaultValue={nombreDefault}/></label>
              <label>Teléfono o correo<input name="contacto" required autoComplete="off" defaultValue={contactoDefault}/></label>
              {alerta}
              <button disabled={ocupado}>{ocupado ? 'Enviando…' : 'Confirmar pedido'}</button>
            </>}
        </section>
      </fieldset>
    </form>
  </>;
}
