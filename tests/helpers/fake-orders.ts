import type { CheckoutLog, NewOrder, Order, OrderRepo } from "@/lib/server/orders";

// Cópia local (não importada): alguns testes dão vi.mock no módulo orders.
const PRODUTO = "quality-yoga";
const isYoga = (o: { produto?: string }) => o.produto === PRODUTO;

/** OrderRepo em memória com a mesma semântica do Supabase: guarda também linhas de outros produtos, que o yoga nunca vê. */
export function createFakeOrders() {
  const orders = new Map<string, Order>();
  const logs: CheckoutLog[] = [];
  const repo: OrderRepo & { orders: Map<string, Order>; logs: CheckoutLog[]; addOther: (produto: string, patch?: Partial<Order>) => Order } = {
    orders,
    logs,
    addOther(produto, patch = {}) {
      const o: Order = {
        id: crypto.randomUUID(),
        session_id: null,
        attempt_id: crypto.randomUUID(),
        items: ["estudio-viral-v2"],
        plan: "estudio",
        method: "pix",
        installments: 1,
        total_cents: 1990,
        customer: { name: "Outro Comprador", email: "o@example.com", cpf: "52998224725", phone: "11988887777" },
        asaas_customer_id: null,
        asaas_payment_id: "pay_other",
        asaas_installment_id: null,
        status: "pending",
        access_token_hash: null,
        access_token_enc: null,
        email_sent_at: null,
        purchase_sent_at: null,
        paid_at: null,
        failure_reason: null,
        produto,
        created_at: new Date().toISOString(),
        ...patch,
      };
      orders.set(o.id, o);
      return o;
    },
    async byId(id) {
      const o = orders.get(id) ?? null;
      return o && isYoga(o) ? o : null;
    },
    async byIdAnyProduto(id) {
      return orders.get(id) ?? null;
    },
    async byAttempt(a) {
      return [...orders.values()].find((o) => o.attempt_id === a && isYoga(o)) ?? null;
    },
    async insert(o: NewOrder) {
      const prior = await repo.byAttempt(o.attempt_id);
      if (prior) return { order: prior, created: false };
      const order: Order = {
        ...o,
        id: crypto.randomUUID(),
        session_id: null,
        asaas_customer_id: null,
        asaas_payment_id: null,
        asaas_installment_id: null,
        status: "pending",
        access_token_hash: null,
        access_token_enc: null,
        email_sent_at: null,
        purchase_sent_at: null,
        paid_at: null,
        failure_reason: null,
        provider: "asaas",
        produto: PRODUTO,
        created_at: new Date().toISOString(),
      };
      orders.set(order.id, order);
      return { order, created: true };
    },
    async update(id, patch) {
      const o = orders.get(id);
      if (o && isYoga(o)) orders.set(id, { ...o, ...patch });
    },
    async claimPaid(id, patch) {
      const o = orders.get(id);
      if (!o || o.status === "paid" || !isYoga(o)) return null;
      const next = { ...o, ...patch, status: "paid" as const };
      orders.set(id, next);
      return next;
    },
    async log(l) {
      logs.push(l);
    },
  };
  return repo;
}
