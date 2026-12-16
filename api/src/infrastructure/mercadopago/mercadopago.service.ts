import { createHmac, timingSafeEqual } from 'node:crypto';
import type { MercadoPagoConfig } from '../config.js';
import { AppError } from '../../shared/errors/AppError.js';

export interface CrearPreferenciaEntrada {
  readonly pedidoId: string;
  readonly titulo: string;
  readonly montoCentavos: number;
}

export interface PreferenciaCreada {
  readonly preferenciaId: string;
  readonly urlPago: string;
}

export interface PagoExternoConsultado {
  readonly mpPaymentId: string;
  readonly estado: string;
  readonly externalReference: string | null;
  readonly moneda: string | null;
  readonly montoCentavos: number | null;
}

export interface VerificarFirmaWebhookEntrada {
  readonly signatureHeader: string | undefined;
  readonly requestIdHeader: string | undefined;
  readonly dataId: string;
}

/** Puerto de integración con la pasarela de pagos. Inyectable para usar dobles en pruebas. */
export interface PasarelaPagos {
  crearPreferencia(entrada: CrearPreferenciaEntrada): Promise<PreferenciaCreada>;
  consultarPago(mpPaymentId: string): Promise<PagoExternoConsultado>;
  verificarFirmaWebhook(entrada: VerificarFirmaWebhookEntrada): void;
}

const TIMEOUT_PASARELA_MS = 15_000;
const VENTANA_FIRMA_SEGUNDOS = 300;
const HEX_SHA256 = /^[0-9a-f]{64}$/i;
const ENTERO = /^[0-9]+$/;

function esUrlHttps(valor: unknown): valor is string {
  if (typeof valor !== 'string') {
    return false;
  }

  try {
    return new URL(valor).protocol === 'https:';
  } catch {
    return false;
  }
}

function parsearSignature(header: string): { ts: string; v1: string } | null {
  let ts: string | undefined;
  let v1: string | undefined;

  for (const parte of header.split(',')) {
    const indice = parte.indexOf('=');

    if (indice <= 0) {
      continue;
    }

    const clave = parte.slice(0, indice).trim();
    const valor = parte.slice(indice + 1).trim();

    if (clave === 'ts') {
      ts = valor;
    } else if (clave === 'v1') {
      v1 = valor;
    }
  }

  if (ts === undefined || v1 === undefined || !ENTERO.test(ts) || !HEX_SHA256.test(v1)) {
    return null;
  }

  return { ts, v1 };
}

/**
 * Crea el cliente REST de Mercado Pago (Checkout Pro) usando `fetch` y `crypto` nativos de Node.
 * Cuando `config` es `null`, responde `503 PAYMENT_GATEWAY_UNAVAILABLE`.
 */
export function crearServicioMercadoPago(
  config: MercadoPagoConfig | null,
  dependencias: { readonly fetchFn?: typeof fetch; readonly now?: () => Date } = {},
): PasarelaPagos {
  const fetchFn = dependencias.fetchFn ?? fetch;
  const now = dependencias.now ?? (() => new Date());

  return {
    async crearPreferencia({ pedidoId, titulo, montoCentavos }) {
      if (config === null) {
        throw new AppError('PAYMENT_GATEWAY_UNAVAILABLE');
      }

      const esHttps = config.urlRetornoBase.startsWith('https://');
      const urlRetorno = `${config.urlRetornoBase}/#/confirmacion/${encodeURIComponent(pedidoId)}`;
      const cuerpo = {
        items: [
          {
            id: pedidoId,
            title: titulo,
            quantity: 1,
            currency_id: 'ARS',
            unit_price: Number((montoCentavos / 100).toFixed(2)),
          },
        ],
        external_reference: pedidoId,
        ...(esHttps ? {
          back_urls: {
            success: urlRetorno,
            pending: urlRetorno,
            failure: urlRetorno,
          },
          auto_return: 'approved',
        } : {}),
      };

      let respuesta: Response;

      try {
        respuesta = await fetchFn('https://api.mercadopago.com/checkout/preferences', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(cuerpo),
          signal: AbortSignal.timeout(TIMEOUT_PASARELA_MS),
        });
      } catch {
        throw new AppError('PAYMENT_GATEWAY_UNAVAILABLE');
      }

      if (!respuesta.ok) {
        console.error('Error de Mercado Pago al crear preferencia:', respuesta.status);
        await respuesta.body?.cancel().catch(() => {});
        throw new AppError('PAYMENT_GATEWAY_UNAVAILABLE');
      }

      const datos: unknown = await respuesta.json().catch(() => null);

      if (typeof datos !== 'object' || datos === null) {
        throw new AppError('PAYMENT_GATEWAY_UNAVAILABLE');
      }

      const preferencia = datos as {
        id?: unknown;
        init_point?: unknown;
        sandbox_init_point?: unknown;
      };
      const urlElegida = config.modoSandbox && esUrlHttps(preferencia.sandbox_init_point)
        ? preferencia.sandbox_init_point
        : preferencia.init_point;

      if (typeof preferencia.id !== 'string' || preferencia.id === '' || !esUrlHttps(urlElegida)) {
        throw new AppError('PAYMENT_GATEWAY_UNAVAILABLE');
      }

      return {
        preferenciaId: preferencia.id,
        urlPago: urlElegida,
      };
    },

    async consultarPago(mpPaymentId) {
      if (config === null) {
        throw new AppError('PAYMENT_GATEWAY_UNAVAILABLE');
      }

      let respuesta: Response;

      try {
        respuesta = await fetchFn(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(mpPaymentId)}`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${config.accessToken}`,
          },
          signal: AbortSignal.timeout(TIMEOUT_PASARELA_MS),
        });
      } catch {
        throw new AppError('PAYMENT_GATEWAY_UNAVAILABLE');
      }

      if (respuesta.status === 404) {
        await respuesta.body?.cancel().catch(() => {});
        throw new AppError('PAYMENT_MISMATCH');
      }

      if (!respuesta.ok) {
        console.error('Error de Mercado Pago al crear preferencia:', respuesta.status);
        await respuesta.body?.cancel().catch(() => {});
        throw new AppError('PAYMENT_GATEWAY_UNAVAILABLE');
      }

      const datos: unknown = await respuesta.json().catch(() => null);

      if (typeof datos !== 'object' || datos === null) {
        throw new AppError('PAYMENT_GATEWAY_UNAVAILABLE');
      }

      const pago = datos as {
        id?: unknown;
        status?: unknown;
        external_reference?: unknown;
        currency_id?: unknown;
        transaction_amount?: unknown;
      };

      if (typeof pago.status !== 'string') {
        throw new AppError('PAYMENT_GATEWAY_UNAVAILABLE');
      }

      const montoCentavos = typeof pago.transaction_amount === 'number' && Number.isFinite(pago.transaction_amount)
        ? Math.round(pago.transaction_amount * 100)
        : null;

      return {
        mpPaymentId: pago.id !== undefined ? String(pago.id) : mpPaymentId,
        estado: pago.status,
        externalReference: typeof pago.external_reference === 'string' ? pago.external_reference : null,
        moneda: typeof pago.currency_id === 'string' ? pago.currency_id : null,
        montoCentavos,
      };
    },

    verificarFirmaWebhook({ signatureHeader, requestIdHeader, dataId }) {
      if (config === null || config.webhookSecret === null) {
        throw new AppError('PAYMENT_GATEWAY_UNAVAILABLE');
      }

      if (typeof signatureHeader !== 'string' || typeof requestIdHeader !== 'string' || requestIdHeader.trim() === '') {
        throw new AppError('INVALID_WEBHOOK_SIGNATURE');
      }

      const partes = parsearSignature(signatureHeader);

      if (partes === null) {
        throw new AppError('INVALID_WEBHOOK_SIGNATURE');
      }

      const tsSegundos = Number(partes.ts);
      const ahoraSegundos = Math.floor(now().getTime() / 1000);

      if (!Number.isSafeInteger(tsSegundos) || Math.abs(ahoraSegundos - tsSegundos) > VENTANA_FIRMA_SEGUNDOS) {
        throw new AppError('INVALID_WEBHOOK_SIGNATURE');
      }

      const manifiesto = `id:${dataId};request-id:${requestIdHeader.trim()};ts:${partes.ts};`;
      const esperado = createHmac('sha256', config.webhookSecret).update(manifiesto).digest();
      const recibido = Buffer.from(partes.v1, 'hex');

      if (recibido.length !== esperado.length || !timingSafeEqual(recibido, esperado)) {
        throw new AppError('INVALID_WEBHOOK_SIGNATURE');
      }
    },
  };
}
