import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isPlanId, ORDER_DESCRIPTION_PREFIX, PLANS, type PlanId } from "@/config/plans";
import type { CheckoutError, CheckoutResponse, PixData } from "@/lib/checkout-types";
import { quote } from "@/lib/pricing";
import { AsaasError, createPayment, findOrCreateCustomer, getPixQr, mapAsaasStatus } from "@/lib/server/asaas";
import { accessUrlFor, markPaid, markStatus, reconcile, type Deps } from "@/lib/server/fulfillment";
import { maskEmail, orderRepo, type Order, type OrderRepo } from "@/lib/server/orders";
import { hit as defaultHit } from "@/lib/server/ratelimit";
import { attemptCookie, clientIp, readJsonBody, userAgent } from "@/lib/server/request";
import { isValidCEP, isValidCPF, isValidEmail, isValidExpiry, isValidPhoneBR, luhn, onlyDigits, phoneDigitsBR } from "@/lib/validators";

export const runtime = "nodejs";
export const maxDuration = 60;

const headers = { "Cache-Control": "no-store" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Por IP: 8 pedidos de checkout em 10 min. Anti-carding: 6 tentativas de cartão por IP por hora, 200 no total em 10 min. */
const IP_LIMIT = 8;
const WINDOW = 600;
const CARD_IP_LIMIT = 6;
const CARD_ALL_LIMIT = 200;

const str = (min: number, max: number) => z.string().trim().min(min).max(max);

const Body = z
  .object({
    attemptId: z.string().regex(UUID),
    plan: z.string().max(20),
    method: z.enum(["pix", "card"]),
    installments: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    customer: z
      .object({
        name: str(5, 80).optional(),
        email: str(3, 254).optional(),
        cpf: str(11, 20).optional(),
        phone: str(8, 25).optional(),
        postalCode: str(8, 12).optional(),
        addressNumber: str(1, 10).optional(),
      })
      .strict(),
    card: z
      .object({
        holderName: str(2, 80),
        number: str(12, 25),
        expiryMonth: str(1, 2),
        expiryYear: str(2, 4),
        ccv: z.string().regex(/^\d{3,4}$/),
      })
      .strict()
      .optional(),
  })
  .strict();

type Body = z.infer<typeof Body>;

/** Checagens por campo que o schema não faz. Devolve os nomes dos campos ruins. */
function badFields(b: Body, now: Date): string[] {
  const bad: string[] = [];
  const c = b.customer;
  if (!isPlanId(b.plan)) bad.push("plan");
  if (b.method === "pix" && b.installments !== 1) bad.push("installments");
  if (!c.name || c.name.trim().split(/\s+/).length < 2) bad.push("name");
  if (!c.email || !isValidEmail(c.email)) bad.push("email");
  if (!c.cpf || !isValidCPF(c.cpf)) bad.push("cpf");
  if (!c.phone || !isValidPhoneBR(c.phone)) bad.push("phone");
  if (b.method === "card") {
    if (!b.card) bad.push("card");
    else {
      if (!luhn(b.card.number)) bad.push("number");
      if (!isValidExpiry(b.card.expiryMonth, b.card.expiryYear, now)) bad.push("expiry");
    }
    if (!c.postalCode || !isValidCEP(c.postalCode)) bad.push("cep");
    if (!c.addressNumber) bad.push("addressNumber");
  } else if (b.card) bad.push("card");
  return bad;
}

/** Toda resposta leva o cookie de posse da tentativa, para este navegador consultar o próprio pedido. */
function reply(attemptId: string, body: CheckoutResponse | CheckoutError, status = 200) {
  const res = NextResponse.json(body, { status, headers });
  res.cookies.set(attemptCookie(attemptId));
  return res;
}
const gone = () => NextResponse.json({ error: "gateway" }, { status: 410, headers });

/** Só navegadores de mesma origem podem postar. */
function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host);
  } catch {
    return false;
  }
}

async function pixOf(order: Order, getQr: typeof getPixQr): Promise<PixData | undefined> {
  if (!order.asaas_payment_id) return undefined;
  try {
    const qr = await getQr(order.asaas_payment_id);
    return { qr: qr.encodedImage, payload: qr.payload, expiresAt: qr.expirationDate };
  } catch {
    return undefined;
  }
}

export type CheckoutDeps = Deps & {
  hit?: typeof defaultHit;
  customer?: typeof findOrCreateCustomer;
  pay?: typeof createPayment;
  qr?: typeof getPixQr;
  now?: () => Date;
};

/** Resposta para um attemptId que já tem pedido (retry depois de um resultado desconhecido). */
async function existing(order: Order, b: Body, origin: string, d: CheckoutDeps) {
  const sameBuy = order.method === b.method && order.installments === b.installments && order.plan === b.plan;
  if (!sameBuy) return gone();
  const fresh = order.status === "pending" ? await reconcile(order, d) : order;
  if (fresh.status === "paid") {
    const accessUrl = accessUrlFor(fresh, origin);
    return accessUrl ? reply(b.attemptId, { orderId: fresh.id, status: "paid", accessUrl }) : reply(b.attemptId, { orderId: fresh.id, status: "pending" });
  }
  if (fresh.status !== "pending") return gone();
  // Ainda sendo criado por outra requisição: resultado desconhecido, o cliente mantém o mesmo id.
  if (!fresh.asaas_payment_id) return NextResponse.json({ error: "gateway" }, { status: 503, headers });
  if (fresh.method === "pix") {
    const pix = await pixOf(fresh, d.qr ?? getPixQr);
    return pix ? reply(b.attemptId, { orderId: fresh.id, status: "pending", pix }) : reply(b.attemptId, { orderId: fresh.id, status: "pending" });
  }
  return reply(b.attemptId, { orderId: fresh.id, status: "pending" });
}

export async function handleCheckout(req: NextRequest, d: CheckoutDeps = {}): Promise<NextResponse> {
  const repo: OrderRepo = d.repo ?? orderRepo;
  const hit = d.hit ?? defaultHit;
  const now = d.now?.() ?? new Date();
  const ip = clientIp(req);
  const origin = new URL(req.url).origin;
  const deps: CheckoutDeps = { ...d, repo, origin };

  if (!sameOrigin(req)) {
    await repo.log({ step: "blocked_origin", ok: false, ip, http_status: 403 });
    return NextResponse.json({ error: "invalid" }, { status: 403, headers });
  }
  if (!(await hit(`co:${ip}`, IP_LIMIT, WINDOW, { failOpen: false }))) {
    await repo.log({ step: "rate_limited", ok: false, ip, http_status: 429 });
    return NextResponse.json({ error: "rate_limited" }, { status: 429, headers });
  }

  const raw = await readJsonBody(req, 4096);
  if (!raw.ok) {
    await repo.log({ step: "invalid_body", ok: false, ip, http_status: raw.status });
    return NextResponse.json({ error: "invalid" }, { status: 400, headers });
  }
  const parsed = Body.safeParse(raw.data);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((i) => String(i.path.at(-1) ?? i.path[0] ?? "body")))];
    await repo.log({ step: "invalid", ok: false, ip, http_status: 400, detail: { fields } });
    return NextResponse.json({ error: "invalid", fields }, { status: 400, headers });
  }
  const b = parsed.data;
  const bad = badFields(b, now);
  if (bad.length > 0) {
    await repo.log({ step: "invalid", ok: false, ip, attempt_id: b.attemptId, method: b.method, http_status: 400, detail: { fields: bad } });
    return reply(b.attemptId, { error: "invalid", fields: bad }, 400);
  }

  const prior = await repo.byAttempt(b.attemptId);
  if (prior) {
    await repo.log({ step: "retry", order_id: prior.id, attempt_id: b.attemptId, method: b.method, ip, detail: { status: prior.status } });
    return existing(prior, b, origin, deps);
  }

  if (b.method === "card") {
    if (!(await hit(`cardip:${ip}`, CARD_IP_LIMIT, 3600)) || !(await hit("cardall", CARD_ALL_LIMIT, WINDOW))) {
      await repo.log({ step: "card_blocked", ok: false, ip, attempt_id: b.attemptId, method: "card", http_status: 429 });
      return reply(b.attemptId, { error: "rate_limited" }, 429);
    }
  }

  const planId = b.plan as PlanId;
  const plan = PLANS[planId];
  const q = quote(planId, b.method, b.installments);
  const c = b.customer;
  const customer = { name: (c.name ?? "").replace(/\s+/g, " "), email: (c.email ?? "").toLowerCase(), cpf: onlyDigits(c.cpf ?? ""), phone: phoneDigitsBR(c.phone ?? "") };
  const { order, created } = await repo.insert({ attempt_id: b.attemptId, items: [plan.item], plan: planId, method: b.method, installments: q.installments, total_cents: q.totalCents, customer });
  if (!created) return existing(order, b, origin, deps);
  const base = { order_id: order.id, attempt_id: b.attemptId, method: b.method, ip };
  await repo.log({ ...base, step: "order_created", detail: { plan: planId, installments: q.installments, total_cents: q.totalCents, email: maskEmail(customer.email), ua: userAgent(req).slice(0, 160) } });

  // Cliente. Nada foi cobrado ainda: qualquer falha aqui encerra a tentativa.
  let customerId: string;
  try {
    customerId = await (d.customer ?? findOrCreateCustomer)(customer);
    await repo.update(order.id, { asaas_customer_id: customerId });
  } catch (e) {
    const err = e instanceof AsaasError ? e : new AsaasError(0);
    await markStatus(order, "failed", `customer:${err.status}`, deps);
    await repo.log({ ...base, step: "customer_error", ok: false, http_status: err.status, detail: { errors: err.errors } });
    if (err.status === 400) return reply(b.attemptId, { error: "invalid", message: err.description }, 400);
    return reply(b.attemptId, { error: "gateway" }, 502);
  }

  // Cobrança. A descrição começa com "Quality Yoga" (a conta Asaas é compartilhada) e o externalReference é o UUID do pedido.
  let payment;
  try {
    payment = await (d.pay ?? createPayment)({
      customerId,
      orderId: order.id,
      description: `${ORDER_DESCRIPTION_PREFIX}: Desafio Quality Yoga, ${plan.name}`,
      method: b.method,
      installments: q.installments as 1 | 2 | 3,
      totalCents: q.totalCents,
      remoteIp: ip,
      card: b.card && { holderName: b.card.holderName, number: onlyDigits(b.card.number), expiryMonth: b.card.expiryMonth.padStart(2, "0"), expiryYear: b.card.expiryYear.length === 2 ? `20${b.card.expiryYear}` : b.card.expiryYear, ccv: b.card.ccv },
      holder: b.method === "card" ? { ...customer, postalCode: onlyDigits(c.postalCode ?? ""), addressNumber: c.addressNumber ?? "" } : undefined,
    });
  } catch (e) {
    const err = e instanceof AsaasError ? e : new AsaasError(0);
    if (err.status >= 400 && err.status < 500) {
      // O Asaas recusou: não existe cobrança.
      await markStatus(order, "failed", `payment:${err.errors[0]?.code ?? err.status}`, deps);
      if (b.method === "card") {
        await repo.log({ ...base, step: "card_declined", ok: false, http_status: 402, detail: { asaas_status: err.status, errors: err.errors } });
        return reply(b.attemptId, { error: "declined", message: err.description }, 402);
      }
      await repo.log({ ...base, step: "payment_error", ok: false, http_status: 400, detail: { asaas_status: err.status, errors: err.errors } });
      return reply(b.attemptId, { error: "invalid", message: err.description }, 400);
    }
    // Timeout, rede ou 5xx: a cobrança pode existir. O pedido fica pendente; o reconcile acha.
    await repo.log({ ...base, step: "payment_unknown", ok: false, http_status: 502, detail: { asaas_status: err.status, errors: err.errors } });
    return reply(b.attemptId, { error: "gateway" }, 502);
  }

  await repo.update(order.id, { asaas_payment_id: payment.id, asaas_installment_id: payment.installment ?? null });
  const charged: Order = { ...order, asaas_customer_id: customerId, asaas_payment_id: payment.id, asaas_installment_id: payment.installment ?? null };
  await repo.log({ ...base, step: "payment_created", detail: { payment_id: payment.id, status: payment.status, value: payment.value } });

  if (b.method === "pix") {
    const pix = await pixOf(charged, d.qr ?? getPixQr);
    if (!pix) await repo.log({ ...base, step: "pix_qr_error", ok: false });
    return pix ? reply(b.attemptId, { orderId: order.id, status: "pending", pix }) : reply(b.attemptId, { orderId: order.id, status: "pending" });
  }

  const status = mapAsaasStatus(payment.status);
  if (status === "paid") {
    const { accessUrl } = await markPaid(order.id, deps);
    if (accessUrl) return reply(b.attemptId, { orderId: order.id, status: "paid", accessUrl });
    return reply(b.attemptId, { orderId: order.id, status: "pending" });
  }
  if (status === "pending") return reply(b.attemptId, { orderId: order.id, status: "pending" });
  await markStatus(charged, "failed", `asaas:${payment.status}`, deps);
  await repo.log({ ...base, step: "card_declined", ok: false, http_status: 402, detail: { asaas_status: payment.status } });
  return reply(b.attemptId, { error: "declined" }, 402);
}

export function POST(req: NextRequest) {
  return handleCheckout(req);
}
