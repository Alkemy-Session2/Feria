import { createHash } from 'node:crypto';
import type { CloudinaryConfig } from '../config.js';
import { AppError } from '../../shared/errors/AppError.js';
import { esUrlCloudinaryValida, type TipoImagenAdmitido } from '../../shared/security/validarImagenBinaria.js';

export interface SubirImagenEntrada {
  readonly cooperativaId: string;
  readonly mimeType: TipoImagenAdmitido;
  readonly buffer: Buffer;
}

/** Puerto de almacenamiento externo de imágenes. Inyectable para usar dobles en pruebas. */
export interface ServicioImagenes {
  subirImagenCooperativa(entrada: SubirImagenEntrada): Promise<string>;
}

const TIMEOUT_SUBIDA_MS = 15_000;

const EXTENSIONES: Readonly<Record<TipoImagenAdmitido, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * Crea el cliente REST de Cloudinary usando `fetch`, `FormData` y SHA-256 nativos de Node.
 * Cuando `config` es `null`, responde `503 IMAGE_STORAGE_UNAVAILABLE` al intentar subir.
 */
export function crearServicioImagenes(
  config: CloudinaryConfig | null,
  dependencias: { readonly fetchFn?: typeof fetch; readonly now?: () => Date } = {},
): ServicioImagenes {
  const fetchFn = dependencias.fetchFn ?? fetch;
  const now = dependencias.now ?? (() => new Date());

  return {
    async subirImagenCooperativa({ cooperativaId, mimeType, buffer }) {
      if (config === null) {
        throw new AppError('IMAGE_STORAGE_UNAVAILABLE');
      }

      const timestamp = String(Math.floor(now().getTime() / 1000));
      const folder = `feria-andina/cooperativas/${cooperativaId}`;
      const firma = createHash('sha256')
        .update(`folder=${folder}&timestamp=${timestamp}${config.apiSecret}`)
        .digest('hex');

      const cuerpo = new FormData();
      cuerpo.append('file', new Blob([Uint8Array.from(buffer)], { type: mimeType }), `imagen.${EXTENSIONES[mimeType]}`);
      cuerpo.append('api_key', config.apiKey);
      cuerpo.append('timestamp', timestamp);
      cuerpo.append('folder', folder);
      cuerpo.append('signature', firma);

      let respuesta: Response;

      try {
        respuesta = await fetchFn(`https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/image/upload`, {
          method: 'POST',
          body: cuerpo,
          signal: AbortSignal.timeout(TIMEOUT_SUBIDA_MS),
        });
      } catch {
        throw new AppError('IMAGE_STORAGE_UNAVAILABLE');
      }

      if (!respuesta.ok) {
        await respuesta.body?.cancel().catch(() => {});
        throw new AppError('IMAGE_STORAGE_UNAVAILABLE');
      }

      const datos: unknown = await respuesta.json().catch(() => null);
      const secureUrl = typeof datos === 'object' && datos !== null && 'secure_url' in datos
        ? (datos as { secure_url: unknown }).secure_url
        : undefined;

      if (typeof secureUrl !== 'string' || !esUrlCloudinaryValida(secureUrl)) {
        throw new AppError('IMAGE_STORAGE_UNAVAILABLE');
      }

      return secureUrl;
    },
  };
}
