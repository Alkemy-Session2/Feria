/**
 * Códigos técnicos de error de la API: gestión de productos, catálogo de M2 más `INSUFFICIENT_STOCK`, `HOST_NOT_ALLOWED` y los
 * de autenticación (`AUTHENTICATION_REQUIRED`, `INVALID_CREDENTIALS`, `ORIGIN_NOT_ALLOWED`,
 * `TOO_MANY_REQUESTS` y `SERVICE_BUSY`).
 */
export type ErrorCode =
  | 'INVALID_JSON'
  | 'VALIDATION_ERROR'
  | 'PRODUCT_NOT_FOUND'
  | 'PRODUCT_NAME_CONFLICT'
  | 'PRODUCT_VERSION_CONFLICT'
  | 'ORDER_NOT_FOUND'
  | 'ROUTE_NOT_FOUND'
  | 'INVALID_STATE_TRANSITION'
  | 'INSUFFICIENT_STOCK'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'AUTHENTICATION_REQUIRED'
  | 'INVALID_CREDENTIALS'
  | 'FORBIDDEN'
  | 'EMAIL_ALREADY_EXISTS'
  | 'COOPERATIVE_NOT_FOUND'
  | 'COOPERATIVE_NAME_CONFLICT'
  | 'USER_NOT_FOUND'
  | 'RESET_TOKEN_INVALID'
  | 'HOST_NOT_ALLOWED'
  | 'ORIGIN_NOT_ALLOWED'
  | 'COOPERATIVE_UNAVAILABLE'
  | 'PRODUCT_UNAVAILABLE'
  | 'PRODUCT_COOPERATIVE_MISMATCH'
  | 'DUPLICATE_PRODUCT'
  | 'AMOUNT_OUT_OF_RANGE'
  | 'TOO_MANY_REQUESTS'
  | 'SERVICE_BUSY'
  | 'IMAGE_STORAGE_UNAVAILABLE'
  | 'PAYMENT_GATEWAY_UNAVAILABLE'
  | 'INVALID_PAYMENT_STATE'
  | 'PAYMENT_MISMATCH'
  | 'INVALID_WEBHOOK_SIGNATURE'
  | 'INTERNAL_ERROR';

/** Detalle de un error de validación. Nunca contiene el valor recibido. */
export interface ErrorDetail {
  readonly field: string;
  readonly message: string;
}

/** Mensajes predeterminados en español. No incluyen datos internos ni personales. */
const DEFAULT_MESSAGES: Record<ErrorCode, string> = {
  INVALID_JSON: 'El cuerpo de la petición no es JSON válido.',
  VALIDATION_ERROR: 'La petición contiene datos inválidos.',
  PRODUCT_NOT_FOUND: 'No existe un producto con ese identificador.',
  PRODUCT_NAME_CONFLICT: 'La cooperativa ya tiene un producto con ese nombre.',
  PRODUCT_VERSION_CONFLICT: 'El producto cambió desde la última consulta. Volvé a cargarlo.',
  ORDER_NOT_FOUND: 'No existe un pedido con ese identificador.',
  ROUTE_NOT_FOUND: 'La ruta solicitada no existe.',
  INVALID_STATE_TRANSITION: 'La transición de estado no está permitida.',
  INSUFFICIENT_STOCK: 'No hay stock suficiente para uno o más productos.',
  PAYLOAD_TOO_LARGE: 'El cuerpo de la petición supera el límite de 100 kB.',
  UNSUPPORTED_MEDIA_TYPE: 'El cuerpo debe enviarse como application/json en UTF-8 y sin compresión.',
  AUTHENTICATION_REQUIRED: 'Se requiere iniciar sesión.',
  INVALID_CREDENTIALS: 'El correo o la contraseña no son correctos.',
  FORBIDDEN: 'No tenés permiso para realizar esta operación.',
  EMAIL_ALREADY_EXISTS: 'Ya existe una cuenta con ese correo.',
  COOPERATIVE_NOT_FOUND: 'No existe una cooperativa con ese identificador.',
  COOPERATIVE_NAME_CONFLICT: 'Ya existe una cooperativa con ese nombre.',
  USER_NOT_FOUND: 'No existe una cuenta activa de comprador o cooperativa con ese correo.',
  RESET_TOKEN_INVALID: 'El enlace para restablecer la contraseña no es válido, ya se usó o venció.',
  HOST_NOT_ALLOWED: 'El host de la petición no está permitido.',
  ORIGIN_NOT_ALLOWED: 'El origen de la petición no está permitido.',
  COOPERATIVE_UNAVAILABLE: 'La cooperativa no existe o no está activa.',
  PRODUCT_UNAVAILABLE: 'Uno o más productos no existen o no están activos.',
  PRODUCT_COOPERATIVE_MISMATCH: 'Todos los productos deben pertenecer a la cooperativa del pedido.',
  DUPLICATE_PRODUCT: 'Cada producto puede aparecer en una sola línea del pedido.',
  AMOUNT_OUT_OF_RANGE: 'El total del pedido supera el máximo admitido.',
  TOO_MANY_REQUESTS: 'Demasiadas solicitudes. Probá de nuevo más tarde.',
  SERVICE_BUSY: 'El servicio está ocupado. Probá de nuevo en unos segundos.',
  IMAGE_STORAGE_UNAVAILABLE: 'El servicio de almacenamiento de imágenes no está disponible.',
  PAYMENT_GATEWAY_UNAVAILABLE: 'La pasarela de pagos no está disponible.',
  INVALID_PAYMENT_STATE: 'El pedido no admite esta operación de pago en su estado actual.',
  PAYMENT_MISMATCH: 'El pago informado no coincide con el pedido o su monto.',
  INVALID_WEBHOOK_SIGNATURE: 'La firma de la notificación de pago no es válida.',
  INTERNAL_ERROR: 'Ocurrió un error inesperado.',
};

/** Opciones para construir un `AppError`. */
export interface AppErrorOptions {
  /** Mensaje específico, por ejemplo el de una transición concreta. Si se omite, se usa el predeterminado. */
  readonly message?: string;
  /** Solo para `VALIDATION_ERROR`. */
  readonly details?: readonly ErrorDetail[];
  /** Segundos enteros para `Retry-After` (`TOO_MANY_REQUESTS` o `SERVICE_BUSY`). */
  readonly retryAfterSegundos?: number;
}

/**
 * Error de la aplicación, independiente de Express y de Zod.
 * No conoce estados HTTP: la traducción está en `errorStatus.ts`.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details?: readonly ErrorDetail[];
  readonly retryAfterSegundos?: number;

  constructor(code: ErrorCode, options: AppErrorOptions = {}) {
    super(options.message ?? DEFAULT_MESSAGES[code]);
    this.name = 'AppError';
    this.code = code;

    if (options.details !== undefined) {
      this.details = options.details;
    }

    if (options.retryAfterSegundos !== undefined) {
      this.retryAfterSegundos = options.retryAfterSegundos;
    }
  }
}
