import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Icono } from '../shared/Icono';
import { api, Fallo, mensaje, registroUrl } from '../shared/api';
import type { Sesion } from '../shared/model';
import { registroSchema, type RegistroValores } from './registro.schema';

const CAMPOS_CONOCIDOS = new Set<keyof RegistroValores>([
  'nombre', 'apellido', 'telefono', 'correo', 'clave', 'confirmarClave',
]);

export function Registro({ entrar }: { entrar: (s: Sesion) => void }) {
  const [errorGeneral, setErrorGeneral] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegistroValores>({
    resolver: zodResolver(registroSchema),
    mode: 'onSubmit',
    defaultValues: { nombre: '', apellido: '', telefono: '', correo: '', clave: '', confirmarClave: '' },
  });

  const enviar = handleSubmit(async (valores) => {
    setErrorGeneral('');
    try {
      const cuerpo = {
        nombre: valores.nombre,
        apellido: valores.apellido,
        ...(valores.telefono ? { telefono: valores.telefono } : {}),
        correo: valores.correo,
        clave: valores.clave,
      };
      const respuesta = await api<{ data: Sesion }>(registroUrl, 'POST', cuerpo);
      entrar(respuesta.data);
    } catch (error) {
      if (error instanceof Fallo && error.code === 'EMAIL_ALREADY_EXISTS') {
        setError('correo', { type: 'server', message: error.message });
        return;
      }
      if (error instanceof Fallo && error.code === 'VALIDATION_ERROR' && error.details?.length) {
        let sinCampo = '';
        for (const detalle of error.details) {
          if (CAMPOS_CONOCIDOS.has(detalle.field as keyof RegistroValores)) {
            setError(detalle.field as keyof RegistroValores, { type: 'server', message: detalle.message });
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

  return <form className="caja acceso" noValidate onSubmit={enviar}>
    <div className="encabezado">
      <Icono tipo="persona"/>
      <h2>Crear cuenta</h2>
      <p>Registrate como comprador para confirmar tus pedidos.</p>
    </div>
    <fieldset disabled={isSubmitting}>
      <div className="campo">
        <label htmlFor="reg-nombre">Nombre</label>
        <input id="reg-nombre" {...register('nombre')} autoComplete="given-name" maxLength={100} aria-invalid={errors.nombre ? 'true' : undefined} aria-describedby={errors.nombre ? 'error-nombre' : undefined}/>
        {errors.nombre && <span className="errorCampo" id="error-nombre" role="alert">{errors.nombre.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="reg-apellido">Apellido</label>
        <input id="reg-apellido" {...register('apellido')} autoComplete="family-name" maxLength={100} aria-invalid={errors.apellido ? 'true' : undefined} aria-describedby={errors.apellido ? 'error-apellido' : undefined}/>
        {errors.apellido && <span className="errorCampo" id="error-apellido" role="alert">{errors.apellido.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="reg-telefono">Teléfono (opcional)</label>
        <input id="reg-telefono" {...register('telefono')} type="tel" autoComplete="tel" maxLength={30} aria-invalid={errors.telefono ? 'true' : undefined} aria-describedby={errors.telefono ? 'error-telefono' : undefined}/>
        {errors.telefono && <span className="errorCampo" id="error-telefono" role="alert">{errors.telefono.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="reg-correo">Correo electrónico</label>
        <input id="reg-correo" {...register('correo')} type="email" autoComplete="email" maxLength={254} aria-invalid={errors.correo ? 'true' : undefined} aria-describedby={errors.correo ? 'error-correo' : undefined}/>
        {errors.correo && <span className="errorCampo" id="error-correo" role="alert">{errors.correo.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="reg-clave">Contraseña</label>
        <input id="reg-clave" {...register('clave')} type="password" autoComplete="new-password" aria-invalid={errors.clave ? 'true' : undefined} aria-describedby={errors.clave ? 'error-clave' : undefined}/>
        {errors.clave && <span className="errorCampo" id="error-clave" role="alert">{errors.clave.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="reg-confirmarClave">Confirmar contraseña</label>
        <input id="reg-confirmarClave" {...register('confirmarClave')} type="password" autoComplete="new-password" aria-invalid={errors.confirmarClave ? 'true' : undefined} aria-describedby={errors.confirmarClave ? 'error-confirmarClave' : undefined}/>
        {errors.confirmarClave && <span className="errorCampo" id="error-confirmarClave" role="alert">{errors.confirmarClave.message}</span>}
      </div>
      {errorGeneral && <p role="alert">{errorGeneral}</p>}
      <button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Registrando…' : 'Registrarse'}</button>
    </fieldset>
    <p className="pieAcceso">¿Ya tenés cuenta? <a href="#/ingresar">Ingresar</a></p>
  </form>;
}
