import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import { reactRefresh } from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/*
 * Configuración única de ESLint para el monorepo, con reglas recomendadas y sin análisis de tipos:
 * los tipos ya los verifica `npm run typecheck` con TypeScript 7.
 *
 * typescript-eslint 8 no admite TypeScript 7, que no expone la API de compilación en JavaScript.
 * Por eso la raíz instala TypeScript 6.0.3 solo para el parser de ESLint; web/ y api/ siguen
 * compilando con TypeScript 7 (ver docs/modulo5/bitacora-m5.md, Paso 9).
 */
export default defineConfig(
  globalIgnores(['**/dist/', '**/coverage/', '**/node_modules/']),

  {
    files: ['**/*.{js,ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
  },

  // Frontend: navegador, React y Fast Refresh de Vite.
  {
    files: ['web/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite()],
    languageOptions: { globals: globals.browser },
  },

  // Backend, pruebas de la API y archivos de configuración: Node.js.
  {
    files: ['api/**/*.ts', 'web/vite.config.ts', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
);
