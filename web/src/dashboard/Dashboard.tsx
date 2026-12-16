import { useCallback, useEffect, useMemo, useState } from 'react';
import { total } from '../carrito/carrito';
import { adminDashboardUrl, api, Fallo, mensaje, sesionUrl } from '../shared/api';
import {
  acciones,
  type Cooperativa,
  type CooperativaAdmin,
  type Detalle,
  type Estado,
  type Pagina,
  type Propio,
  type Publico,
  type Resumen,
  type Sesion,
} from '../shared/model';
import { pesos } from '../shared/valores';
import s from './Dashboard.module.css';
import {
  calcularMetricasDashboard,
  clasificarStock,
  filtrarCatalogoSucursales,
  filtrarPedidosDashboard,
  filtrarProductosDashboard,
  type FiltroStock,
  type PedidoDashboard,
  type ProductoDashboard,
  type RespuestaAdminDashboard,
} from './dashboard.utils';

type VistaDashboard = 'resumen' | 'inventario' | 'pedidos' | 'explorar';

const ETIQUETAS_VISTA: Record<VistaDashboard, string> = {
  resumen: 'Resumen General',
  inventario: 'Inventario y Reabastecimiento',
  pedidos: 'Pedidos y Envíos',
  explorar: 'Buscar en Sucursales',
};

const ETIQUETAS_ACCION: Record<'confirmado' | 'entregado' | 'cancelado', string> = {
  confirmado: 'Confirmar pedido',
  entregado: 'Marcar entregado',
  cancelado: 'Cancelar pedido',
};

function inicialesUsuario(sesion: Sesion): string {
  const base = sesion.usuario.nombre || sesion.cooperativa?.nombre || sesion.usuario.correo;
  const partes = base.trim().split(/\s+/);
  if (partes.length >= 2) {
    return ((partes[0][0] ?? '') + (partes[1][0] ?? '')).toUpperCase();
  }
  return base.slice(0, 2).toUpperCase();
}

function badgeEstadoPedido(estado: Estado): string {
  if (estado === 'entregado') return `${s.badge} ${s.badgeGreen}`;
  if (estado === 'confirmado') return `${s.badge} ${s.badgeBlue}`;
  if (estado === 'cancelado') return `${s.badge} ${s.badgeRed}`;
  return `${s.badge} ${s.badgeAmber}`;
}

function textoEstadoEnvio(estado: Estado): string {
  if (estado === 'pendiente') return 'Pendiente';
  if (estado === 'confirmado') return 'Confirmado · En envío';
  if (estado === 'entregado') return 'Entregado';
  return 'Cancelado';
}

function ControlReabastecer({
  producto,
  ocupado,
  onSumar,
}: {
  producto: ProductoDashboard;
  ocupado: boolean;
  onSumar: (producto: ProductoDashboard, unidades: number) => void;
}) {
  const [cantidad, setCantidad] = useState('10');

  return (
    <div className={s.restockRow}>
      <button
        type="button"
        className={`${s.btn} ${s.btnSecondary} ${s.btnSmall}`}
        disabled={ocupado}
        onClick={() => onSumar(producto, 5)}
      >
        +5
      </button>
      <button
        type="button"
        className={`${s.btn} ${s.btnSecondary} ${s.btnSmall}`}
        disabled={ocupado}
        onClick={() => onSumar(producto, 10)}
      >
        +10
      </button>
      <input
        type="number"
        min={1}
        max={100000}
        aria-label={`Cantidad a reabastecer de ${producto.nombre}`}
        className={s.restockInput}
        value={cantidad}
        disabled={ocupado}
        onChange={(e) => setCantidad(e.target.value)}
      />
      <button
        type="button"
        className={`${s.btn} ${s.btnPrimary} ${s.btnSmall}`}
        disabled={ocupado}
        onClick={() => {
          const n = Number(cantidad);
          if (Number.isInteger(n) && n > 0) {
            onSumar(producto, n);
          }
        }}
      >
        Reabastecer
      </button>
    </div>
  );
}

export function Dashboard({ sesion, salir }: { sesion: Sesion; salir: () => void }) {
  const esAdmin = sesion.usuario.rol === 'admin';
  const coopSesion = sesion.cooperativa;

  const [tema, setTema] = useState<'oscuro' | 'claro'>('oscuro');
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [vista, setVista] = useState<VistaDashboard>('resumen');

  const [sucursalesAdmin, setSucursalesAdmin] = useState<readonly CooperativaAdmin[]>([]);
  const [sucursalesPublicas, setSucursalesPublicas] = useState<readonly Cooperativa[]>([]);
  const [catalogoPublico, setCatalogoPublico] = useState<readonly Publico[]>([]);
  const [productos, setProductos] = useState<readonly ProductoDashboard[]>([]);
  const [pedidos, setPedidos] = useState<readonly PedidoDashboard[]>([]);

  const [sucursalFiltroAdmin, setSucursalFiltroAdmin] = useState('');
  const [filtroStock, setFiltroStock] = useState<FiltroStock>('todos');
  const [filtroEstadoPedido, setFiltroEstadoPedido] = useState('');
  const [busquedaGlobal, setBusquedaGlobal] = useState('');

  const [sucursalExplorar, setSucursalExplorar] = useState('');
  const [disponibilidadExplorar, setDisponibilidadExplorar] = useState<'todos' | 'disponibles' | 'agotados'>('todos');
  const [busquedaExplorar, setBusquedaExplorar] = useState('');

  const [cargando, setCargando] = useState(true);
  const [recarga, setRecarga] = useState(0);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupadoId, setOcupadoId] = useState<string | null>(null);
  const [cerrandoSesion, setCerrandoSesion] = useState(false);

  const recargarDatos = useCallback(() => {
    setRecarga((n) => n + 1);
  }, []);

  useEffect(() => {
    let activo = true;
    async function cargar() {
      try {
        const [coopsPubRes, catPubRes] = await Promise.all([
          api<{ data: Cooperativa[] }>('/cooperativas'),
          api<Pagina<Publico>>('/productos?limite=100&desplazamiento=0'),
        ]);
        if (!activo) return;
        setSucursalesPublicas(coopsPubRes.data);
        setCatalogoPublico(catPubRes.data);

        if (esAdmin) {
          const resp = await api<{ data: RespuestaAdminDashboard }>(adminDashboardUrl);
          if (!activo) return;
          setSucursalesAdmin(resp.data.cooperativas);
          setProductos(resp.data.productos);
          setPedidos(resp.data.pedidos);
        } else if (coopSesion) {
          const [propiosRes, resumenPedidosRes] = await Promise.all([
            api<Pagina<Propio>>('/cooperativa/productos?limite=100&desplazamiento=0'),
            api<Pagina<Resumen>>('/pedidos?limite=50&desplazamiento=0'),
          ]);
          if (!activo) return;

          const productosMapeados: ProductoDashboard[] = propiosRes.data.map((p) => ({
            ...p,
            cooperativaId: coopSesion.id,
            cooperativaNombre: coopSesion.nombre,
          }));

          const detalles = await Promise.all(
            resumenPedidosRes.data.map((resumen) =>
              api<{ data: Detalle }>(`/pedidos/${resumen.id}`).then((r) => r.data)),
          );
          if (!activo) return;

          const pedidosMapeados: PedidoDashboard[] = detalles.map((d) => ({
            id: d.id,
            cooperativaId: coopSesion.id,
            cooperativaNombre: coopSesion.nombre,
            estado: d.estado,
            totalCentavos: d.totalCentavos,
            creadoEn: d.creadoEn,
            comprador: d.comprador,
            lineas: d.lineas,
          }));

          setProductos(productosMapeados);
          setPedidos(pedidosMapeados);
        }
        setError('');
      } catch (err) {
        if (!activo) return;
        setError(mensaje(err));
      } finally {
        if (activo) setCargando(false);
      }
    }
    void cargar();
    return () => {
      activo = false;
    };
  }, [esAdmin, coopSesion, recarga]);

  const sucursalActivaId = esAdmin ? sucursalFiltroAdmin : (coopSesion?.id ?? '');

  const productosAlcance = useMemo(
    () => (sucursalActivaId ? productos.filter((p) => p.cooperativaId === sucursalActivaId) : productos),
    [productos, sucursalActivaId],
  );

  const pedidosAlcance = useMemo(
    () => (sucursalActivaId ? pedidos.filter((p) => p.cooperativaId === sucursalActivaId) : pedidos),
    [pedidos, sucursalActivaId],
  );

  const metricas = useMemo(
    () => calcularMetricasDashboard(productosAlcance, pedidosAlcance),
    [productosAlcance, pedidosAlcance],
  );

  const productosFiltrados = useMemo(
    () =>
      filtrarProductosDashboard(productos, {
        sucursalId: sucursalActivaId,
        filtroStock,
        busqueda: busquedaGlobal,
      }),
    [productos, sucursalActivaId, filtroStock, busquedaGlobal],
  );

  const pedidosFiltrados = useMemo(
    () =>
      filtrarPedidosDashboard(pedidos, {
        sucursalId: sucursalActivaId,
        estado: filtroEstadoPedido,
        busqueda: busquedaGlobal,
      }),
    [pedidos, sucursalActivaId, filtroEstadoPedido, busquedaGlobal],
  );

  const catalogoEntreSucursales = useMemo(
    () =>
      filtrarCatalogoSucursales(catalogoPublico, sucursalesPublicas, {
        sucursalId: sucursalExplorar,
        disponibilidad: disponibilidadExplorar,
        busqueda: busquedaExplorar || busquedaGlobal,
      }),
    [catalogoPublico, sucursalesPublicas, sucursalExplorar, disponibilidadExplorar, busquedaExplorar, busquedaGlobal],
  );

  const listaSucursalesResumen = useMemo(() => {
    const fuente = esAdmin
      ? sucursalesAdmin.map((c) => ({ id: c.id, nombre: c.nombre, activa: c.activa }))
      : coopSesion
        ? [{ id: coopSesion.id, nombre: coopSesion.nombre, activa: true }]
        : [];

    return fuente.map((sucursal) => {
      const prods = productos.filter((p) => p.cooperativaId === sucursal.id);
      const peds = pedidos.filter((p) => p.cooperativaId === sucursal.id);
      const met = calcularMetricasDashboard(prods, peds);
      return { ...sucursal, metricas: met };
    });
  }, [esAdmin, sucursalesAdmin, coopSesion, productos, pedidos]);

  async function reabastecerProducto(producto: ProductoDashboard, unidadesASumar: number) {
    const nuevoStock = producto.stock + unidadesASumar;
    if (nuevoStock > 1_000_000_000) return;

    setOcupadoId(producto.id);
    setError('');
    setAviso('');
    try {
      const url = esAdmin
        ? `/admin/cooperativas/${producto.cooperativaId}/productos/${producto.id}`
        : `/cooperativa/productos/${producto.id}`;

      await api<{ data: Propio }>(url, 'PATCH', {
        stock: nuevoStock,
        version: producto.version,
      });

      setAviso(`Stock actualizado: ${producto.nombre} ahora tiene ${nuevoStock} u.`);
      recargarDatos();
    } catch (err) {
      setError(mensaje(err));
      if (err instanceof Fallo && err.code === 'PRODUCT_VERSION_CONFLICT') {
        recargarDatos();
      }
    } finally {
      setOcupadoId(null);
    }
  }

  async function cambiarEstadoPedido(pedido: PedidoDashboard, nuevoEstado: Estado) {
    if (
      nuevoEstado === 'cancelado'
      && !confirm('¿Cancelar el pedido y reponer el stock en la sucursal? Esta acción es definitiva.')
    ) {
      return;
    }

    setOcupadoId(pedido.id);
    setError('');
    setAviso('');
    try {
      const url = esAdmin
        ? `/admin/cooperativas/${pedido.cooperativaId}/pedidos/${pedido.id}/estado`
        : `/pedidos/${pedido.id}/estado`;

      await api(url, 'PATCH', { estado: nuevoEstado });
      setAviso(`Pedido #${pedido.id.slice(0, 8)} actualizado a ${nuevoEstado}.`);
      recargarDatos();
    } catch (err) {
      setError(mensaje(err));
      recargarDatos();
    } finally {
      setOcupadoId(null);
    }
  }

  async function cerrarSesion() {
    setCerrandoSesion(true);
    try {
      await api(sesionUrl, 'DELETE');
    } catch (err) {
      if (!(err instanceof Fallo && err.code === 'AUTHENTICATION_REQUIRED')) {
        setError(mensaje(err));
        setCerrandoSesion(false);
        return;
      }
    }
    salir();
  }

  function irVista(nueva: VistaDashboard) {
    setVista(nueva);
    setMenuAbierto(false);
  }

  const nombreEntidadVisible = esAdmin
    ? (sucursalesAdmin.find((c) => c.id === sucursalFiltroAdmin)?.nombre ?? `Todas las sucursales (${sucursalesAdmin.length})`)
    : (coopSesion?.nombre ?? 'Mi sucursal');

  const pctEnStock = metricas.productosTotales > 0
    ? Math.round((metricas.productosEnStock / metricas.productosTotales) * 100)
    : 100;

  const circunferenciaDonut = 2 * Math.PI * 54;
  const totalProdsDonut = Math.max(1, metricas.productosTotales);
  const optimosCount = Math.max(0, metricas.productosEnStock - metricas.productosStockBajo);
  const segOptimo = (optimosCount / totalProdsDonut) * circunferenciaDonut;
  const segBajo = (metricas.productosStockBajo / totalProdsDonut) * circunferenciaDonut;
  const segFaltante = (metricas.productosFaltantes / totalProdsDonut) * circunferenciaDonut;

  return (
    <div className={s.shell} data-tema={tema}>
      <aside className={`${s.sidebar} ${menuAbierto ? s.sidebarOpen : ''}`} aria-label="Menú del Dashboard">
        <div className={s.brandRow}>
          <div className={s.brandLogo}>
            <div className={s.brandMark}>FA</div>
            <span>Feria Andina</span>
          </div>
          <span className={`${s.badge} ${esAdmin ? s.badgeBlue : s.badgeGreen}`}>
            {esAdmin ? 'Modo Admin' : 'Modo Sucursal'}
          </span>
        </div>

        <div className={s.branchSwitcher}>
          <label className={s.switcherLabel} htmlFor="dashboard-sucursal-select">
            {esAdmin ? 'Filtrar Sucursal' : 'Sucursal Asignada'}
          </label>
          {esAdmin ? (
            <select
              id="dashboard-sucursal-select"
              aria-label="Sucursal activa"
              className={s.selectControl}
              value={sucursalFiltroAdmin}
              onChange={(e) => setSucursalFiltroAdmin(e.target.value)}
            >
              <option value="">Todas las sucursales ({sucursalesAdmin.length})</option>
              {sucursalesAdmin.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}{c.activa ? '' : ' (inactiva)'}
                </option>
              ))}
            </select>
          ) : (
            <div className={s.entityName}>
              <span className={s.statusDot}/>
              <strong>{coopSesion?.nombre}</strong>
            </div>
          )}
          <div className={s.entityName}>
            <span className={s.statusDot}/>
            <span>
              {esAdmin
                ? 'Supervisión global y por local'
                : 'Solo tus pedidos y tu stock privado'}
            </span>
          </div>
        </div>

        <div className={s.navGroup}>
          <div className={s.navGroupTitle}>Gestión Feria Andina</div>
          <button
            type="button"
            className={`${s.navBtn} ${vista === 'resumen' ? s.navBtnActive : ''}`}
            onClick={() => irVista('resumen')}
          >
            <span>Resumen General</span>
          </button>
          <button
            type="button"
            className={`${s.navBtn} ${vista === 'inventario' ? s.navBtnActive : ''}`}
            onClick={() => irVista('inventario')}
          >
            <span>Stock y Reabastecimiento</span>
            <span className={`${s.navBadge} ${metricas.productosFaltantes > 0 ? s.navBadgeAlert : ''}`}>
              {metricas.productosFaltantes > 0 ? `${metricas.productosFaltantes} sin stock` : metricas.productosTotales}
            </span>
          </button>
          <button
            type="button"
            className={`${s.navBtn} ${vista === 'pedidos' ? s.navBtnActive : ''}`}
            onClick={() => irVista('pedidos')}
          >
            <span>Pedidos y Envíos</span>
            <span className={s.navBadge}>{metricas.pedidosActivos}</span>
          </button>
          <button
            type="button"
            className={`${s.navBtn} ${vista === 'explorar' ? s.navBtnActive : ''}`}
            onClick={() => irVista('explorar')}
          >
            <span>Buscar en Sucursales</span>
            <span className={s.navBadge}>{sucursalesPublicas.length}</span>
          </button>
        </div>

        <div className={s.navGroup}>
          <div className={s.navGroupTitle}>Sucursales Activas</div>
          <div className={s.branchMiniList}>
            {sucursalesPublicas.map((c, idx) => (
              <div className={s.branchMiniItem} key={c.id}>
                <span className={s.branchMiniName}>
                  <span
                    className={s.branchColor}
                    style={{ background: idx % 2 === 0 ? 'var(--accent-green)' : 'var(--accent-blue)' }}
                  />
                  <span>{c.nombre}</span>
                </span>
                {esAdmin ? (
                  <button
                    type="button"
                    className={`${s.btn} ${s.btnSecondary} ${s.btnSmall}`}
                    onClick={() => setSucursalFiltroAdmin(sucursalFiltroAdmin === c.id ? '' : c.id)}
                  >
                    {sucursalFiltroAdmin === c.id ? 'Todas' : 'Ver'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={`${s.btn} ${s.btnSecondary} ${s.btnSmall}`}
                    onClick={() => {
                      setSucursalExplorar(c.id);
                      irVista('explorar');
                    }}
                  >
                    Catálogo
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className={s.sidebarFooter}>
          <div className={s.footerLinks}>
            <a href="#/" className={`${s.btn} ${s.btnSecondary} ${s.btnSmall}`} style={{ flex: 1 }}>
              Tienda pública
            </a>
            <a
              href={esAdmin ? '#/admin' : '#/panel'}
              className={`${s.btn} ${s.btnSecondary} ${s.btnSmall}`}
              style={{ flex: 1 }}
            >
              {esAdmin ? 'Alta sucursales' : 'Panel clásico'}
            </a>
          </div>
          <div className={s.userCard}>
            <div className={s.userCardLeft}>
              <div className={s.userAvatar}>{inicialesUsuario(sesion)}</div>
              <div>
                <div className={s.userName}>{sesion.usuario.nombre || sesion.usuario.correo}</div>
                <div className={s.userRole}>
                  {esAdmin ? 'Administrador Global' : coopSesion?.nombre}
                </div>
              </div>
            </div>
            <button
              type="button"
              className={`${s.btn} ${s.btnSecondary} ${s.btnSmall}`}
              disabled={cerrandoSesion}
              onClick={() => void cerrarSesion()}
            >
              Salir
            </button>
          </div>
        </div>
      </aside>

      <div className={s.mainArea}>
        <div role="banner" className={s.topbar}>
          <div className={s.topbarLeft}>
            <button
              type="button"
              className={s.mobileMenuBtn}
              aria-label="Abrir menú lateral"
              onClick={() => setMenuAbierto((v) => !v)}
            >
              ☰
            </button>
            <div className={s.breadcrumb}>
              <span>Dashboard</span>
              <span>›</span>
              <strong>{ETIQUETAS_VISTA[vista]}</strong>
            </div>
          </div>

          <div className={s.searchBox}>
            <input
              type="search"
              aria-label="Buscar producto, cliente o sucursal"
              className={s.searchInput}
              placeholder="Buscar producto, cliente o sucursal…"
              value={busquedaGlobal}
              onChange={(e) => setBusquedaGlobal(e.target.value)}
            />
          </div>

          <div className={s.topbarActions}>
            <button
              type="button"
              className={`${s.btn} ${s.btnSecondary}`}
              onClick={() => setTema((t) => (t === 'oscuro' ? 'claro' : 'oscuro'))}
            >
              {tema === 'oscuro' ? '☀ Tema claro' : '🌙 Tema oscuro'}
            </button>
            <button
              type="button"
              className={`${s.btn} ${s.btnPrimary}`}
              onClick={() => {
                setFiltroStock('faltantes');
                irVista('inventario');
              }}
            >
              + Reabastecer Stock
            </button>
          </div>
        </div>

        <div className={s.contentWrap}>
          <div className={s.pageHeader}>
            <div>
              <h1 className={s.pageTitle}>Tablero Operativo · {nombreEntidadVisible}</h1>
              <p className={s.pageSubtitle}>
                Control en tiempo real de ventas totales, productos en stock y faltantes, reabastecimiento y pedidos con envío
              </p>
            </div>
            {esAdmin && (
              <div className={s.headerControls}>
                <select
                  aria-label="Seleccionar sucursal"
                  className={`${s.selectControl} ${s.headerSelect}`}
                  value={sucursalFiltroAdmin}
                  onChange={(e) => setSucursalFiltroAdmin(e.target.value)}
                >
                  <option value="">Todas las sucursales ({sucursalesAdmin.length})</option>
                  {sucursalesAdmin.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {aviso && (
            <div role="status" className={s.toast}>
              {aviso}
            </div>
          )}

          {error && (
            <div role="alert" className={s.alertBox}>
              <span>{error}</span>
              <button
                type="button"
                className={`${s.btn} ${s.btnSecondary} ${s.btnSmall}`}
                onClick={() => {
                  setCargando(true);
                  setError('');
                  recargarDatos();
                }}
              >
                Reintentar
              </button>
            </div>
          )}

          {/* KPI ROW */}
          <section className={s.kpiGrid} aria-label="Indicadores principales">
            <article className={s.kpiCard}>
              <div className={s.kpiTop}>
                <span className={s.kpiLabel}>Ventas Totales</span>
                <span className={`${s.badge} ${s.badgeGreen}`}>
                  {metricas.pedidosEntregados} entregados
                </span>
              </div>
              <div>
                <div className={s.kpiValue}>{pesos(metricas.ventasTotalesCentavos)}</div>
                <div className={s.kpiSub}>
                  <span>Entregadas: {pesos(metricas.ventasEntregadasCentavos)}</span>
                  <span>En curso: {pesos(metricas.ventasEnCursoCentavos)}</span>
                </div>
              </div>
              <div className={s.miniBars} aria-hidden="true">
                {[38, 52, 46, 68, 74, 62, 85, 94].map((h, i) => (
                  <span
                    key={i}
                    className={`${s.miniBar} ${i >= 5 ? s.miniBarHighlight : ''}`}
                    style={{ height: `${metricas.ventasTotalesCentavos > 0n ? h : 18}%` }}
                  />
                ))}
              </div>
            </article>

            <article className={s.kpiCard}>
              <div className={s.kpiTop}>
                <span className={s.kpiLabel}>Pedidos y Envíos</span>
                <span className={`${s.badge} ${s.badgeBlue}`}>
                  {metricas.pedidosPendientes} pendientes
                </span>
              </div>
              <div>
                <div className={s.kpiValue}>{metricas.pedidosActivos}</div>
                <div className={s.kpiSub}>
                  <span>{metricas.pedidosConfirmados} en envío</span>
                  <button
                    type="button"
                    className={`${s.btn} ${s.btnSecondary} ${s.btnSmall}`}
                    onClick={() => irVista('pedidos')}
                  >
                    Ver pedidos →
                  </button>
                </div>
              </div>
              <div className={s.progressTrack}>
                <div
                  className={s.progressFill}
                  style={{
                    width: `${metricas.pedidosActivos > 0 ? Math.round((metricas.pedidosEntregados / metricas.pedidosActivos) * 100) : 0}%`,
                    background: 'var(--accent-blue)',
                  }}
                />
              </div>
            </article>

            <article className={s.kpiCard}>
              <div className={s.kpiTop}>
                <span className={s.kpiLabel}>Productos en Stock</span>
                <span className={`${s.badge} ${s.badgeGreen}`}>{pctEnStock}%</span>
              </div>
              <div>
                <div className={s.kpiValue}>{metricas.productosEnStock}</div>
                <div className={s.kpiSub}>
                  <span>{metricas.unidadesTotales} unidades disponibles</span>
                  <span>de {metricas.productosTotales} productos</span>
                </div>
              </div>
              <div className={s.progressTrack}>
                <div
                  className={s.progressFill}
                  style={{ width: `${pctEnStock}%`, background: 'var(--accent-green)' }}
                />
              </div>
            </article>

            <article className={s.kpiCard}>
              <div className={s.kpiTop}>
                <span className={s.kpiLabel}>Faltantes (Sin Stock)</span>
                <span className={`${s.badge} ${metricas.productosFaltantes > 0 ? s.badgeRed : s.badgeGreen}`}>
                  {metricas.productosFaltantes > 0 ? 'Requiere reposición' : 'Al día'}
                </span>
              </div>
              <div>
                <div className={s.kpiValue}>{metricas.productosFaltantes}</div>
                <div className={s.kpiSub}>
                  <span>{metricas.productosStockBajo} con stock bajo (≤5)</span>
                  <button
                    type="button"
                    className={`${s.btn} ${s.btnSecondary} ${s.btnSmall}`}
                    onClick={() => {
                      setFiltroStock('faltantes');
                      irVista('inventario');
                    }}
                  >
                    Reabastecer →
                  </button>
                </div>
              </div>
              <div className={s.progressTrack}>
                <div
                  className={s.progressFill}
                  style={{
                    width: `${metricas.productosTotales > 0 ? Math.round((metricas.productosFaltantes / metricas.productosTotales) * 100) : 0}%`,
                    background: 'var(--accent-red)',
                  }}
                />
              </div>
            </article>
          </section>

          {cargando ? (
            <div className={s.emptyState}>Cargando datos actualizados del tablero…</div>
          ) : (
            <>
              {/* VISTA 1: RESUMEN GENERAL */}
              {vista === 'resumen' && (
                <>
                  <section className={s.chartsGrid}>
                    <div className={s.panelCard}>
                      <div className={s.panelHeader}>
                        <div>
                          <h2 className={s.panelTitle}>Locales y Resumen de Productos</h2>
                          <p className={s.panelSubtitle}>
                            {esAdmin
                              ? 'Ventas totales, stock disponible y faltantes por sucursal'
                              : 'Estado operativo de tu sucursal asignada'}
                          </p>
                        </div>
                        {!esAdmin && (
                          <button
                            type="button"
                            className={`${s.btn} ${s.btnSecondary} ${s.btnSmall}`}
                            onClick={() => irVista('explorar')}
                          >
                            Consultar otra sucursal →
                          </button>
                        )}
                      </div>

                      <div className={s.branchCards}>
                        {listaSucursalesResumen.map((loc) => (
                          <div className={s.branchStatRow} key={loc.id}>
                            <div className={s.branchStatTop}>
                              <div>
                                <strong>{loc.nombre}</strong>
                                {!loc.activa && (
                                  <span className={`${s.badge} ${s.badgeAmber}`} style={{ marginLeft: 8 }}>
                                    Inactiva
                                  </span>
                                )}
                              </div>
                              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                <span className={`${s.badge} ${s.badgeGreen}`}>
                                  Ventas: {pesos(loc.metricas.ventasTotalesCentavos)}
                                </span>
                                <span className={`${s.badge} ${s.badgeBlue}`}>
                                  En stock: {loc.metricas.productosEnStock}
                                </span>
                                <span
                                  className={`${s.badge} ${loc.metricas.productosFaltantes > 0 ? s.badgeRed : s.badgeGreen}`}
                                >
                                  Faltantes: {loc.metricas.productosFaltantes}
                                </span>
                              </div>
                            </div>
                            <div className={s.kpiSub}>
                              <span>
                                {loc.metricas.unidadesTotales} unidades totales · {loc.metricas.pedidosActivos} pedidos activos
                              </span>
                              {esAdmin && (
                                <button
                                  type="button"
                                  className={`${s.btn} ${s.btnSecondary} ${s.btnSmall}`}
                                  onClick={() => {
                                    setSucursalFiltroAdmin(loc.id);
                                    irVista('inventario');
                                  }}
                                >
                                  Gestionar stock
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className={s.panelCard}>
                      <div className={s.panelHeader}>
                        <div>
                          <h2 className={s.panelTitle}>Distribución de Stock</h2>
                          <p className={s.panelSubtitle}>Clic en un estado para filtrar inventario</p>
                        </div>
                      </div>
                      <div className={s.donutLayout}>
                        <div className={s.donutWrap}>
                          <svg viewBox="0 0 140 140" width="146" height="146" aria-hidden="true">
                            <circle
                              cx="70"
                              cy="70"
                              r="54"
                              fill="transparent"
                              stroke="var(--bg-elevated)"
                              strokeWidth="15"
                            />
                            {segOptimo > 0 && (
                              <circle
                                cx="70"
                                cy="70"
                                r="54"
                                fill="transparent"
                                stroke="var(--accent-green)"
                                strokeWidth="15"
                                strokeDasharray={`${segOptimo} ${circunferenciaDonut}`}
                                strokeDashoffset={0}
                                transform="rotate(-90 70 70)"
                              />
                            )}
                            {segBajo > 0 && (
                              <circle
                                cx="70"
                                cy="70"
                                r="54"
                                fill="transparent"
                                stroke="var(--accent-amber)"
                                strokeWidth="15"
                                strokeDasharray={`${segBajo} ${circunferenciaDonut}`}
                                strokeDashoffset={-segOptimo}
                                transform="rotate(-90 70 70)"
                              />
                            )}
                            {segFaltante > 0 && (
                              <circle
                                cx="70"
                                cy="70"
                                r="54"
                                fill="transparent"
                                stroke="var(--accent-red)"
                                strokeWidth="15"
                                strokeDasharray={`${segFaltante} ${circunferenciaDonut}`}
                                strokeDashoffset={-(segOptimo + segBajo)}
                                transform="rotate(-90 70 70)"
                              />
                            )}
                          </svg>
                          <div className={s.donutCenter}>
                            <span className={s.donutPct}>{pctEnStock}%</span>
                            <span className={s.donutLbl}>Con stock</span>
                          </div>
                        </div>

                        <div className={s.legendList}>
                          <button
                            type="button"
                            className={s.legendRow}
                            onClick={() => {
                              setFiltroStock('en_stock');
                              irVista('inventario');
                            }}
                          >
                            <span>
                              <span className={s.legendDot} style={{ background: 'var(--accent-green)' }}/>
                              Stock óptimo (&gt;5 u.)
                            </span>
                            <strong>{optimosCount}</strong>
                          </button>
                          <button
                            type="button"
                            className={s.legendRow}
                            onClick={() => {
                              setFiltroStock('en_stock');
                              irVista('inventario');
                            }}
                          >
                            <span>
                              <span className={s.legendDot} style={{ background: 'var(--accent-amber)' }}/>
                              Stock bajo (1–5 u.)
                            </span>
                            <strong>{metricas.productosStockBajo}</strong>
                          </button>
                          <button
                            type="button"
                            className={s.legendRow}
                            onClick={() => {
                              setFiltroStock('faltantes');
                              irVista('inventario');
                            }}
                          >
                            <span>
                              <span className={s.legendDot} style={{ background: 'var(--accent-red)' }}/>
                              Faltantes (0 u.)
                            </span>
                            <strong>{metricas.productosFaltantes}</strong>
                          </button>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Faltantes / Reabastecimiento Rápido */}
                  <section className={s.panelCard}>
                    <div className={s.panelHeader}>
                      <div>
                        <h2 className={s.panelTitle}>Reabastecimiento Rápido de Faltantes y Stock Bajo</h2>
                        <p className={s.panelSubtitle}>
                          Productos agotados o próximos a agotarse en {nombreEntidadVisible}
                        </p>
                      </div>
                      <button
                        type="button"
                        className={`${s.btn} ${s.btnSecondary} ${s.btnSmall}`}
                        onClick={() => {
                          setFiltroStock('todos');
                          irVista('inventario');
                        }}
                      >
                        Ver inventario completo →
                      </button>
                    </div>

                    {productosAlcance.filter((p) => p.stock <= 5).length === 0 ? (
                      <p className={s.panelSubtitle}>
                        Todos los productos tienen stock óptimo en este momento.
                      </p>
                    ) : (
                      <div className={s.tableWrap}>
                        <table className={s.dataTable}>
                          <thead>
                            <tr>
                              <th>Producto</th>
                              <th>Local / Sucursal</th>
                              <th>Estado de Stock</th>
                              <th>Reabastecer Stock</th>
                            </tr>
                          </thead>
                          <tbody>
                            {productosAlcance
                              .filter((p) => p.stock <= 5)
                              .map((p) => (
                                <tr key={p.id}>
                                  <td>
                                    <div className={s.cellTitle}>{p.nombre}</div>
                                    <div className={s.cellSub}>{pesos(p.precioCentavos)}</div>
                                  </td>
                                  <td>{p.cooperativaNombre}</td>
                                  <td>
                                    {p.stock === 0 ? (
                                      <span className={`${s.badge} ${s.badgeRed}`}>Faltante · Sin stock</span>
                                    ) : (
                                      <span className={`${s.badge} ${s.badgeAmber}`}>Stock bajo · {p.stock} u.</span>
                                    )}
                                  </td>
                                  <td>
                                    <ControlReabastecer
                                      producto={p}
                                      ocupado={ocupadoId === p.id}
                                      onSumar={(prod, n) => void reabastecerProducto(prod, n)}
                                    />
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {/* Últimos Pedidos y Envíos */}
                  <section className={s.panelCard}>
                    <div className={s.panelHeader}>
                      <div>
                        <h2 className={s.panelTitle}>Últimos Pedidos y Envíos</h2>
                        <p className={s.panelSubtitle}>Cliente, productos solicitados, total y estado de entrega</p>
                      </div>
                      <button
                        type="button"
                        className={`${s.btn} ${s.btnSecondary} ${s.btnSmall}`}
                        onClick={() => irVista('pedidos')}
                      >
                        Ver todos los pedidos ({pedidosAlcance.length}) →
                      </button>
                    </div>

                    {pedidosAlcance.length === 0 ? (
                      <p className={s.panelSubtitle}>Todavía no hay pedidos registrados para esta selección.</p>
                    ) : (
                      <div className={s.ordersGrid}>
                        {pedidosAlcance.slice(0, 4).map((pedido) => (
                          <article className={s.orderCard} key={pedido.id}>
                            <div className={s.orderHeader}>
                              <div>
                                <div className={s.cellTitle}>
                                  Pedido #{pedido.id.slice(0, 8)} · {pedido.cooperativaNombre}
                                </div>
                                <div className={s.cellSub}>
                                  {new Date(pedido.creadoEn).toLocaleString('es-AR')}
                                </div>
                              </div>
                              <span className={badgeEstadoPedido(pedido.estado)}>
                                {textoEstadoEnvio(pedido.estado)}
                              </span>
                            </div>

                            <div className={s.clientBox}>
                              <span className={s.cellSub}>Cliente y contacto de envío</span>
                              <strong>{pedido.comprador.nombre}</strong>
                              <span className={s.cellSub}>{pedido.comprador.contacto}</span>
                            </div>

                            <ul className={s.itemsList}>
                              {pedido.lineas.map((l) => (
                                <li className={s.itemLine} key={l.productoId}>
                                  <span>
                                    <strong>{l.cantidad}×</strong> {l.nombreProducto}
                                  </span>
                                  <span>{pesos(l.precioUnitarioCentavos * l.cantidad)}</span>
                                </li>
                              ))}
                            </ul>

                            <div className={s.orderFooter}>
                              <div>
                                <span className={s.cellSub}>Total del pedido</span>
                                <div className={s.orderTotal}>{pesos(pedido.totalCentavos)}</div>
                              </div>
                              <div className={s.orderActions}>
                                {acciones[pedido.estado].map((sig) => (
                                  <button
                                    key={sig}
                                    type="button"
                                    disabled={ocupadoId === pedido.id}
                                    className={`${s.btn} ${sig === 'cancelado' ? s.btnDanger : s.btnPrimary} ${s.btnSmall}`}
                                    onClick={() => void cambiarEstadoPedido(pedido, sig)}
                                  >
                                    {ETIQUETAS_ACCION[sig]}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}

              {/* VISTA 2: INVENTARIO Y REABASTECIMIENTO */}
              {vista === 'inventario' && (
                <>
                  <div className={s.workspaceBar}>
                    <div className={s.segmentedTabs} role="tablist" aria-label="Filtrar estado de stock">
                      <button
                        type="button"
                        className={`${s.segBtn} ${filtroStock === 'todos' ? s.segBtnActive : ''}`}
                        onClick={() => setFiltroStock('todos')}
                      >
                        Todos ({productosAlcance.length})
                      </button>
                      <button
                        type="button"
                        className={`${s.segBtn} ${filtroStock === 'en_stock' ? s.segBtnActive : ''}`}
                        onClick={() => setFiltroStock('en_stock')}
                      >
                        En stock ({metricas.productosEnStock})
                      </button>
                      <button
                        type="button"
                        className={`${s.segBtn} ${filtroStock === 'faltantes' ? s.segBtnActive : ''}`}
                        onClick={() => setFiltroStock('faltantes')}
                      >
                        Faltantes · Sin stock ({metricas.productosFaltantes})
                      </button>
                    </div>
                  </div>

                  {productosFiltrados.length === 0 ? (
                    <div className={s.emptyState}>
                      No hay productos que coincidan con el filtro seleccionado.
                    </div>
                  ) : (
                    <div className={s.tableWrap}>
                      <table className={s.dataTable} aria-label="Inventario y reabastecimiento">
                        <thead>
                          <tr>
                            <th>Producto</th>
                            <th>Local / Sucursal</th>
                            <th>Precio Vigente</th>
                            <th>Disponibilidad</th>
                            <th>Reabastecer Stock</th>
                          </tr>
                        </thead>
                        <tbody>
                          {productosFiltrados.map((p) => {
                            const nivel = clasificarStock(p.stock);
                            return (
                              <tr key={p.id}>
                                <td>
                                  <div className={s.cellTitle}>{p.nombre}</div>
                                  <div className={s.cellSub}>
                                    {p.activo ? 'Publicado en tienda' : 'Pausado / Inactivo'}
                                    {p.unidad ? ` · ${p.unidad}` : ''}
                                  </div>
                                </td>
                                <td>{p.cooperativaNombre}</td>
                                <td>
                                  <strong>{pesos(p.precioCentavos)}</strong>
                                  {p.descuentoPb > 0 && (
                                    <div className={s.cellSub}>Descuento −{p.descuentoPb / 100}%</div>
                                  )}
                                </td>
                                <td>
                                  {nivel === 'faltante' ? (
                                    <span className={`${s.badge} ${s.badgeRed}`}>Faltante · Sin stock</span>
                                  ) : nivel === 'bajo' ? (
                                    <span className={`${s.badge} ${s.badgeAmber}`}>Stock bajo · {p.stock} u.</span>
                                  ) : (
                                    <span className={`${s.badge} ${s.badgeGreen}`}>En stock · {p.stock} u.</span>
                                  )}
                                </td>
                                <td>
                                  <ControlReabastecer
                                    producto={p}
                                    ocupado={ocupadoId === p.id}
                                    onSumar={(prod, n) => void reabastecerProducto(prod, n)}
                                  />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}

              {/* VISTA 3: PEDIDOS Y ENVÍOS */}
              {vista === 'pedidos' && (
                <>
                  <div className={s.workspaceBar}>
                    <div className={s.segmentedTabs} role="tablist" aria-label="Filtrar estado de pedidos">
                      {[
                        { id: '', texto: `Todos (${pedidosAlcance.length})` },
                        { id: 'pendiente', texto: `Pendientes (${metricas.pedidosPendientes})` },
                        { id: 'confirmado', texto: `Confirmados / En envío (${metricas.pedidosConfirmados})` },
                        { id: 'entregado', texto: `Entregados (${metricas.pedidosEntregados})` },
                        { id: 'cancelado', texto: `Cancelados (${metricas.pedidosCancelados})` },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          className={`${s.segBtn} ${filtroEstadoPedido === tab.id ? s.segBtnActive : ''}`}
                          onClick={() => setFiltroEstadoPedido(tab.id)}
                        >
                          {tab.texto}
                        </button>
                      ))}
                    </div>
                  </div>

                  {pedidosFiltrados.length === 0 ? (
                    <div className={s.emptyState}>
                      No se encontraron pedidos para los criterios seleccionados.
                    </div>
                  ) : (
                    <div className={s.ordersGrid}>
                      {pedidosFiltrados.map((pedido) => (
                        <article className={s.orderCard} key={pedido.id}>
                          <div className={s.orderHeader}>
                            <div>
                              <div className={s.cellTitle}>
                                Pedido #{pedido.id.slice(0, 8)} · {pedido.cooperativaNombre}
                              </div>
                              <div className={s.cellSub}>
                                {new Date(pedido.creadoEn).toLocaleString('es-AR')}
                              </div>
                            </div>
                            <span className={badgeEstadoPedido(pedido.estado)}>
                              {textoEstadoEnvio(pedido.estado)}
                            </span>
                          </div>

                          <div className={s.clientBox}>
                            <span className={s.cellSub}>Cliente</span>
                            <strong>{pedido.comprador.nombre}</strong>
                            <span className={s.cellSub}>Contacto: {pedido.comprador.contacto}</span>
                          </div>

                          <div>
                            <div className={s.cellSub} style={{ marginBottom: 6 }}>
                              Productos solicitados ({pedido.lineas.length})
                            </div>
                            <ul className={s.itemsList}>
                              {pedido.lineas.map((l) => (
                                <li className={s.itemLine} key={l.productoId}>
                                  <span>
                                    <strong>{l.cantidad}×</strong> {l.nombreProducto}
                                    {l.descuentoPb > 0 ? ` (−${l.descuentoPb / 100}%)` : ''}
                                  </span>
                                  <span>{pesos(l.precioUnitarioCentavos * l.cantidad)}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className={s.orderFooter}>
                            <div>
                              <span className={s.cellSub}>Total oficial</span>
                              <div className={s.orderTotal}>{pesos(pedido.totalCentavos)}</div>
                            </div>
                            <div className={s.orderActions}>
                              {acciones[pedido.estado].map((sig) => (
                                <button
                                  key={sig}
                                  type="button"
                                  disabled={ocupadoId === pedido.id}
                                  className={`${s.btn} ${sig === 'cancelado' ? s.btnDanger : s.btnPrimary} ${s.btnSmall}`}
                                  onClick={() => void cambiarEstadoPedido(pedido, sig)}
                                >
                                  {ETIQUETAS_ACCION[sig]}
                                </button>
                              ))}
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* VISTA 4: BUSCAR PRODUCTOS EN OTRAS SUCURSALES */}
              {vista === 'explorar' && (
                <>
                  <section className={s.panelCard}>
                    <div className={s.panelHeader}>
                      <div>
                        <h2 className={s.panelTitle}>Consulta de Productos por Sucursal</h2>
                        <p className={s.panelSubtitle}>
                          Consultá qué productos ofrece cada sucursal y si están en stock o sin stock (solo lectura pública, preservando la privacidad de cada local)
                        </p>
                      </div>
                    </div>

                    <div className={s.workspaceBar}>
                      <div className={s.headerControls} style={{ flex: 1 }}>
                        <select
                          aria-label="Sucursal a consultar"
                          className={`${s.selectControl} ${s.headerSelect}`}
                          value={sucursalExplorar}
                          onChange={(e) => setSucursalExplorar(e.target.value)}
                        >
                          <option value="">Todas las sucursales ({sucursalesPublicas.length})</option>
                          {sucursalesPublicas.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nombre}
                            </option>
                          ))}
                        </select>

                        <input
                          type="search"
                          aria-label="Buscar producto por nombre en sucursales"
                          className={s.searchInput}
                          style={{ maxWidth: 320 }}
                          placeholder="Ej: Quinua, Miel, Café, Tejido…"
                          value={busquedaExplorar}
                          onChange={(e) => setBusquedaExplorar(e.target.value)}
                        />
                      </div>

                      <div className={s.segmentedTabs}>
                        <button
                          type="button"
                          className={`${s.segBtn} ${disponibilidadExplorar === 'todos' ? s.segBtnActive : ''}`}
                          onClick={() => setDisponibilidadExplorar('todos')}
                        >
                          Todos
                        </button>
                        <button
                          type="button"
                          className={`${s.segBtn} ${disponibilidadExplorar === 'disponibles' ? s.segBtnActive : ''}`}
                          onClick={() => setDisponibilidadExplorar('disponibles')}
                        >
                          En stock
                        </button>
                        <button
                          type="button"
                          className={`${s.segBtn} ${disponibilidadExplorar === 'agotados' ? s.segBtnActive : ''}`}
                          onClick={() => setDisponibilidadExplorar('agotados')}
                        >
                          Sin stock
                        </button>
                      </div>
                    </div>
                  </section>

                  {catalogoEntreSucursales.length === 0 ? (
                    <div className={s.emptyState}>
                      No se encontraron productos en las sucursales para esa búsqueda.
                    </div>
                  ) : (
                    <div className={s.catalogGrid}>
                      {catalogoEntreSucursales.map((prod) => (
                        <article className={s.catalogCard} key={prod.id}>
                          <div className={s.kpiTop}>
                            <span className={`${s.badge} ${s.badgeBlue}`}>{prod.cooperativaNombre}</span>
                            <span className={`${s.badge} ${prod.disponible ? s.badgeGreen : s.badgeRed}`}>
                              {prod.disponible ? 'En stock' : 'Sin stock'}
                            </span>
                          </div>
                          <div className={s.cellTitle} style={{ fontSize: 15 }}>
                            {prod.nombre}
                          </div>
                          <div className={s.kpiSub}>
                            <strong style={{ fontSize: 17, color: 'var(--text-primary)' }}>
                              {pesos(total([{ ...prod, cantidad: 1 }]))}
                            </strong>
                            {prod.descuentoPb > 0 && (
                              <span className={`${s.badge} ${s.badgeAmber}`}>
                                −{prod.descuentoPb / 100}%
                              </span>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
