import "server-only";
import { db } from "@/lib/server/supabase";

// Acesso aos pedidos do Quality Yoga. A tabela `orders` é COMPARTILHADA com o Farol e o Jejum (mesmo projeto Supabase):
// toda leitura e escrita aqui é limitada a `produto = 'quality-yoga'`, e linhas de outros produtos nunca são devolvidas,
// cobradas, entregues nem alteradas por este site.
// De propósito não tocamos (alimentam as views do Farol): sessions, answers, leads, funnel_events, checkout_leads,
// checkout_logs, payment_webhooks, rate_hits, delivery_events.

export type OrderStatus = "pending" | "paid" | "failed" | "refunded" | "chargeback" | "expired";

export type OrderCustomer = { name: string; email: string; cpf: string; phone: string };

export type Order = {
  id: string;
  /** Sempre null: orders.session_id referencia a tabela sessions do Farol. */
  session_id: string | null;
  attempt_id: string;
  /** ["quality-yoga-essencial"] ou ["quality-yoga-completo"] */
  items: string[];
  /** "essencial" | "completo" */
  plan: string | null;
  method: "pix" | "card";
  installments: number;
  total_cents: number;
  customer: OrderCustomer;
  asaas_customer_id: string | null;
  asaas_payment_id: string | null;
  asaas_installment_id: string | null;
  status: OrderStatus;
  access_token_hash: string | null;
  access_token_enc: string | null;
  email_sent_at: string | null;
  purchase_sent_at: string | null;
  paid_at: string | null;
  failure_reason: string | null;
  provider?: "asaas" | "stripe";
  currency?: string;
  /** Sempre PRODUTO nas linhas deste site. */
  produto?: string;
  created_at: string;
};

export type NewOrder = Pick<Order, "attempt_id" | "items" | "plan" | "method" | "installments" | "total_cents" | "customer">;

export type CheckoutLog = {
  step: string;
  ok?: boolean;
  order_id?: string | null;
  attempt_id?: string | null;
  method?: string | null;
  http_status?: number | null;
  ip?: string | null;
  detail?: Record<string, unknown> | null;
};

export interface OrderRepo {
  /** O pedido do yoga com este id. Pedido de outro produto lê como null. */
  byId(id: string): Promise<Order | null>;
  /** Como byId, mas de qualquer produto. Só o webhook usa, para separar "não é nosso" de "desconhecido". */
  byIdAnyProduto(id: string): Promise<Order | null>;
  byAttempt(attemptId: string): Promise<Order | null>;
  /** Insere, ou devolve o pedido existente do mesmo attempt_id (`created: false`). */
  insert(o: NewOrder): Promise<{ order: Order; created: boolean }>;
  update(id: string, patch: Partial<Order>): Promise<void>;
  /** pending→paid atômico (qualquer status menos paid), só linhas do yoga. Devolve a linha só para quem ganhou. */
  claimPaid(id: string, patch: Partial<Order>): Promise<Order | null>;
  /** Log operacional (só console: checkout_logs é do Farol). Nunca lança. */
  log(l: CheckoutLog): Promise<void>;
}

/** Valor de orders.produto deste site. Único lugar que o define. */
export const PRODUTO = "quality-yoga";
/** Só linhas com produto = PRODUTO são nossas. */
export const isYoga = (o: Pick<Order, "produto"> | null | undefined): boolean => !!o && o.produto === PRODUTO;
const yogaOnly = (o: Order | null): Order | null => (o && isYoga(o) ? o : null);

function fail(what: string): never {
  throw new Error(`orders: ${what}`);
}

export const orderRepo: OrderRepo = {
  async byId(id) {
    const { data, error } = await db().from("orders").select("*").eq("id", id).maybeSingle();
    if (error) fail("byId");
    return yogaOnly(data as Order | null);
  },
  async byIdAnyProduto(id) {
    const { data, error } = await db().from("orders").select("*").eq("id", id).maybeSingle();
    if (error) fail("byIdAnyProduto");
    return data as Order | null;
  },
  async byAttempt(attemptId) {
    const { data, error } = await db().from("orders").select("*").eq("attempt_id", attemptId).maybeSingle();
    if (error) fail("byAttempt");
    return yogaOnly(data as Order | null);
  },
  async insert(o) {
    // produto é explícito (o default da coluna é 'farol'); session_id fica null. `provider` NÃO é enviado (a coluna só
    // existe depois da migração 0013 do Farol; o default dela é asaas).
    const row = { ...o, produto: PRODUTO, session_id: null };
    const { data, error } = await db().from("orders").upsert(row, { onConflict: "attempt_id", ignoreDuplicates: true }).select("*");
    if (error) fail("insert");
    const created = (data ?? [])[0] as Order | undefined;
    if (created) return { order: created, created: true };
    const existing = await this.byAttempt(o.attempt_id);
    if (!existing) fail("insert");
    return { order: existing, created: false };
  },
  async update(id, patch) {
    const { error } = await db()
      .from("orders")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("produto", PRODUTO);
    if (error) fail("update");
  },
  async claimPaid(id, patch) {
    const { data, error } = await db()
      .from("orders")
      .update({ ...patch, status: "paid", updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("produto", PRODUTO)
      .neq("status", "paid")
      .select("*");
    if (error) fail("claimPaid");
    return ((data ?? [])[0] as Order | undefined) ?? null;
  },
  async log(l) {
    // Nunca lança: falha de log não pode quebrar pagamento. Sem tabela: o log do container é o rastro.
    try {
      if (l.ok === false || l.step === "paid" || l.step === "email" || l.step === "order_created") console.log(JSON.stringify({ app: "quality-yoga", ...l }));
    } catch {
      // ignore
    }
  },
};

/** `ma***@gmail.com`: dá para distinguir compradores num log, não para contatá-los. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  return `${local.slice(0, 2)}***@${domain}`;
}
