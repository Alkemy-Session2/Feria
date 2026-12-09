import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { App } from './App';

test('muestra el nombre del proyecto como encabezado', () => {
  const html = renderToStaticMarkup(<App />);

  expect(html).toContain('<h1>Feria Andina</h1>');
});
