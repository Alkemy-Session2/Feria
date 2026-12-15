import { Ilustracion } from './Ilustracion';
import { useState } from 'react';
import { api, Fallo } from '../shared/api';
import type { Cooperativa, Pagina, Propio } from '../shared/model';
import { Consulta, Paginador } from '../shared/ui';
import { useAccion } from '../shared/useAccion';
import { pesos, texto, centesimas } from '../shared/valores';

const ruta = '/cooperativa/productos';

function decimal(n: number) {
  return Math.floor(n / 100) + ',' + String(n % 100).padStart(2, '0');
}

function Editor({ producto, cerrar }: { producto: Propio | null; cerrar: (mensaje: string) => void }) {
  const { ejecutar, ocupado, error, alerta } = useAccion();
  const conflicto = error instanceof Fallo && error.code === 'PRODUCT_VERSION_CONFLICT';
  return <form className="caja estrecha" onSubmit={e => {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    ejecutar(async () => {
      const nombre = texto(String(datos.get('nombre')));
      const precioCentavos = centesimas(String(datos.get('precio')));
      const descuentoPb = centesimas(String(datos.get('descuento')));
      if (!precioCentavos || descuentoPb > 10000) {
        throw new Fallo('rango', 'El precio debe ser mayor que cero y el descuento de 0 a 100%.');
      }
      await api(ruta + (producto ? '/' + producto.id : ''), producto ? 'PATCH' : 'POST', {
        nombre, precioCentavos, descuentoPb, activo: datos.has('activo'),
        stock: Number(datos.get('stock')), version: producto?.version,
      });
      cerrar(producto ? 'Cambios guardados.' : 'Producto creado.');
    });
  }}>
    <h2>{producto ? 'Editar producto' : 'Nuevo producto'}</h2>
    <fieldset disabled={ocupado || conflicto}>
      <label>Nombre<input required name="nombre" defaultValue={producto?.nombre}/></label>
      <label>Precio en pesos<input required name="precio" inputMode="decimal" defaultValue={producto && decimal(producto.precioCentavos) || ''}/></label>
      <label>Descuento (%)<input required name="descuento" inputMode="decimal" defaultValue={decimal(producto?.descuentoPb ?? 0)}/></label>
      <label>Stock<input required name="stock" type="number" min="0" max="1000000000" defaultValue={producto?.stock ?? 0}/></label>
      <label><input name="activo" type="checkbox" defaultChecked={producto?.activo ?? true}/> Activo</label>
      <button>{ocupado ? 'Guardando…' : 'Guardar producto'}</button>
    </fieldset>
    {alerta}
    <button type="button" disabled={ocupado} className="simple" onClick={() => cerrar(conflicto ? 'Revisá los datos vigentes antes de editar nuevamente.' : '')}>
      {conflicto ? 'Actualizar productos' : 'Volver al listado'}
    </button>
  </form>;
}

export function Productos({ id }: { id: string }) {
  const [desde, ir] = useState(0);
  const [filtro, elegir] = useState('');
  const [editor, editar] = useState<Propio | null>();
  const [aviso, avisar] = useState('');
  return <Consulta<{ data: Cooperativa[] }> ruta="/cooperativas">{({ data }) => {
    const activa = data.some(c => c.id === id);
    if (activa && editor !== undefined) return <Editor producto={editor} cerrar={m => {
      editar(undefined);
      avisar(m);
    }}/>;
    return <>
      <div className="fila"><h2>Mis productos</h2>
        {activa ? <button onClick={() => editar(null)}>Nuevo producto</button> :
          <p>Cooperativa inactiva · Solo lectura</p>}
      </div>
      {aviso && <p role="status">{aviso}</p>}
      <label>Filtrar esta página<select value={filtro} onChange={e => elegir(e.target.value)}>
        <option value="">Todos</option><option>Activos</option><option>Inactivos</option><option>Agotados</option>
      </select></label>
      <Consulta<Pagina<Propio>> ruta={ruta + '?limite=12&desplazamiento=' + desde}>{pagina => {
        const visibles = pagina.data.filter(p => !filtro || (filtro === 'Agotados' ? p.stock === 0 : p.activo === (filtro === 'Activos')));
        return <>
          {!visibles.length && <p>Sin productos para esta selección.</p>}
          {visibles.length > 0 && <div className="caja inventario">
            <table aria-label="Productos de la cooperativa">
              <thead><tr>
                <th>Producto</th><th>Precio</th><th>Descuento</th><th>Stock</th><th>Estado</th>
                {activa && <th>Acciones</th>}
              </tr></thead>
              <tbody>{visibles.map(p => <tr key={p.id}>
                <th scope="row"><div><Ilustracion nombre={p.nombre}/>{p.nombre}</div></th>
                <td data-label="Precio" className="importe">{pesos(p.precioCentavos)}</td>
                <td data-label="Descuento">{p.descuentoPb / 100}%</td>
                <td data-label="Stock">{p.stock || 'Agotado'}</td>
                <td data-label="Estado"><span className={p.activo ? 'activo' : 'inactivo'}>{p.activo ? 'Activo' : 'Inactivo'}</span></td>
                {activa && <td><button className="secundario" onClick={() => editar(p)}>Editar</button></td>}
              </tr>)}</tbody>
            </table>
          </div>}
          <Paginador pagina={pagina.paginacion} ir={ir}/>
        </>;
      }}</Consulta>
    </>;
  }}</Consulta>;
}
