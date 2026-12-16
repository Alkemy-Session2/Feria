import { readFileSync } from 'node:fs';
import { Scalar } from '@scalar/express-api-reference';
import { Router } from 'express';

const ESPECIFICACION_OPENAPI = readFileSync(
  new URL('../../../../docs/openapi.yaml', import.meta.url),
  'utf8',
);

/** Rutas públicas de documentación: especificación OpenAPI 3.1 y referencia interactiva con Scalar. */
export function createDocsRouter(): Router {
  const router = Router();

  router.get('/api/openapi.yaml', (_req, res) => {
    res.type('application/yaml; charset=utf-8').send(ESPECIFICACION_OPENAPI);
  });

  router.get('/api/docs', Scalar({
    url: '/api/openapi.yaml',
    pageTitle: 'Feria Andina API',
  }));

  return router;
}
