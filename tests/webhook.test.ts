import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleWebhook } from "@/app/api/webhooks/asaas/route";
import type { Deps } from "@/lib/server/fulfillment";
import { PRODUTO, type Order } from "@/lib/server/orders";
import { createFakeOrders } from "./helpers/fake-orders";

process.env.ACCESS_TOKEN_KEY = "test-key-test-key-test-key-123456";
process.env.ASAAS_WEBHOOK_TOKEN = "whsec-test";

let repo: ReturnType<typeof createFakeOrders>;
let deps: Deps;
const fetchPayment = vi.fn();
const email = vi.fn();
let order: Order;

beforeEach(async () => {
  delete process.env.YOGA_ACCESS_URL_COMPLETO;
  repo = createFakeOrders();
  fetchPayment.mockReset();
  email.mockReset().mockResolvedValue({ ok: true });
  deps = { repo, fetchPayment, email };
  ({ order } = await repo.insert({
    attempt_id: crypto.randomUUID(),
    items: ["quality-yoga-completo"],
    plan: "completo",
    method: "pix",
    installments: 1,
    total_cents: 4790,
    customer: { name: "Maria Souza", email: "m@example.com", cpf: "52998224725", phone: "11988887777" },
  }));
  await repo.update(order.id, { asaas_payment_id: "pay_1" });
});

const hook = (body: unknown, token: string | null = "whsec-test") =>
  new NextRequest("https://x.test/api/webhooks/asaas", {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "asaas-access-token": token } : {}) },
    body: JSON.stringify(body),
  });
const event = (name: string, ref: unknown = order.id, id = "pay_1") => ({ id: "evt_1", event: name, payment: { id, externalReference: ref, status: "RECEIVED" } });
const asaasSays = (status: string, ref = order.id, id = "pay_1") => fetchPayment.mockResolvedValue({ id, status, value: 47.9, billingType: "PIX", externalReference: ref });

describe("POST /api/webhooks/asaas", () => {
  it("o produto deste site é 'quality-yoga'", () => {
    expect(PRODUTO).toBe("quality-yoga");
    expect(order.produto).toBe("quality-yoga");
  });

  it("401 sem o token ou com token errado", async () => {
    expect((await handleWebhook(hook(event("PAYMENT_RECEIVED"), null), deps)).status).toBe(401);
    expect((await handleWebhook(hook(event("PAYMENT_RECEIVED"), "nope"), deps)).status).toBe(401);
    expect(fetchPayment).not.toHaveBeenCalled();
    expect(repo.orders.get(order.id)!.status).toBe("pending");
  });

  it("pedido do yoga pago: e-mail com o link de acesso (env) e pedido marcado paid", async () => {
    process.env.YOGA_ACCESS_URL_COMPLETO = "https://membros.example.com/completo";
    asaasSays("RECEIVED");
    const res = await handleWebhook(hook(event("PAYMENT_RECEIVED")), deps);
    expect(res.status).toBe(200);
    const o = repo.orders.get(order.id)!;
    expect(o.status).toBe("paid");
    expect(o.access_token_hash).toBeTruthy();
    expect(email).toHaveBeenCalledTimes(1);
    expect(email.mock.calls[0][0]).toMatchObject({ to: "m@example.com", planName: "Plano Completo", accessUrl: "https://membros.example.com/completo" });
  });

  it("sem YOGA_ACCESS_URL_*, o e-mail leva à página /obrigado com o token do pedido", async () => {
    asaasSays("RECEIVED");
    await handleWebhook(hook(event("PAYMENT_RECEIVED")), deps);
    expect(email.mock.calls[0][0].accessUrl).toMatch(new RegExp(`/obrigado\\?o=${order.id}&t=`));
  });

  it("o mesmo evento duas vezes (CONFIRMED e depois RECEIVED) manda um só e-mail", async () => {
    asaasSays("CONFIRMED");
    await handleWebhook(hook(event("PAYMENT_CONFIRMED")), deps);
    await handleWebhook(hook(event("PAYMENT_CONFIRMED")), deps);
    const hash = repo.orders.get(order.id)!.access_token_hash;
    asaasSays("RECEIVED");
    await handleWebhook(hook(event("PAYMENT_RECEIVED")), deps);
    expect(email).toHaveBeenCalledTimes(1);
    expect(repo.orders.get(order.id)!.access_token_hash).toBe(hash);
  });

  it("confia no Asaas, não no corpo: um RECEIVED forjado para cobrança pendente não libera nada", async () => {
    asaasSays("PENDING");
    await handleWebhook(hook(event("PAYMENT_RECEIVED")), deps);
    expect(repo.orders.get(order.id)!.status).toBe("pending");
    expect(email).not.toHaveBeenCalled();
  });

  it.each(["farol", "jejum"])("IGNORA pedido de outro produto (%s): 200, sem chamar o Asaas, sem e-mail, sem mudar nada, sem log", async (produto) => {
    const other = repo.addOther(produto);
    const before = { ...other };
    const logsBefore = repo.logs.length;
    asaasSays("RECEIVED", other.id, "pay_other");
    const res = await handleWebhook(hook(event("PAYMENT_RECEIVED", other.id, "pay_other")), deps);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true });
    expect(fetchPayment).not.toHaveBeenCalled();
    expect(email).not.toHaveBeenCalled();
    expect(repo.orders.get(other.id)).toEqual(before);
    expect(repo.logs.length).toBe(logsBefore);
  });

  it("IGNORA externalReference que não é UUID, desconhecido ou ausente e eventos que não são de pagamento (200 silencioso)", async () => {
    const logsBefore = repo.logs.length;
    for (const body of [
      event("PAYMENT_RECEIVED", "ref-do-outro-sistema"),
      event("PAYMENT_RECEIVED", crypto.randomUUID()),
      event("PAYMENT_RECEIVED", null),
      event("PAYMENT_RECEIVED", 42),
      event("SUBSCRIPTION_CREATED"),
      { event: "PAYMENT_RECEIVED" },
    ]) {
      expect((await handleWebhook(hook(body), deps)).status).toBe(200);
    }
    expect(fetchPayment).not.toHaveBeenCalled();
    expect(email).not.toHaveBeenCalled();
    expect(repo.logs.length).toBe(logsBefore);
  });

  it("falha ao processar um pedido do yoga: 500 para o Asaas tentar de novo", async () => {
    fetchPayment.mockRejectedValue(new Error("asaas down"));
    expect((await handleWebhook(hook(event("PAYMENT_RECEIVED")), deps)).status).toBe(500);
  });

  it("reembolso de um pedido pago marca refunded", async () => {
    asaasSays("RECEIVED");
    await handleWebhook(hook(event("PAYMENT_RECEIVED")), deps);
    asaasSays("REFUNDED");
    await handleWebhook(hook(event("PAYMENT_REFUNDED")), deps);
    expect(repo.orders.get(order.id)!.status).toBe("refunded");
  });

  it("parcela de um cartão parcelado (cobrança diferente, mesmo installment) paga o pedido", async () => {
    await repo.update(order.id, { asaas_payment_id: "pay_p1", asaas_installment_id: "ins_1", method: "card", installments: 3 });
    fetchPayment.mockResolvedValue({ id: "pay_p2", status: "CONFIRMED", value: 15.97, billingType: "CREDIT_CARD", externalReference: order.id, installment: "ins_1" });
    await handleWebhook(hook(event("PAYMENT_CONFIRMED", order.id, "pay_p2")), deps);
    expect(repo.orders.get(order.id)!.status).toBe("paid");
  });
});
