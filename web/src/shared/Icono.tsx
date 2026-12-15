const trazos = {
  feria: 'M3 10v11h18V10M2 10l2-7h16l2 7q-2.5 4-5 0-2.5 4-5 0-2.5 4-5 0-2.5 4-5 0ZM9 21v-6h6v6',
  persona: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0',
  bolsa: 'M5 8h14l2 13H3zM8 10V6a4 4 0 0 1 8 0v4',
  filtro: 'M3 5h18M6 12h12M10 19h4',
  pedidos: 'M8 3H5v19h14V3h-3M8 2h8v4H8zM9 11h6M9 16h4',
  caja: 'M12 2 2 7v10l10 5 10-5V7L12 2ZM2 7l10 5 10-5M12 12v10M7 4.5l10 5v4',
  miel: 'M6 3h12v3H6zM7 6v2l-2 2v10l1 1h12l1-1V10l-2-2V6M9 13l3-2 3 2v3l-3 2-3-2z',
  grano: 'M12 22V8M12 9Q7 6 12 2q5 4 0 7ZM12 14Q5 14 5 7q7 0 7 7ZM12 20Q5 20 5 14q7 0 7 6ZM12 14q7 0 7-7-7 0-7 7ZM12 20q7 0 7-6-7 0-7 6Z',
  cafe: 'M4 6h15v6a7 7 0 0 1-7 7h-1a7 7 0 0 1-7-7ZM19 8q7 0 0 6M3 22h17M9 2v1M14 2v1',
};

export function Icono({ tipo }: { tipo: keyof typeof trazos }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={trazos[tipo]}/>
  </svg>;
}
