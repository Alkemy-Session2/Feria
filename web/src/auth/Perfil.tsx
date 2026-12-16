import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { api, cambiarClaveUrl, Fallo, mensaje, perfilUrl } from '../shared/api';
import { Icono } from '../shared/Icono';
import type { Rol, Sesion } from '../shared/model';
import {
  cambiarClaveSchema,
  type CambiarClaveValores,
  crearPerfilSchema,
  type PerfilValores,
} from './perfil.schema';

const ETIQUETA_ROL: Readonly<Record<Rol, string>> = {
  comprador: 'Comprador',
  cooperativa: 'Cooperativa',
  admin: 'Administrador',
};

const CAMPOS_PERFIL = new Set<keyof PerfilValores>(['nombre', 'apellido', 'telefono']);
const CAMPOS_CLAVE = new Set<keyof CambiarClaveValores>(['claveActual', 'claveNueva']);

function FormularioDatos({
  sesion,
  onActualizada,
}: {
  sesion: Sesion;
  onActualizada: (actualizada: Sesion) => void;
}) {
  const [aviso, setAviso] = useState('');
  const [errorGeneral, setErrorGeneral] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PerfilValores>({
    resolver: zodResolver(crearPerfilSchema(sesion.usuario.rol)),
    mode: 'onSubmit',
    defaultValues: {
      nombre: sesion.usuario.nombre ?? '',
      apellido: sesion.usuario.apellido ?? '',
      telefono: sesion.usuario.telefono ?? '',
    },
  });

  const enviar = handleSubmit(async (valores) => {
    setAviso('');
    setErrorGeneral('');
    try {
      const respuesta = await api<{ data: Sesion }>(perfilUrl, 'PATCH', {
        nombre: valores.nombre || null,
        apellido: valores.apellido || null,
        telefono: valores.telefono || null,
      });
      onActualizada(respuesta.data);
      setAviso('Perfil actualizado.');
    } catch (error) {
      if (error instanceof Fallo && error.code === 'VALIDATION_ERROR' && error.details?.length) {
        let sinCampo = '';
        for (const detalle of error.details) {
          if (CAMPOS_PERFIL.has(detalle.field as keyof PerfilValores)) {
            setError(detalle.field as keyof PerfilValores, { type: 'server', message: detalle.message });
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

  return <form className="caja" noValidate onSubmit={enviar}>
    <h3>Datos personales</h3>
    <div className="campo">
      <label htmlFor="perfil-correo">Correo electrónico</label>
      <input id="perfil-correo" value={sesion.usuario.correo} readOnly disabled/>
    </div>
    <p className="perfilMeta">
      Rol: <strong>{ETIQUETA_ROL[sesion.usuario.rol]}</strong>
      {sesion.cooperativa ? ` · ${sesion.cooperativa.nombre}` : ''}
    </p>
    <fieldset disabled={isSubmitting}>
      <div className="campo">
        <label htmlFor="perfil-nombre">Nombre</label>
        <input
          id="perfil-nombre"
          {...register('nombre')}
          autoComplete="given-name"
          maxLength={100}
          aria-invalid={errors.nombre ? 'true' : undefined}
        />
        {errors.nombre && <span className="errorCampo" role="alert">{errors.nombre.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="perfil-apellido">Apellido</label>
        <input
          id="perfil-apellido"
          {...register('apellido')}
          autoComplete="family-name"
          maxLength={100}
          aria-invalid={errors.apellido ? 'true' : undefined}
        />
        {errors.apellido && <span className="errorCampo" role="alert">{errors.apellido.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="perfil-telefono">Teléfono (opcional)</label>
        <input
          id="perfil-telefono"
          type="tel"
          {...register('telefono')}
          autoComplete="tel"
          maxLength={30}
          aria-invalid={errors.telefono ? 'true' : undefined}
        />
        {errors.telefono && <span className="errorCampo" role="alert">{errors.telefono.message}</span>}
      </div>
      {aviso && <p role="status">{aviso}</p>}
      {errorGeneral && <p role="alert">{errorGeneral}</p>}
      <button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Guardando…' : 'Guardar cambios'}</button>
    </fieldset>
  </form>;
}

function FormularioClave() {
  const [aviso, setAviso] = useState('');
  const [errorGeneral, setErrorGeneral] = useState('');
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CambiarClaveValores>({
    resolver: zodResolver(cambiarClaveSchema),
    mode: 'onSubmit',
    defaultValues: { claveActual: '', claveNueva: '', confirmarClave: '' },
  });

  const enviar = handleSubmit(async (valores) => {
    setAviso('');
    setErrorGeneral('');
    try {
      await api(cambiarClaveUrl, 'PATCH', {
        claveActual: valores.claveActual,
        claveNueva: valores.claveNueva,
      });
      reset();
      setAviso('Contraseña actualizada.');
    } catch (error) {
      if (error instanceof Fallo && error.code === 'INVALID_CREDENTIALS') {
        setError('claveActual', { type: 'server', message: 'La contraseña actual no es correcta.' });
        return;
      }
      if (error instanceof Fallo && error.code === 'VALIDATION_ERROR' && error.details?.length) {
        let sinCampo = '';
        for (const detalle of error.details) {
          if (CAMPOS_CLAVE.has(detalle.field as keyof CambiarClaveValores)) {
            setError(detalle.field as keyof CambiarClaveValores, { type: 'server', message: detalle.message });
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

  return <form className="caja" noValidate onSubmit={enviar}>
    <h3>Cambiar contraseña</h3>
    <fieldset disabled={isSubmitting}>
      <div className="campo">
        <label htmlFor="perfil-clave-actual">Contraseña actual</label>
        <input
          id="perfil-clave-actual"
          type="password"
          autoComplete="current-password"
          {...register('claveActual')}
          aria-invalid={errors.claveActual ? 'true' : undefined}
        />
        {errors.claveActual && <span className="errorCampo" role="alert">{errors.claveActual.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="perfil-clave-nueva">Nueva contraseña</label>
        <input
          id="perfil-clave-nueva"
          type="password"
          autoComplete="new-password"
          {...register('claveNueva')}
          aria-invalid={errors.claveNueva ? 'true' : undefined}
        />
        {errors.claveNueva && <span className="errorCampo" role="alert">{errors.claveNueva.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="perfil-clave-confirmar">Confirmar nueva contraseña</label>
        <input
          id="perfil-clave-confirmar"
          type="password"
          autoComplete="new-password"
          {...register('confirmarClave')}
          aria-invalid={errors.confirmarClave ? 'true' : undefined}
        />
        {errors.confirmarClave && <span className="errorCampo" role="alert">{errors.confirmarClave.message}</span>}
      </div>
      {aviso && <p role="status">{aviso}</p>}
      {errorGeneral && <p role="alert">{errorGeneral}</p>}
      <button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Actualizando…' : 'Cambiar contraseña'}</button>
    </fieldset>
  </form>;
}

export function Perfil({
  sesion,
  onActualizada,
}: {
  sesion: Sesion;
  onActualizada: (actualizada: Sesion) => void;
}) {
  return <>
    <div className="introduccion">
      <div className="fila">
        <h2><Icono tipo="persona"/> Mi perfil</h2>
        <a href="#/">← Volver al catálogo</a>
      </div>
      <p>Editá tus datos personales o actualizá tu contraseña.</p>
    </div>
    <div className="columnas adminColumnas">
      <FormularioDatos sesion={sesion} onActualizada={onActualizada}/>
      <FormularioClave/>
    </div>
  </>;
}
