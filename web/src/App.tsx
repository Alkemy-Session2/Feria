import { Icono } from './shared/Icono';
import { useSesion } from './auth/useSesion';
import { useEffect, useState } from 'react';
import { Login, Salir } from './auth/Sesion';
import { agregar, clave, recuperar, type Item } from './carrito/carrito';
import { Carrito } from './carrito/VistaCarrito';
import { Catalogo } from './productos/Catalogo';
import { Productos } from './productos/Productos';
import { Pedidos, VerPedido } from './pedidos/Pedidos';
import { Recibo } from './pedidos/Recibo';
import type { Pedido, Sesion } from './shared/model';

function Panel({ ruta, sesion, salir }: { ruta: string; sesion: Sesion; salir: () => void }) {
  const { cooperativa } = sesion;
  return <>
    <nav className="panel caja" aria-label="Panel">
      <a href="#/panel"><Icono tipo="feria"/>{cooperativa.nombre}</a>
      <a href="#/panel/productos">Productos</a>
      <a href="#/panel/pedidos">Pedidos</a>
      <Salir salir={salir}/>
    </nav>
    {ruta === '/panel/productos' ? <Productos id={cooperativa.id}/> :
      ruta === '/panel/pedidos' ? <Pedidos/> :
      ruta.startsWith('/panel/pedidos/') ? <VerPedido id={ruta.slice('/panel/pedidos/'.length)}/> :
      <>
        <h2>Panel de la cooperativa</h2>
        <div className="columnas">
          <a href="#/panel/productos" className="caja"><Icono tipo="caja"/><h3>Productos →</h3>Gestioná tu catálogo, precios y stock.</a>
          <a href="#/panel/pedidos" className="caja"><Icono tipo="pedidos"/><h3>Pedidos →</h3>Consultá compras y actualizá su estado.</a>
        </div>
      </>}
  </>;
}

function rutaActual() {
  return typeof window === 'undefined' ? '/' : location.hash.slice(1) || '/';
}

export function App() {
  const [ruta, ir] = useState(rutaActual);
  const [items, guardar] = useState(recuperar);
  const [sinGuardar, advertir] = useState(false);
  const [enviando, bloquear] = useState(false);
  const [pedido, recibir] = useState<Pedido>();
  const { sesion, cambiar, error, reintentar } = useSesion();
  const privada = ruta.startsWith('/panel');
  useEffect(() => {
    function navegar() {
      ir(rutaActual());
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', navegar);
    return () => window.removeEventListener('hashchange', navegar);
  }, []);
  useEffect(() => {
    if (privada && sesion === null) location.replace('#/ingresar');
    if (ruta === '/ingresar' && sesion) location.replace('#/panel');
  }, [privada, ruta, sesion]);
  function cambiarItems(nuevos: Item[]) {
    guardar(nuevos);
    try {
      localStorage.setItem(clave, JSON.stringify(nuevos));
      advertir(false);
    } catch { advertir(true); }
  }
  // Mantener montado el formulario si se navega durante el POST.
  const visible = enviando ? '/carrito' : ruta;
  function pagina() {
    if (visible === '/carrito') return <Carrito items={items} cambiar={cambiarItems} bloquear={bloquear} confirmar={p => {
      recibir(p);
      cambiarItems([]);
      location.hash = '/confirmacion';
    }}/>;
    if (privada || ruta === '/ingresar') {
      if (sesion === undefined) return error ? <button onClick={reintentar}>Reintentar conexión</button> : <p>Verificando sesión…</p>;
      if (!sesion) return <Login entrar={cambiar}/>;
      return <Panel key={sesion.usuario.id} ruta={ruta} sesion={sesion} salir={() => cambiar(null)}/>;
    }
    if (ruta === '/confirmacion') return <section className="estrecha caja">
      {pedido ? <><h2>¡Pedido recibido!</h2><Recibo pedido={pedido}/></> :
        <p>El comprobante solo está disponible durante la compra.</p>}
      <a href="#/">Volver a la feria</a>
    </section>;
    return <Catalogo filtro={ruta.startsWith('/catalogo/') ? ruta.slice(10) : ''} sumar={p => {
      const nuevos = agregar(items, p, () => confirm('Tu carrito contiene productos de otra cooperativa. ¿Reemplazarlo?'));
      if (items !== nuevos) cambiarItems(nuevos);
      return items !== nuevos;
    }}/>;
  }
  return <>
    <header inert={enviando}><nav>
      <a href="#/"><Icono tipo="feria"/>Catálogo</a>
      <a href="#/carrito"><Icono tipo="bolsa"/>Carrito · {items.reduce((s, i) => s + i.cantidad, 0)}</a>
      <strong className="marca">Feria Andina</strong>
      <a href={sesion ? '#/panel' : '#/ingresar'}><Icono tipo="persona"/>{sesion ? 'Mi panel' : 'Acceso cooperativas'}</a>
    </nav></header>
    <main key={visible}>
      {sinGuardar && <p role="alert">No se pudo guardar el carrito en este navegador.</p>}
      {error && (privada || ruta === '/ingresar') && <p role="alert">{error}</p>}
      {pagina()}
    </main>
    <footer>
      <div className="pie">
        <section><h3>Feria Andina</h3>Mercado de cooperativas locales</section>
        <section><h3>Compras</h3><a href="#/">Explorar catálogo</a><a href="#/carrito">Mi carrito</a></section>
        <section><h3>Cooperativas</h3><a href={sesion ? '#/panel' : '#/ingresar'}>{sesion ? 'Ir al panel' : 'Iniciar sesión de cooperativa'}</a></section>
      </div>
      <p>© 2026 Feria Andina · Precios en pesos argentinos</p>
    </footer>
  </>;
}
