import { useState } from 'react';
import { Icono } from '../shared/Icono';
import { Ilustracion } from './Ilustracion';

export function ImagenProducto({
  nombre,
  imagenUrl,
  className = '',
}: {
  nombre: string;
  imagenUrl?: string | null;
  className?: string;
}) {
  const [urlFallida, setUrlFallida] = useState<string | null>(null);

  if (!imagenUrl || urlFallida === imagenUrl) {
    return <Ilustracion nombre={nombre}/>;
  }

  return <div className={`miniatura miniaturaFoto ${className}`.trim()}>
    <img
      src={imagenUrl}
      alt={nombre}
      loading="lazy"
      onError={() => setUrlFallida(imagenUrl)}
    />
  </div>;
}

export function LogoCooperativa({
  nombre,
  logoUrl,
  className = '',
}: {
  nombre: string;
  logoUrl?: string | null;
  className?: string;
}) {
  const [urlFallida, setUrlFallida] = useState<string | null>(null);

  if (!logoUrl || urlFallida === logoUrl) {
    return <span className={`logoCooperativa logoFallback ${className}`.trim()} aria-hidden="true">
      <Icono tipo="feria"/>
    </span>;
  }

  return <img
    className={`logoCooperativa ${className}`.trim()}
    src={logoUrl}
    alt={`Logo de ${nombre}`}
    loading="lazy"
    onError={() => setUrlFallida(logoUrl)}
  />;
}
