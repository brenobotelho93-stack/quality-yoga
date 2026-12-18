import { isPlanId, MAX_INSTALLMENTS, PLANS, type PlanId } from "@/config/plans";

export type Quote = { plan: PlanId; method: "pix" | "card"; installments: number; totalCents: number; installmentCents: number };

/**
 * O preço é sempre o do servidor. Pix: 1x. Cartão: de 1 a 3x sem juros (o total é o mesmo; a parcela mostrada é o piso
 * da divisão, o Asaas recebe totalValue e divide).
 */
export function quote(plan: unknown, method: "pix" | "card", installments = 1): Quote {
  if (!isPlanId(plan)) throw new Error(`unknown plan: ${String(plan)}`);
  if (method !== "pix" && method !== "card") throw new Error("unsupported payment method");
  if (!Number.isInteger(installments) || installments < 1 || installments > MAX_INSTALLMENTS) throw new Error("invalid installments");
  if (method === "pix" && installments !== 1) throw new Error("Pix only supports 1 installment");
  const totalCents = PLANS[plan].priceCents;
  return { plan, method, installments, totalCents, installmentCents: Math.floor(totalCents / installments) };
}
