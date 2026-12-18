// PONTO PARA LIGAR O META PIXEL DEPOIS. Hoje não faz nada (decisão: Pixel/CAPI fora por enquanto).
// Para ligar: carregar o fbevents em app/layout.tsx e, aqui, chamar `window.fbq("track", name, params)`.
// No servidor, o Purchase (CAPI) entraria em lib/server/fulfillment.ts, em markPaid, com event_id = id do pedido.
export function track(_name: string, _params?: Record<string, unknown>): void {
  void _name;
  void _params;
}
