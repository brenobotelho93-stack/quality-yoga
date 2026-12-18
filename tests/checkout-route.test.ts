import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleCheckout, type CheckoutDeps } from "@/app/api/checkout/route";
import { handleOrder } from "@/app/api/orders/[id]/route";
import { AsaasError } from "@/lib/server/asaas";
import { createFakeOrders } from "./helpers/fake-orders";

process.env.ACCESS_TOKEN_KEY = "test-key-test-key-test-key-123456";

const customer = { name: "Maria Souza", email: "maria@example.com", cpf: "529.982.247-25", phone: "(11) 98888-7777" };
const card = { holderName: "MARIA SOUZA", number: "4111 1111 1111 1111", expiryMonth: "12", expiryYear: "35", ccv: "123" };

const post = (body: unknown, ip = "1.2.3.4") =>
  new NextRequest("https://x.test/api/checkout", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip, "user-agent": "UA-test", host: "x.test" },
    body: JSON.stringify(body),
  });
const get = (url: string, attempt: string | null) => new NextRequest(url, { headers: { cookie: attempt ? `qy_a=${attempt}` : "" } });

const pixBody = (over: object = {}) => ({ attemptId: crypto.randomUUID(), plan: "essencial", method: "pix", installments: 1, customer, ...over });
const cardBody = (over: object = {}) => ({ attemptId: crypto.randomUUID(), plan: "completo", method: "card", installments: 3, customer: { ...customer, postalCode: "01310100", addressNumber: "100" }, card, ...over });

let repo: ReturnType<typeof createFakeOrders>;
let deps: CheckoutDeps;
const pay = vi.fn();
const fetchPayment = vi.fn();
const email = vi.fn();

beforeEach(() => {
  delete process.env.YOGA_ACCESS_URL_ESSENCIAL;
  repo = createFakeOrders();
  pay.mockReset();
  fetchPayment.mockReset();
  email.mockReset().mockResolvedValue({ ok: true });
  deps = {
    repo,
    hit: vi.fn().mockResolvedValue(true),
    customer: vi.fn().mockResolvedValue("cus_1"),
    pay,
    qr: vi.fn().mockResolvedValue({ encodedImage: "PNG", payload: "000201", expirationDate: "2026-12-18 23:59:59" }),
    fetchPayment,
    listPayments: vi.fn().mockResolvedValue([]),
    email,
  };
});

describe("POST /api/checkout: payload inválido", () => {
  it.each([
    ["corpo que não é JSON", "not json"],
    ["objeto vazio", {}],
    ["plano desconhecido", pixBody({ plan: "gratis" })],
    ["campo extra (preço vindo do cliente)", pixBody({ totalCents: 1 })],
    ["Pix parcelado", pixBody({ installments: 3 })],
    ["4 parcelas", cardBody({ installments: 4 })],
    ["CPF inválido", pixBody({ customer: { ...customer, cpf: "111.111.111-11" } })],
    ["cartão sem os dados do cartão", cardBody({ card: undefined })],
    ["Pix com cartão junto", pixBody({ card })],
  ])("400 e nada é gravado nem cobrado: %s", async (_n, body) => {
    const res = await handleCheckout(post(body), deps);
    expect(res.status).toBe(400);
    expect(repo.orders.size).toBe(0);
    expect(pay).not.toHaveBeenCalled();
  });
});

describe("POST /api/checkout", () => {
  it("Pix: grava produto='quality-yoga' com plano e preço do servidor; a cobrança diz Quality Yoga e leva o id do pedido", async () => {
    pay.mockResolvedValue({ id: "pay_1", status: "PENDING", value: 27.9, billingType: "PIX" });
    const res = await handleCheckout(post(pixBody()), deps);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ status: "pending", pix: { payload: "000201" } });
    const o = repo.orders.get(body.orderId)!;
    expect(o).toMatchObject({ produto: "quality-yoga", plan: "essencial", items: ["quality-yoga-essencial"], total_cents: 2790, method: "pix", asaas_payment_id: "pay_1" });
    expect(pay.mock.calls[0][0]).toMatchObject({ orderId: o.id, totalCents: 2790 });
    expect(pay.mock.calls[0][0].description).toMatch(/^Quality Yoga/);
    expect(res.headers.get("set-cookie")).toMatch(/qy_a=/);
  });

  it("cartão 3x: manda totalValue do plano completo (R$ 47,90), não o que o cliente quiser", async () => {
    pay.mockResolvedValue({ id: "pay_1", status: "PENDING", value: 47.9, billingType: "CREDIT_CARD", installment: "ins_1" });
    const res = await handleCheckout(post(cardBody()), deps);
    expect(res.status).toBe(200);
    const o = [...repo.orders.values()][0];
    expect(o).toMatchObject({ plan: "completo", total_cents: 4790, installments: 3, asaas_installment_id: "ins_1" });
    expect(pay.mock.calls[0][0]).toMatchObject({ totalCents: 4790, installments: 3 });
  });

  it("cartão recusado: 402 e pedido failed", async () => {
    pay.mockRejectedValue(new AsaasError(400, [{ code: "invalid_creditCard", description: "Transação não autorizada" }]));
    const res = await handleCheckout(post(cardBody()), deps);
    expect(res.status).toBe(402);
    expect([...repo.orders.values()][0].status).toBe("failed");
  });

  it("mesmo attemptId duas vezes não cobra duas vezes", async () => {
    pay.mockResolvedValue({ id: "pay_1", status: "PENDING", value: 27.9, billingType: "PIX" });
    const b = pixBody();
    await handleCheckout(post(b), deps);
    await handleCheckout(post(b), deps);
    expect(pay).toHaveBeenCalledTimes(1);
    expect(repo.orders.size).toBe(1);
  });
});

describe("GET /api/orders/[id]", () => {
  it("o link de acesso só aparece com o pedido pago e para o dono (cookie); pendente não expõe nada", async () => {
    process.env.YOGA_ACCESS_URL_ESSENCIAL = "https://membros.example.com/essencial";
    pay.mockResolvedValue({ id: "pay_1", status: "PENDING", value: 27.9, billingType: "PIX" });
    const b = pixBody();
    const { orderId } = await (await handleCheckout(post(b), deps)).json();
    const url = `https://x.test/api/orders/${orderId}`;

    const pending = await (await handleOrder(get(url, b.attemptId), orderId, deps)).json();
    expect(pending.status).toBe("pending");
    expect(JSON.stringify(pending)).not.toContain("membros.example.com");

    expect((await handleOrder(get(url, null), orderId, deps)).status).toBe(404);
    expect((await handleOrder(get(url, crypto.randomUUID()), orderId, deps)).status).toBe(404);

    await repo.claimPaid(orderId, { paid_at: new Date().toISOString() });
    const paid = await (await handleOrder(get(url, b.attemptId), orderId, deps)).json();
    expect(paid).toMatchObject({ status: "paid", accessUrl: "https://membros.example.com/essencial" });
    expect((await handleOrder(get(url, null), orderId, deps)).status).toBe(404);
  });

  it("pedido de outro produto é 404, mesmo com o cookie certo", async () => {
    const other = repo.addOther("jejum");
    expect((await handleOrder(get(`https://x.test/api/orders/${other.id}`, other.attempt_id), other.id, deps)).status).toBe(404);
  });
});
