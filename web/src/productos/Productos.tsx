import { zodResolver } from '@hookform/resolvers/zod';
import { type ChangeEvent, useState } from 'react';
import { useForm } from 'react-hook-form';
import { api, Fallo, mensaje, subirImagen } from '../shared/api';
import {
  type Cooperativa,
  ETIQUETAS_RUBRO,
  type Pagina,
  type Propio,
  RUBROS_PRODUCTO,
} from '../shared/model';
import { Consulta, Paginador } from '../shared/ui';
import { pesos } from '../shared/valores';
import { ImagenProducto } from './ImagenProducto';
import {
  parsearCentesimas,
  productoFormSchema,
  type ProductoFormValores,
} from './producto.schema';

const ruta = '/cooperativa/productos';

const CAMPOS_CONOCIDOS = new Set<keyof ProductoFormValores>([
  'nombre', 'rubro', 'unidad', 'descripcion', 'imagenUrl', 'stock', 'activo',
]);

function decimal(n: number) {
  return Math.floor(n / 100) + ',' + String(n % 100).padStart(2, '0');
}

function Editor({ producto, cerrar }: { producto: Propio | null; cerrar: (mensaje: string) => void }) {
  const [errorGeneral, setErrorGeneral] = useState('');
  const [conflicto, setConflicto] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [errorImagen, setErrorImagen] = useState('');
  const [imagenVista, setImagenVista] = useState(producto?.imagenUrl ?? '');
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ProductoFormValores>({
    resolver: zodResolver(productoFormSchema),
    mode: 'onSubmit',
    defaultValues: {
      nombre: producto?.nombre ?? '',
      rubro: producto?.rubro ?? 'otros',
      unidad: producto?.unidad ?? 'unidad',
      descripcion: producto?.descripcion ?? '',
      precio: producto ? decimal(producto.precioCentavos) : '',
      descuento: decimal(producto?.descuentoPb ?? 0),
      stock: String(producto?.stock ?? 0),
      activo: producto?.activo ?? true,
      imagenUrl: producto?.imagenUrl ?? '',
    },
  });

  async function manejarArchivo(evento: ChangeEvent<HTMLInputElement>) {
    const archivo = evento.target.files?.[0];
    evento.target.value = '';
    if (!archivo) return;
    setErrorImagen('');
    setErrorGeneral('');
    setSubiendo(true);
    try {
      const url = await subirImagen(archivo);
      setValue('imagenUrl', url, { shouldValidate: true, shouldDirty: true });
      setImagenVista(url);
    } catch (error) {
      setErrorImagen(mensaje(error));
    } finally {
      setSubiendo(false);
    }
  }

  const enviar = handleSubmit(async (valores) => {
    setErrorGeneral('');
    const precioCentavos = parsearCentesimas(valores.precio);
    const descuentoPb = parsearCentesimas(valores.descuento);
    if (!precioCentavos || descuentoPb === null || descuentoPb > 10000) {
      setError('precio', { type: 'validate', message: 'Ingresá un precio mayor a cero.' });
      return;
    }

    try {
      await api(ruta + (producto ? '/' + producto.id : ''), producto ? 'PATCH' : 'POST', {
        nombre: valores.nombre,
        rubro: valores.rubro,
        unidad: valores.unidad,
        descripcion: valores.descripcion || null,
        imagenUrl: valores.imagenUrl || null,
        precioCentavos,
        descuentoPb,
        activo: valores.activo,
        stock: Number(valores.stock),
        ...(producto ? { version: producto.version } : {}),
      });
      cerrar(producto ? 'Cambios guardados.' : 'Producto creado.');
    } catch (error) {
      if (error instanceof Fallo && error.code === 'PRODUCT_VERSION_CONFLICT') {
        setConflicto(true);
        setErrorGeneral(error.message);
        return;
      }
      if (error instanceof Fallo && error.code === 'PRODUCT_NAME_CONFLICT') {
        setError('nombre', { type: 'server', message: error.message });
        return;
      }
      if (error instanceof Fallo && error.code === 'VALIDATION_ERROR' && error.details?.length) {
        let sinCampo = '';
        for (const detalle of error.details) {
          if (detalle.field === 'precioCentavos') {
            setError('precio', { type: 'server', message: detalle.message });
          } else if (detalle.field === 'descuentoPb') {
            setError('descuento', { type: 'server', message: detalle.message });
          } else if (CAMPOS_CONOCIDOS.has(detalle.field as keyof ProductoFormValores)) {
            setError(detalle.field as keyof ProductoFormValores, { type: 'server', message: detalle.message });
          } else {
            sinCampo = detalle.message;
          }
        }
        if (sinCampo) setErrorGeneral(sinCampo);
        return;
      }
      setErrorGeneral(mensaje(error));
    }
  });

  return <form className="caja estrecha" noValidate onSubmit={enviar}>
    <h2>{producto ? 'Editar producto' : 'Nuevo producto'}</h2>
    <fieldset disabled={isSubmitting || conflicto || subiendo}>
      <div className="campo">
        <label htmlFor="prod-nombre">Nombre</label>
        <input id="prod-nombre" {...register('nombre')} maxLength={100} aria-invalid={errors.nombre ? 'true' : undefined}/>
        {errors.nombre && <span className="errorCampo" role="alert">{errors.nombre.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="prod-rubro">Rubro</label>
        <select id="prod-rubro" {...register('rubro')} aria-invalid={errors.rubro ? 'true' : undefined}>
          {RUBROS_PRODUCTO.map((r) => <option key={r} value={r}>{ETIQUETAS_RUBRO[r]}</option>)}
        </select>
        {errors.rubro && <span className="errorCampo" role="alert">{errors.rubro.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="prod-unidad">Unidad / presentación</label>
        <input id="prod-unidad" {...register('unidad')} maxLength={40} aria-invalid={errors.unidad ? 'true' : undefined}/>
        {errors.unidad && <span className="errorCampo" role="alert">{errors.unidad.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="prod-descripcion">Descripción (opcional)</label>
        <textarea id="prod-descripcion" rows={3} maxLength={1000} {...register('descripcion')} aria-invalid={errors.descripcion ? 'true' : undefined}/>
        {errors.descripcion && <span className="errorCampo" role="alert">{errors.descripcion.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="prod-precio">Precio en pesos</label>
        <input id="prod-precio" inputMode="decimal" {...register('precio')} aria-invalid={errors.precio ? 'true' : undefined}/>
        {errors.precio && <span className="errorCampo" role="alert">{errors.precio.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="prod-descuento">Descuento (%)</label>
        <input id="prod-descuento" inputMode="decimal" {...register('descuento')} aria-invalid={errors.descuento ? 'true' : undefined}/>
        {errors.descuento && <span className="errorCampo" role="alert">{errors.descuento.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="prod-stock">Stock</label>
        <input id="prod-stock" type="number" min="0" max="1000000000" {...register('stock')} aria-invalid={errors.stock ? 'true' : undefined}/>
        {errors.stock && <span className="errorCampo" role="alert">{errors.stock.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="prod-imagen-archivo">Imagen del producto (opcional)</label>
        <div className="editorImagen">
          <ImagenProducto nombre={producto?.nombre || 'Producto'} imagenUrl={imagenVista || null}/>
          <div className="editorImagenControles">
            <input
              id="prod-imagen-archivo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void manejarArchivo(e)}
            />
            {imagenVista && (
              <button
                type="button"
                className="secundario"
                onClick={() => {
                  setValue('imagenUrl', '', { shouldValidate: true, shouldDirty: true });
                  setImagenVista('');
                }}
              >
                Quitar imagen
              </button>
            )}
          </div>
        </div>
        {subiendo && <p role="status">Subiendo imagen…</p>}
        {(errorImagen || errors.imagenUrl) && (
          <span className="errorCampo" role="alert">{errorImagen || errors.imagenUrl?.message}</span>
        )}
      </div>
      <div className="campo">
        <label htmlFor="prod-activo">
          <input id="prod-activo" type="checkbox" {...register('activo')}/> Activo
        </label>
      </div>
      <button type="submit">{isSubmitting ? 'Guardando…' : 'Guardar producto'}</button>
    </fieldset>
    {errorGeneral && <p role="alert">{errorGeneral}</p>}
    <button
      type="button"
      disabled={isSubmitting || subiendo}
      className="simple"
      onClick={() => cerrar(conflicto ? 'Revisá los datos vigentes antes de editar nuevamente.' : '')}
    >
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
                <th>Producto</th><th>Rubro</th><th>Precio</th><th>Descuento</th><th>Stock</th><th>Estado</th>
                {activa && <th>Acciones</th>}
              </tr></thead>
              <tbody>{visibles.map(p => <tr key={p.id}>
                <th scope="row">
                  <div>
                    <ImagenProducto nombre={p.nombre} imagenUrl={p.imagenUrl}/>
                    <span><strong>{p.nombre}</strong><small className="unidadTabla"> · {p.unidad ?? 'unidad'}</small></span>
                  </div>
                </th>
                <td data-label="Rubro">{ETIQUETAS_RUBRO[p.rubro ?? 'otros']}</td>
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
