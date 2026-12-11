import type { ErrorCode } from './AppError.js';

/** Estado HTTP de cada código de error. El tipo obliga a que ningún código quede sin estado. */
export const errorStatus: Readonly<Record<ErrorCode, number>> = {
  INVALID_JSON: 400,
  VALIDATION_ERROR: 400,
  ORDER_NOT_FOUND: 404,
  ROUTE_NOT_FOUND: 404,
  INVALID_STATE_TRANSITION: 409,
  INSUFFICIENT_STOCK: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  HOST_NOT_ALLOWED: 421,
  COOPERATIVE_UNAVAILABLE: 422,
  PRODUCT_UNAVAILABLE: 422,
  PRODUCT_COOPERATIVE_MISMATCH: 422,
  DUPLICATE_PRODUCT: 422,
  AMOUNT_OUT_OF_RANGE: 422,
  INTERNAL_ERROR: 500,
};
