import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { type FieldValues, type Path, type UseFormSetError, useForm } from 'react-hook-form';
import { Salir } from '../auth/Sesion';
import {
  adminCooperativasUrl,
  adminRestablecimientosUrl,
  adminUsuariosUrl,
  api,
  Fallo,
  mensaje,
} from '../shared/api';
import { Icono } from '../shared/Icono';
import type {
  CooperativaAdmin,
  Sesion,
  UsuarioCooperativaAdmin,
} from '../shared/model';
import {
  type CrearCooperativaValores,
  crearCooperativaSchema,
  type CrearUsuarioCooperativaValores,
  crearUsuarioCooperativaSchema,
  type EditarCooperativaValores,
  editarCooperativaSchema,
  type RestablecimientoValores,
  restablecimientoSchema,
} from './admin.schema';

const CAMPOS_COOP_CREAR = new Set<keyof CrearCooperativaValores & string>(['nombre', 'activa']);
const CAMPOS_COOP_EDITAR = new Set<keyof EditarCooperativaValores & string>(['nombre']);
const CAMPOS_USUARIO_COOP = new Set<keyof CrearUsuarioCooperativaValores & string>([
  'cooperativaId', 'correo', 'clave', 'nombre', 'apellido', 'telefono',
]);

function ordenarCooperativas(lista: CooperativaAdmin[]): CooperativaAdmin[] {
  return [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

function aplicarErroresServidor<T extends FieldValues>(
  error: unknown,
  campos: ReadonlySet<keyof T & string>,
  setError: UseFormSetError<T>,
  setErrorGeneral: (texto: string) => void,
  especiales: Readonly<Record<string, keyof T & string>> = {},
) {
  if (error instanceof Fallo) {
    const campoEspecial = especiales[error.code];
    if (campoEspecial) {
      setError(campoEspecial as Path<T>, { type: 'server', message: error.message });
      return;
    }
    if (error.code === 'VALIDATION_ERROR' && error.details?.length) {
      let sinCampo = '';
      for (const detalle of error.details) {
        if (campos.has(detalle.field as keyof T & string)) {
          setError(detalle.field as Path<T>, { type: 'server', message: detalle.message });
        } else {
          sinCampo = detalle.message;
        }
      }
      if (sinCampo) setErrorGeneral(sinCampo);
      return;
    }
  }
  setErrorGeneral(mensaje(error));
}

function EdicionNombreCooperativa({
  cooperativa,
  onGuardada,
  onCancelar,
}: {
  cooperativa: CooperativaAdmin;
  onGuardada: (actualizada: CooperativaAdmin) => void;
  onCancelar: () => void;
}) {
  const [errorGeneral, setErrorGeneral] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<EditarCooperativaValores>({
    resolver: zodResolver(editarCooperativaSchema),
    mode: 'onSubmit',
    defaultValues: { nombre: cooperativa.nombre },
  });

  const guardar = handleSubmit(async (valores) => {
    setErrorGeneral('');
    try {
      const respuesta = await api<{ data: CooperativaAdmin }>(
        `${adminCooperativasUrl}/${cooperativa.id}`,
        'PATCH',
        { nombre: valores.nombre },
      );
      onGuardada(respuesta.data);
    } catch (error) {
      aplicarErroresServidor(
        error,
        CAMPOS_COOP_EDITAR,
        setError,
        setErrorGeneral,
        { COOPERATIVE_NAME_CONFLICT: 'nombre' },
      );
    }
  });

  const inputId = `editar-coop-${cooperativa.id}`;
  const errorId = `error-editar-coop-${cooperativa.id}`;

  return <form className="adminEdicion" noValidate onSubmit={guardar}>
    <div className="campo">
      <label htmlFor={inputId}>Nombre</label>
      <input
        id={inputId}
        {...register('nombre')}
        maxLength={100}
        aria-invalid={errors.nombre ? 'true' : undefined}
        aria-describedby={errors.nombre ? errorId : undefined}
      />
      {errors.nombre && <span className="errorCampo" id={errorId} role="alert">{errors.nombre.message}</span>}
    </div>
    {errorGeneral && <p role="alert">{errorGeneral}</p>}
    <div className="adminEdicionAcciones">
      <button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Guardando…' : 'Guardar'}</button>
      <button type="button" className="secundario" disabled={isSubmitting} onClick={onCancelar}>Cancelar</button>
    </div>
  </form>;
}

function FormularioNuevaCooperativa({
  onCreada,
}: {
  onCreada: (creada: CooperativaAdmin) => void;
}) {
  const [errorGeneral, setErrorGeneral] = useState('');
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CrearCooperativaValores>({
    resolver: zodResolver(crearCooperativaSchema),
    mode: 'onSubmit',
    defaultValues: { nombre: '', activa: true },
  });

  const crear = handleSubmit(async (valores) => {
    setErrorGeneral('');
    try {
      const respuesta = await api<{ data: CooperativaAdmin }>(
        adminCooperativasUrl,
        'POST',
        { nombre: valores.nombre, activa: valores.activa },
      );
      reset({ nombre: '', activa: true });
      onCreada(respuesta.data);
    } catch (error) {
      aplicarErroresServidor(
        error,
        CAMPOS_COOP_CREAR,
        setError,
        setErrorGeneral,
        { COOPERATIVE_NAME_CONFLICT: 'nombre' },
      );
    }
  });

  return <form className="caja" noValidate onSubmit={crear}>
    <h3>Nueva cooperativa</h3>
    <fieldset disabled={isSubmitting}>
      <div className="campo">
        <label htmlFor="admin-coop-nombre">Nombre de la cooperativa</label>
        <input
          id="admin-coop-nombre"
          {...register('nombre')}
          maxLength={100}
          aria-invalid={errors.nombre ? 'true' : undefined}
          aria-describedby={errors.nombre ? 'error-admin-coop-nombre' : undefined}
        />
        {errors.nombre && <span className="errorCampo" id="error-admin-coop-nombre" role="alert">{errors.nombre.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="admin-coop-activa">
          <input id="admin-coop-activa" type="checkbox" {...register('activa')}/> Activa en el catálogo
        </label>
      </div>
      {errorGeneral && <p role="alert">{errorGeneral}</p>}
      <button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Creando…' : 'Crear cooperativa'}</button>
    </fieldset>
  </form>;
}

function FormularioUsuarioCooperativa({
  cooperativas,
  onCreado,
}: {
  cooperativas: CooperativaAdmin[];
  onCreado: (usuario: UsuarioCooperativaAdmin) => void;
}) {
  const [errorGeneral, setErrorGeneral] = useState('');
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CrearUsuarioCooperativaValores>({
    resolver: zodResolver(crearUsuarioCooperativaSchema),
    mode: 'onSubmit',
    defaultValues: {
      cooperativaId: '',
      correo: '',
      clave: '',
      nombre: '',
      apellido: '',
      telefono: '',
    },
  });

  const crear = handleSubmit(async (valores) => {
    setErrorGeneral('');
    try {
      const cuerpo = {
        cooperativaId: valores.cooperativaId,
        correo: valores.correo,
        clave: valores.clave,
        ...(valores.nombre ? { nombre: valores.nombre } : {}),
        ...(valores.apellido ? { apellido: valores.apellido } : {}),
        ...(valores.telefono ? { telefono: valores.telefono } : {}),
      };
      const respuesta = await api<{ data: UsuarioCooperativaAdmin }>(
        adminUsuariosUrl,
        'POST',
        cuerpo,
      );
      reset();
      onCreado(respuesta.data);
    } catch (error) {
      aplicarErroresServidor(
        error,
        CAMPOS_USUARIO_COOP,
        setError,
        setErrorGeneral,
        {
          EMAIL_ALREADY_EXISTS: 'correo',
          COOPERATIVE_NOT_FOUND: 'cooperativaId',
        },
      );
    }
  });

  return <form className="caja" noValidate onSubmit={crear}>
    <h3>Nuevo usuario de cooperativa</h3>
    <fieldset disabled={isSubmitting}>
      <div className="campo">
        <label htmlFor="admin-usr-coop">Cooperativa</label>
        <select
          id="admin-usr-coop"
          {...register('cooperativaId')}
          aria-invalid={errors.cooperativaId ? 'true' : undefined}
          aria-describedby={errors.cooperativaId ? 'error-admin-usr-coop' : undefined}
        >
          <option value="">Seleccioná una cooperativa</option>
          {cooperativas.map((c) => (
            <option key={c.id} value={c.id}>{c.nombre}{c.activa ? '' : ' (inactiva)'}</option>
          ))}
        </select>
        {errors.cooperativaId && <span className="errorCampo" id="error-admin-usr-coop" role="alert">{errors.cooperativaId.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="admin-usr-correo">Correo electrónico</label>
        <input
          id="admin-usr-correo"
          type="email"
          maxLength={254}
          {...register('correo')}
          aria-invalid={errors.correo ? 'true' : undefined}
          aria-describedby={errors.correo ? 'error-admin-usr-correo' : undefined}
        />
        {errors.correo && <span className="errorCampo" id="error-admin-usr-correo" role="alert">{errors.correo.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="admin-usr-clave">Contraseña</label>
        <input
          id="admin-usr-clave"
          type="password"
          autoComplete="new-password"
          {...register('clave')}
          aria-invalid={errors.clave ? 'true' : undefined}
          aria-describedby={errors.clave ? 'error-admin-usr-clave' : undefined}
        />
        {errors.clave && <span className="errorCampo" id="error-admin-usr-clave" role="alert">{errors.clave.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="admin-usr-nombre">Nombre (opcional)</label>
        <input
          id="admin-usr-nombre"
          maxLength={100}
          {...register('nombre')}
          aria-invalid={errors.nombre ? 'true' : undefined}
          aria-describedby={errors.nombre ? 'error-admin-usr-nombre' : undefined}
        />
        {errors.nombre && <span className="errorCampo" id="error-admin-usr-nombre" role="alert">{errors.nombre.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="admin-usr-apellido">Apellido (opcional)</label>
        <input
          id="admin-usr-apellido"
          maxLength={100}
          {...register('apellido')}
          aria-invalid={errors.apellido ? 'true' : undefined}
          aria-describedby={errors.apellido ? 'error-admin-usr-apellido' : undefined}
        />
        {errors.apellido && <span className="errorCampo" id="error-admin-usr-apellido" role="alert">{errors.apellido.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="admin-usr-telefono">Teléfono (opcional)</label>
        <input
          id="admin-usr-telefono"
          type="tel"
          maxLength={30}
          {...register('telefono')}
          aria-invalid={errors.telefono ? 'true' : undefined}
          aria-describedby={errors.telefono ? 'error-admin-usr-telefono' : undefined}
        />
        {errors.telefono && <span className="errorCampo" id="error-admin-usr-telefono" role="alert">{errors.telefono.message}</span>}
      </div>
      {errorGeneral && <p role="alert">{errorGeneral}</p>}
      <button type="submit" disabled={isSubmitting || cooperativas.length === 0}>
        {isSubmitting ? 'Creando…' : 'Crear usuario'}
      </button>
    </fieldset>
  </form>;
}

/** Genera un enlace de restablecimiento y lo muestra una sola vez para que el admin lo entregue. */
function FormularioRestablecimiento() {
  const [enlace, setEnlace] = useState<{ url: string; correo: string; expiraEn: string }>();
  const [copiado, setCopiado] = useState(false);
  const [errorGeneral, setErrorGeneral] = useState('');
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RestablecimientoValores>({
    resolver: zodResolver(restablecimientoSchema),
    mode: 'onSubmit',
    defaultValues: { correo: '' },
  });

  const generar = handleSubmit(async (valores) => {
    setErrorGeneral('');
    setEnlace(undefined);
    setCopiado(false);
    try {
      const respuesta = await api<{ data: { token: string; expiraEn: string } }>(
        adminRestablecimientosUrl,
        'POST',
        { correo: valores.correo },
      );
      const url = `${location.origin}${location.pathname}#/restablecer?token=${respuesta.data.token}`;
      setEnlace({ url, correo: valores.correo, expiraEn: respuesta.data.expiraEn });
      reset({ correo: '' });
    } catch (error) {
      aplicarErroresServidor(error, new Set(['correo'] as const), setError, setErrorGeneral, { USER_NOT_FOUND: 'correo' });
    }
  });

  return <form className="caja" noValidate onSubmit={generar}>
    <h3>Restablecer contraseña</h3>
    <p>Generá un enlace de un solo uso, válido por 30 minutos, y entregáselo al usuario por un canal propio.</p>
    <fieldset disabled={isSubmitting}>
      <div className="campo">
        <label htmlFor="admin-restablecer-correo">Correo de la cuenta</label>
        <input
          id="admin-restablecer-correo"
          type="email"
          autoComplete="off"
          maxLength={254}
          {...register('correo')}
          aria-invalid={errors.correo ? 'true' : undefined}
        />
        {errors.correo && <span className="errorCampo" role="alert">{errors.correo.message}</span>}
      </div>
      {errorGeneral && <p role="alert">{errorGeneral}</p>}
      <button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Generando…' : 'Generar enlace'}</button>
    </fieldset>
    {enlace && <div role="status">
      <p>Enlace para {enlace.correo}, vence a las {new Date(enlace.expiraEn).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}. Solo se muestra ahora.</p>
      <div className="campo">
        <label htmlFor="admin-restablecer-enlace">Enlace de restablecimiento</label>
        <input id="admin-restablecer-enlace" readOnly value={enlace.url} onFocus={(e) => e.currentTarget.select()}/>
      </div>
      <button type="button" className="secundario" onClick={() => {
        void navigator.clipboard?.writeText(enlace.url).then(() => setCopiado(true), () => setCopiado(false));
      }}>{copiado ? 'Enlace copiado' : 'Copiar enlace'}</button>
    </div>}
  </form>;
}

export function Admin({ sesion, salir }: { sesion: Sesion; salir: () => void }) {
  const [cooperativas, setCooperativas] = useState<CooperativaAdmin[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');
  const [recarga, setRecarga] = useState(0);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [ocupadoId, setOcupadoId] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');
  const [errorAccion, setErrorAccion] = useState('');

  useEffect(() => {
    let activo = true;
    async function cargar() {
      try {
        const respuesta = await api<{ data: CooperativaAdmin[] }>(adminCooperativasUrl);
        if (!activo) return;
        setCooperativas(ordenarCooperativas(respuesta.data));
        setErrorCarga('');
      } catch (error) {
        if (!activo) return;
        setErrorCarga(mensaje(error));
      } finally {
        if (activo) setCargando(false);
      }
    }
    void cargar();
    return () => { activo = false; };
  }, [recarga]);

  function reintentarCarga() {
    setCargando(true);
    setErrorCarga('');
    setRecarga((actual) => actual + 1);
  }

  async function alternarActiva(cooperativa: CooperativaAdmin) {
    setOcupadoId(cooperativa.id);
    setAviso('');
    setErrorAccion('');
    try {
      const respuesta = await api<{ data: CooperativaAdmin }>(
        `${adminCooperativasUrl}/${cooperativa.id}`,
        'PATCH',
        { activa: !cooperativa.activa },
      );
      const actualizada = respuesta.data;
      setCooperativas((actuales) =>
        ordenarCooperativas(actuales.map((c) => (c.id === actualizada.id ? actualizada : c))));
      setAviso(
        `Cooperativa ${actualizada.nombre} ${actualizada.activa ? 'activada' : 'desactivada'}.`,
      );
    } catch (error) {
      setErrorAccion(mensaje(error));
    } finally {
      setOcupadoId(null);
    }
  }

  return <>
    <nav className="panel caja" aria-label="Administración">
      <a href="#/admin"><Icono tipo="feria"/>Feria Andina · Administración</a>
      <a href="#/dashboard">Dashboard</a>
      <Salir salir={salir}/>
    </nav>
    <div className="introduccion">
      <h2>Panel de administración</h2>
      <p>Sesión iniciada como {sesion.usuario.correo}. Gestioná cooperativas y creá sus cuentas.</p>
    </div>

    {aviso && <p role="status">{aviso}</p>}
    {errorAccion && <p role="alert">{errorAccion}</p>}

    <section className="caja inventario adminBloque">
      <div className="fila adminCabecera">
        <h3>Cooperativas</h3>
      </div>
      {cargando ? <p>Cargando cooperativas…</p> : errorCarga ? <>
        <p role="alert">{errorCarga}</p>
        <button type="button" className="secundario" onClick={reintentarCarga}>Reintentar</button>
      </> : cooperativas.length === 0 ? <p>No hay cooperativas registradas todavía.</p> : (
        <table>
          <thead>
            <tr>
              <th>Cooperativa</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {cooperativas.map((c) => (
              <tr key={c.id}>
                <th scope="row">
                  {editandoId === c.id ? (
                    <EdicionNombreCooperativa
                      cooperativa={c}
                      onGuardada={(actualizada) => {
                        setCooperativas((actuales) =>
                          ordenarCooperativas(actuales.map((item) => (item.id === actualizada.id ? actualizada : item))));
                        setEditandoId(null);
                        setErrorAccion('');
                        setAviso(`Cooperativa renombrada a ${actualizada.nombre}.`);
                      }}
                      onCancelar={() => setEditandoId(null)}
                    />
                  ) : c.nombre}
                </th>
                <td data-label="Estado">
                  <span className={c.activa ? 'activo' : 'inactivo'}>{c.activa ? 'Activa' : 'Inactiva'}</span>
                </td>
                <td data-label="Acciones">
                  <div className="adminAcciones">
                    <button
                      type="button"
                      className="secundario"
                      disabled={editandoId === c.id || ocupadoId === c.id}
                      onClick={() => {
                        setAviso('');
                        setErrorAccion('');
                        setEditandoId(c.id);
                      }}
                    >
                      Renombrar
                    </button>
                    <button
                      type="button"
                      className={c.activa ? 'peligro' : 'secundario'}
                      disabled={ocupadoId === c.id}
                      onClick={() => void alternarActiva(c)}
                    >
                      {c.activa ? 'Desactivar' : 'Activar'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>

    <div className="columnas adminColumnas">
      <FormularioNuevaCooperativa
        onCreada={(creada) => {
          setCooperativas((actuales) => ordenarCooperativas([...actuales, creada]));
          setErrorAccion('');
          setAviso(`Cooperativa ${creada.nombre} creada.`);
        }}
      />
      <FormularioUsuarioCooperativa
        cooperativas={cooperativas}
        onCreado={(usuario) => {
          setErrorAccion('');
          setAviso(`Usuario ${usuario.correo} creado.`);
        }}
      />
    </div>
    <FormularioRestablecimiento/>
  </>;
}
