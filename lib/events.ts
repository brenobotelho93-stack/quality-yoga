// Eventos do funil do yoga. Vão para a tabela funnel_events (compartilhada com o Farol), sempre com props.produto = 'quality-yoga'.
// Lista fechada: o servidor rejeita nome ou chave de props que não esteja aqui. Nunca enviar nome, e-mail, telefone, CPF, CEP, cartão, Pix ou IP.
export const PRODUTO = "quality-yoga";

export const YOGA_EVENTS = [
  "yoga_page_view",
  "yoga_cta_click",
  "yoga_plans_view",
  "yoga_checkout_open",
  "yoga_checkout_data_ok",
  "yoga_method_select",
  "yoga_pay_submit",
  "yoga_pay_result",
  "yoga_pix_copy",
  "yoga_checkout_close",
  "yoga_purchase_view",
] as const;
export type YogaEvent = (typeof YOGA_EVENTS)[number];

export type EventProps = Partial<{
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  utm_term: string;
  referrer: string;
  device: "mobile" | "desktop";
  in_app: "instagram" | "facebook" | null;
  position: number;
  label: string;
  plan: string;
  value_cents: number;
  method: "pix" | "card";
  installments: number;
  ok: boolean;
  status: number;
  step: "data" | "pay" | "pix" | "wait";
}>;
