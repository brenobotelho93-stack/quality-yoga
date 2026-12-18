// Planos e preços do Os 5 Movimentos-Base (Quality Yoga). Centavos inteiros. O servidor recalcula tudo a partir daqui:
// o navegador nunca manda preço.
export type PlanId = "essencial" | "completo";

export const PLANS: Record<PlanId, { id: PlanId; name: string; item: string; priceCents: number; accessEnv: string }> = {
  essencial: { id: "essencial", name: "Plano Essencial", item: "quality-yoga-essencial", priceCents: 2790, accessEnv: "YOGA_ACCESS_URL_ESSENCIAL" },
  completo: { id: "completo", name: "Plano Completo", item: "quality-yoga-completo", priceCents: 4790, accessEnv: "YOGA_ACCESS_URL_COMPLETO" },
};

export const PLAN_IDS = Object.keys(PLANS) as PlanId[];
export const GUARANTEE_DAYS = 7;
export const MAX_INSTALLMENTS = 3;
/** Prefixo da descrição da cobrança no Asaas (a conta é compartilhada com o Farol e o Jejum). */
export const ORDER_DESCRIPTION_PREFIX = "Quality Yoga";

export function isPlanId(v: unknown): v is PlanId {
  return typeof v === "string" && Object.hasOwn(PLANS, v);
}
