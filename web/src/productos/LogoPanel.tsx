import { type ChangeEvent, useState } from 'react';
import { api, cooperativaLogoUrl, mensaje, subirImagen } from '../shared/api';
import type { Cooperativa } from '../shared/model';
import { Consulta } from '../shared/ui';
import { LogoCooperativa } from './ImagenProducto';

export function LogoPanel({
  cooperativa,
  onActualizada,
}: {
  cooperativa: Cooperativa;
  onActualizada: (actualizada: Cooperativa) => void;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  async function manejarArchivo(evento: ChangeEvent<HTMLInputElement>) {
    const archivo = evento.target.files?.[0];
    evento.target.value = '';
    if (!archivo) return;
    setError('');
    setAviso('');
    setOcupado(true);
    try {
      const logoUrl = await subirImagen(archivo);
      const respuesta = await api<{ data: Cooperativa }>(cooperativaLogoUrl, 'PATCH', { logoUrl });
      onActualizada(respuesta.data);
      setAviso('Logo actualizado.');
    } catch (err) {
      setError(mensaje(err));
    } finally {
      setOcupado(false);
    }
  }

  async function quitarLogo() {
    setError('');
    setAviso('');
    setOcupado(true);
    try {
      const respuesta = await api<{ data: Cooperativa }>(cooperativaLogoUrl, 'PATCH', { logoUrl: null });
      onActualizada(respuesta.data);
      setAviso('Logo eliminado.');
    } catch (err) {
      setError(mensaje(err));
    } finally {
      setOcupado(false);
    }
  }

  return <Consulta<{ data: Cooperativa[] }> ruta="/cooperativas">{({ data }) => {
    const activa = data.some((c) => c.id === cooperativa.id);
    return <section className="caja logoPanel">
      <h3>Identidad de la cooperativa</h3>
      <div className="logoPanelFila">
        <LogoCooperativa nombre={cooperativa.nombre} logoUrl={cooperativa.logoUrl}/>
        {activa ? <div className="logoPanelControles">
          <div className="campo">
            <label htmlFor="coop-logo-archivo">Logo de la cooperativa (JPEG, PNG o WebP, máx. 2 MB)</label>
            <input
              id="coop-logo-archivo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={ocupado}
              onChange={(e) => void manejarArchivo(e)}
            />
          </div>
          {cooperativa.logoUrl && (
            <button type="button" className="secundario" disabled={ocupado} onClick={() => void quitarLogo()}>
              Quitar logo
            </button>
          )}
        </div> : <p>Cooperativa inactiva · Solo lectura</p>}
      </div>
      {ocupado && <p role="status">Actualizando logo…</p>}
      {aviso && <p role="status">{aviso}</p>}
      {error && <p role="alert">{error}</p>}
    </section>;
  }}</Consulta>;
}
