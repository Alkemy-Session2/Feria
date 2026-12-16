import { Icono } from './shared/Icono';
import { useSesion } from './auth/useSesion';
import { useEffect, useState } from 'react';
import { Admin } from './admin/Admin';
import { Perfil } from './auth/Perfil';
import { Registro } from './auth/Registro';
import { Recuperar, Restablecer } from './auth/Restablecer';
import { tokenDeRuta } from './auth/restablecer.schema';
import { Login, Salir } from './auth/Sesion';
import { agregar, clave, recuperar, type Item } from './carrito/carrito';
import { Carrito } from './carrito/VistaCarrito';
import { Catalogo } from './productos/Catalogo';
import { DetalleProducto } from './productos/DetalleProducto';
import { LogoCooperativa } from './productos/ImagenProducto';
import { LogoPanel } from './productos/LogoPanel';
import { Productos } from './productos/Productos';
import { MisPedidos, VerMiPedido } from './pedidos/MisPedidos';
import { Pedidos, VerPedido } from './pedidos/Pedidos';
import { Recibo } from './pedidos/Recibo';
import type { Cooperativa, Pedido, Publico, Sesion } from './shared/model';

function Panel({
  ruta,
  sesion,
  salir,
  onCooperativa,
}: {
  ruta: string;
  sesion: Sesion;
  salir: () => void;
  onCooperativa: (actualizada: Cooperativa) => void;
}) {
  const { cooperativa } = sesion;
  if (!cooperativa) return null;
  return <>
    <nav className="panel caja" aria-label="Panel">
      <a href="#/panel"><LogoCooperativa nombre={cooperativa.nombre} logoUrl={cooperativa.logoUrl}/>{cooperativa.nombre}</a>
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
        <LogoPanel cooperativa={cooperativa} onActualizada={onCooperativa}/>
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
  const { sesion, cambiar, actualizarCooperativa, actualizarSesion, error, reintentar } = useSesion();
  const privadaPanel = ruta.startsWith('/panel');
  const privadaAdmin = ruta.startsWith('/admin');
  const privadaPerfil = ruta === '/perfil';
  const privadaMisPedidos = ruta === '/mis-pedidos' || ruta.startsWith('/mis-pedidos/');
  const rutaAcceso = ruta === '/ingresar' || ruta === '/registro';
  useEffect(() => {
    function navegar() {
      ir(rutaActual());
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', navegar);
    return () => window.removeEventListener('hashchange', navegar);
  }, []);
  useEffect(() => {
    if (sesion === undefined) return;
    if (privadaPanel && sesion?.usuario.rol !== 'cooperativa') {
      location.replace(sesion?.usuario.rol === 'admin' ? '#/admin' : sesion ? '#/' : '#/ingresar');
    } else if (privadaAdmin && sesion?.usuario.rol !== 'admin') {
      location.replace(sesion?.usuario.rol === 'cooperativa' ? '#/panel' : sesion ? '#/' : '#/ingresar');
    } else if ((privadaPerfil || privadaMisPedidos) && !sesion) {
      location.replace('#/ingresar');
    } else if (rutaAcceso && sesion) {
      location.replace(
        sesion.usuario.rol === 'cooperativa' ? '#/panel'
          : sesion.usuario.rol === 'admin' ? '#/admin'
          : items.length > 0 ? '#/carrito' : '#/',
      );
    }
  }, [privadaPanel, privadaAdmin, privadaPerfil, privadaMisPedidos, rutaAcceso, sesion, items.length]);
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
    if (visible === '/carrito') return <Carrito items={items} sesion={sesion} cambiar={cambiarItems} bloquear={bloquear} confirmar={p => {
      recibir(p);
      cambiarItems([]);
      location.hash = '/confirmacion';
    }}/>;
    if (ruta === '/recuperar') return <Recuperar/>;
    if (ruta === '/restablecer' || ruta.startsWith('/restablecer?')) return <Restablecer token={tokenDeRuta(ruta)}/>;
    if (privadaPanel || privadaAdmin || privadaPerfil || privadaMisPedidos || rutaAcceso) {
      if (sesion === undefined) return error ? <button onClick={reintentar}>Reintentar conexión</button> : <p>Verificando sesión…</p>;
      if (!sesion) return ruta === '/registro' ? <Registro entrar={s => cambiar(s)}/> : <Login entrar={s => cambiar(s)}/>;
      if (privadaPerfil) return <Perfil key={sesion.usuario.id} sesion={sesion} onActualizada={actualizarSesion}/>;
      if (privadaMisPedidos) {
        return ruta === '/mis-pedidos' ? <MisPedidos key={sesion.usuario.id}/>
          : <VerMiPedido key={sesion.usuario.id} id={ruta.slice('/mis-pedidos/'.length)}/>;
      }
      if (sesion.usuario.rol === 'cooperativa') {
        return <Panel
          key={sesion.usuario.id}
          ruta={ruta}
          sesion={sesion}
          salir={() => cambiar(null)}
          onCooperativa={actualizarCooperativa}
        />;
      }
      if (sesion.usuario.rol === 'admin') {
        return <Admin key={sesion.usuario.id} sesion={sesion} salir={() => cambiar(null)}/>;
      }
      return null;
    }
    if (ruta === '/confirmacion') return <section className="estrecha caja">
      {pedido ? <><h2>¡Pedido recibido!</h2><Recibo pedido={pedido}/></> :
        <p>El comprobante solo está disponible durante la compra. Podés consultarlo en Mis pedidos.</p>}
      <a href={pedido ? '#/mis-pedidos/' + pedido.id : '#/mis-pedidos'}>Ver en Mis pedidos</a>
      <a href="#/">Volver a la feria</a>
    </section>;
    const sumarProducto = (p: Publico, cantidad = 1) => {
      const nuevos = agregar(items, p, () => confirm('Tu carrito contiene productos de otra cooperativa. ¿Reemplazarlo?'), cantidad);
      if (items !== nuevos) cambiarItems(nuevos);
      return items !== nuevos;
    };
    if (visible.startsWith('/producto/')) {
      return <DetalleProducto id={visible.slice('/producto/'.length)} sumar={sumarProducto}/>;
    }
    return <Catalogo filtro={ruta.startsWith('/catalogo/') ? ruta.slice(10) : ''} sumar={sumarProducto}/>;
  }
  return <>
    <header inert={enviando}><nav>
      <a href="#/"><Icono tipo="feria"/>Catálogo</a>
      <a href="#/carrito"><Icono tipo="bolsa"/>Carrito · {items.reduce((s, i) => s + i.cantidad, 0)}</a>
      <strong className="marca">Feria Andina</strong>
      {sesion ? (
        sesion.usuario.rol === 'cooperativa' ? <>
          <a href="#/panel"><Icono tipo="persona"/>Mi panel</a>
          <a href="#/perfil">Mi perfil</a>
        </>
          : sesion.usuario.rol === 'admin' ? <>
            <a href="#/admin"><Icono tipo="persona"/>Administración</a>
            <a href="#/perfil">Mi perfil</a>
          </>
          : <span className="cuentaNav">
            <span>{sesion.usuario.nombre || sesion.usuario.correo}</span>
            <a href="#/mis-pedidos">Mis pedidos</a>
            <a href="#/perfil">Mi perfil</a>
            <Salir salir={() => cambiar(null, '/')}/>
          </span>
      ) : <>
        <a href="#/ingresar"><Icono tipo="persona"/>Ingresar</a>
        <a href="#/registro">Registrarse</a>
      </>}
    </nav></header>
    <main key={visible}>
      {sinGuardar && <p role="alert">No se pudo guardar el carrito en este navegador.</p>}
      {error && (privadaPanel || privadaAdmin || privadaPerfil || privadaMisPedidos || rutaAcceso) && <p role="alert">{error}</p>}
      {pagina()}
    </main>
    <footer>
      <div className="pie">
        <section><h3>Feria Andina</h3>Mercado de cooperativas locales</section>
        <section><h3>Compras</h3><a href="#/">Explorar catálogo</a><a href="#/carrito">Mi carrito</a>{sesion?.usuario.rol === 'comprador' && <a href="#/mis-pedidos">Mis pedidos</a>}</section>
        <section><h3>Cuentas</h3><a href={sesion?.usuario.rol === 'cooperativa' ? '#/panel' : sesion?.usuario.rol === 'admin' ? '#/admin' : '#/ingresar'}>
          {sesion?.usuario.rol === 'cooperativa' ? 'Ir al panel' : sesion?.usuario.rol === 'admin' ? 'Administración' : 'Iniciar sesión'}
        </a>{sesion ? <a href="#/perfil">Mi perfil</a> : <a href="#/registro">Crear cuenta</a>}</section>
      </div>
      <p>© 2026 Feria Andina · Precios en pesos argentinos</p>
    </footer>
  </>;
}
