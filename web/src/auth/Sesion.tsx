import { Icono } from '../shared/Icono';
import { api, Fallo, sesionUrl } from '../shared/api';
import type { Sesion } from '../shared/model';
import { useAccion } from '../shared/useAccion';

export function Login({ entrar }: { entrar: (s: Sesion) => void }) {
  const { ocupado, alerta, ejecutar } = useAccion();
  return <form className="caja acceso" onSubmit={e => {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    ejecutar(async () => {
      const clave = String(datos.get('clave'));
      if ([...clave].length < 12 || [...clave].length > 128) {
        throw new Fallo('clave', 'La contraseña debe tener de 12 a 128 caracteres.');
      }
      const r = await api<{ data: Sesion }>(sesionUrl, 'POST', { correo: datos.get('correo'), clave });
      entrar(r.data);
    });
  }}>
    <div className="encabezado">
      <Icono tipo="persona"/>
      <h2>Iniciar sesión</h2>
      <p>Ingresá con tu cuenta.</p>
    </div>
    <label>Correo electrónico<input required type="email" name="correo" autoComplete="username" maxLength={254}/></label>
    <label>Contraseña<input required type="password" name="clave" autoComplete="current-password"/></label>
    <a href="#/recuperar">¿Olvidaste tu contraseña?</a>
    {alerta}
    <button disabled={ocupado}>{ocupado ? 'Ingresando…' : 'Ingresar'}</button>
    <p className="pieAcceso">¿No tenés cuenta? <a href="#/registro">Registrarse</a></p>
  </form>;
}

export function Salir({ salir }: { salir: () => void }) {
  const { ejecutar, ocupado, alerta } = useAccion();
  return <>{alerta}<button className="simple" disabled={ocupado} onClick={() => ejecutar(async () => {
    try { await api(sesionUrl, 'DELETE'); }
    catch (e) {
      if (!(e instanceof Fallo && e.code === 'AUTHENTICATION_REQUIRED')) throw e;
    }
    salir();
  })}>Cerrar sesión</button></>;
}
