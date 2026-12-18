import "server-only";
import { isPlanId, ORDER_DESCRIPTION_PREFIX, PLANS } from "@/config/plans";
import { site } from "@/config/site";
import { decryptToken, encryptToken, newAccessToken } from "@/lib/server/access-token";
import { getPayment, mapAsaasStatus, paymentsForOrder, type AsaasPayment, type MappedStatus } from "@/lib/server/asaas";
import { sendAccessEmail } from "@/lib/server/email";
import { isYoga, orderRepo, type Order, type OrderRepo } from "@/lib/server/orders";

export { ORDER_DESCRIPTION_PREFIX };

export type Deps = {
  repo?: OrderRepo;
  email?: typeof sendAccessEmail;
  fetchPayment?: typeof getPayment;
  listPayments?: typeof paymentsForOrder;
  /** Origem usada quando NEXT_PUBLIC_SITE_URL está vazio. */
  origin?: string;
};

function baseUrl(origin?: string): string {
  return (site.siteUrl || origin || "").replace(/\/$/, "");
}

/** Página de obrigado do pedido. O token prova a posse (o link vai no e-mail). */
export function obrigadoUrlOf(orderId: string, token: string, origin?: string): string {
  return `${baseUrl(origin)}/obrigado?o=${orderId}&t=${encodeURIComponent(token)}`;
}

/** O link do conteúdo do plano (env YOGA_ACCESS_URL_*), ou null se ainda não foi configurado. Só chamar para pedido pago. */
export function contentUrlOf(order: Pick<Order, "plan">): string | null {
  if (!order.plan || !isPlanId(order.plan)) return null;
  const v = process.env[PLANS[order.plan].accessEnv]?.trim();
  return v && /^https?:\/\//i.test(v) ? v : null;
}

/** O link de acesso de um pedido pago: o do conteúdo, ou a página de obrigado enquanto o link não existe. null se não pago. */
export function accessUrlFor(order: Order, origin?: string): string | null {
  if (order.status !== "paid") return null;
  const content = contentUrlOf(order);
  if (content) return content;
  const token = decryptToken(order.access_token_enc);
  return token ? obrigadoUrlOf(order.id, token, origin) : null;
}

/**
 * Pending → paid, uma vez. Só quem ganha o update atômico cria o token e manda o e-mail.
 * Os demais recebem o link reconstruído do token guardado.
 * Ponto para ligar Meta depois: logo após o e-mail, aqui, o evento Purchase (CAPI) com event_id = won.id.
 */
export async function markPaid(orderId: string, deps: Deps = {}): Promise<{ accessUrl: string | null }> {
  const repo = deps.repo ?? orderRepo;
  // claimPaid só casa pedidos do yoga: pedido de outro produto nunca é marcado como pago nem recebe e-mail.
  const { token, hash } = newAccessToken();
  const won = await repo.claimPaid(orderId, {
    paid_at: new Date().toISOString(),
    access_token_hash: hash,
    access_token_enc: encryptToken(token),
  });
  if (!won) {
    const order = await repo.byId(orderId);
    return { accessUrl: order ? accessUrlFor(order, deps.origin) : null };
  }
  const accessUrl = contentUrlOf(won) ?? obrigadoUrlOf(won.id, token, deps.origin);
  await repo.log({ step: "paid", order_id: won.id, attempt_id: won.attempt_id, method: won.method, detail: { total_cents: won.total_cents, plan: won.plan } });

  const firstName = won.customer.name.trim().split(/\s+/)[0] || "";
  const planName = won.plan && isPlanId(won.plan) ? PLANS[won.plan].name : "Desafio";
  const mail = await (deps.email ?? sendAccessEmail)({ to: won.customer.email, firstName, planName, accessUrl });
  if (mail.ok) await repo.update(won.id, { email_sent_at: new Date().toISOString() });
  await repo.log({ step: "email", ok: mail.ok, order_id: won.id, detail: mail.ok ? null : { reason: mail.reason } });
  return { accessUrl };
}

/** Move um pedido para um status não pago. Pedido pago só sai de "paid" por reembolso ou chargeback. */
export async function markStatus(order: Order, status: Exclude<MappedStatus, "paid" | "pending">, reason: string | null, deps: Deps = {}) {
  const repo = deps.repo ?? orderRepo;
  if (!isYoga(order)) return;
  if (order.status === status) return;
  if (order.status === "paid" && status !== "refunded" && status !== "chargeback") return;
  await repo.update(order.id, { status, failure_reason: reason });
  await repo.log({ step: `status_${status}`, ok: status !== "failed", order_id: order.id, method: order.method, detail: reason ? { reason } : null });
}

/** Uma cobrança pertence ao pedido só se o Asaas diz (externalReference) e os ids batem (cobrança ou parcelamento). */
export function paymentMatches(order: Order, p: AsaasPayment): boolean {
  if (p.externalReference !== order.id) return false;
  if (p.id === order.asaas_payment_id) return true;
  return !!order.asaas_installment_id && p.installment === order.asaas_installment_id;
}

/**
 * Aplica o que o Asaas diz sobre uma cobrança ao pedido. O status sempre vem de um GET novo ao Asaas
 * (nunca do corpo do webhook), então um webhook forjado não libera nada.
 */
export async function applyPayment(order: Order, p: AsaasPayment, deps: Deps = {}): Promise<{ accessUrl: string | null }> {
  // Pedido de outro produto não é da nossa conta: sem log, sem mudança de status, sem e-mail.
  if (!isYoga(order)) return { accessUrl: null };
  if (!paymentMatches(order, p)) {
    await (deps.repo ?? orderRepo).log({ step: "payment_mismatch", ok: false, order_id: order.id, detail: { payment_id: p.id } });
    return { accessUrl: null };
  }
  const status = mapAsaasStatus(p.status);
  if (status === "paid") return markPaid(order.id, deps);
  if (status !== "pending") await markStatus(order, status, `asaas:${p.status}`, deps);
  return { accessUrl: null };
}

const STALE_MS = 3 * 60_000;

/** Pergunta direto ao Asaas sobre um pedido pendente (polling com ?check=1). */
export async function reconcile(order: Order, deps: Deps = {}): Promise<Order> {
  const repo = deps.repo ?? orderRepo;
  if (order.status !== "pending" || !isYoga(order)) return order;
  try {
    if (order.asaas_payment_id) {
      const p = await (deps.fetchPayment ?? getPayment)(order.asaas_payment_id);
      await applyPayment(order, p, deps);
    } else {
      const list = await (deps.listPayments ?? paymentsForOrder)(order.id);
      const p = list.find((x) => x.externalReference === order.id);
      if (p) {
        await repo.update(order.id, { asaas_payment_id: p.id, asaas_installment_id: p.installment ?? null });
        const fresh = { ...order, asaas_payment_id: p.id, asaas_installment_id: p.installment ?? null };
        await repo.log({ step: "reconciled", order_id: order.id, detail: { payment_id: p.id, status: p.status } });
        await applyPayment(fresh, p, deps);
      } else if (Date.now() - new Date(order.created_at).getTime() > STALE_MS) {
        await markStatus(order, "failed", "no_charge", deps);
      }
    }
  } catch (e) {
    await repo.log({ step: "reconcile", ok: false, order_id: order.id, detail: { error: String((e as Error).message).slice(0, 200) } });
  }
  return (await repo.byId(order.id)) ?? order;
}
