import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { api, Fallo, mensaje, restablecerClaveUrl } from '../shared/api';
import { Icono } from '../shared/Icono';
import { restablecerClaveSchema, type RestablecerClaveValores } from './restablecer.schema';

/** Pantalla de "¿Olvidaste tu contraseña?": el restablecimiento lo genera un administrador. */
export function Recuperar() {
  return <section className="caja acceso">
    <div className="encabezado">
      <Icono tipo="persona"/>
      <h2>¿Olvidaste tu contraseña?</h2>
    </div>
    <p>Contactá al administrador de la feria. Te va a enviar un enlace para elegir una contraseña nueva, válido por 30 minutos y de un solo uso.</p>
    <p className="pieAcceso"><a href="#/ingresar">Volver a iniciar sesión</a></p>
  </section>;
}

/** Formulario del enlace `#/restablecer?token=…` generado por un administrador. */
export function Restablecer({ token }: { token: string | null }) {
  const [listo, terminar] = useState(false);
  const [errorGeneral, setErrorGeneral] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RestablecerClaveValores>({
    resolver: zodResolver(restablecerClaveSchema),
    mode: 'onSubmit',
    defaultValues: { claveNueva: '', confirmarClave: '' },
  });

  if (token === null) {
    return <section className="caja acceso">
      <h2>Enlace inválido</h2>
      <p role="alert">El enlace para restablecer la contraseña no es válido. Pedile uno nuevo al administrador.</p>
      <p className="pieAcceso"><a href="#/ingresar">Volver a iniciar sesión</a></p>
    </section>;
  }

  if (listo) {
    return <section className="caja acceso">
      <h2>Contraseña restablecida</h2>
      <p role="status">Ya podés ingresar con tu nueva contraseña. Se cerraron las sesiones abiertas de tu cuenta.</p>
      <p className="pieAcceso"><a href="#/ingresar">Iniciar sesión</a></p>
    </section>;
  }

  const enviar = handleSubmit(async (valores) => {
    setErrorGeneral('');
    try {
      await api(restablecerClaveUrl, 'POST', { token, claveNueva: valores.claveNueva });
      terminar(true);
    } catch (error) {
      setErrorGeneral(error instanceof Fallo && error.code === 'RESET_TOKEN_INVALID'
        ? 'El enlace no es válido, ya se usó o venció. Pedile uno nuevo al administrador.'
        : mensaje(error));
    }
  });

  return <form className="caja acceso" noValidate onSubmit={enviar}>
    <div className="encabezado">
      <Icono tipo="persona"/>
      <h2>Elegí una contraseña nueva</h2>
    </div>
    <fieldset disabled={isSubmitting}>
      <div className="campo">
        <label htmlFor="restablecer-clave">Nueva contraseña</label>
        <input
          id="restablecer-clave"
          type="password"
          autoComplete="new-password"
          {...register('claveNueva')}
          aria-invalid={errors.claveNueva ? 'true' : undefined}
        />
        {errors.claveNueva && <span className="errorCampo" role="alert">{errors.claveNueva.message}</span>}
      </div>
      <div className="campo">
        <label htmlFor="restablecer-confirmar">Confirmar nueva contraseña</label>
        <input
          id="restablecer-confirmar"
          type="password"
          autoComplete="new-password"
          {...register('confirmarClave')}
          aria-invalid={errors.confirmarClave ? 'true' : undefined}
        />
        {errors.confirmarClave && <span className="errorCampo" role="alert">{errors.confirmarClave.message}</span>}
      </div>
      {errorGeneral && <p role="alert">{errorGeneral}</p>}
      <button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Guardando…' : 'Restablecer contraseña'}</button>
    </fieldset>
  </form>;
}
