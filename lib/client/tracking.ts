// Meta Pixel no navegador. O fbevents é carregado em app/layout.tsx (components/MetaPixel.tsx).
// Eventos padrão: PageView (automático), InitiateCheckout, AddPaymentInfo e Purchase (página de obrigado).
// `eventId` serve para deduplicar com a API de Conversões, se ela for ligada depois em lib/server/fulfillment.ts (markPaid).
type Fbq = (cmd: "track", name: string, params?: Record<string, unknown>, opts?: { eventID?: string }) => void;

export function track(name: string, params?: Record<string, unknown>, eventId?: string): void {
  if (typeof window === "undefined") return;
  const fbq = (window as unknown as { fbq?: Fbq }).fbq;
  if (typeof fbq !== "function") return;
  try {
    const p = { currency: "BRL", ...params };
    if (eventId) fbq("track", name, p, { eventID: eventId });
    else fbq("track", name, p);
  } catch {
    // O pixel nunca pode quebrar a página nem o checkout.
  }
}
