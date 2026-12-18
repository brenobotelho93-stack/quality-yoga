import "server-only";

// Asaas REST client. The API key never leaves the server and is never logged. Card data passes
// through to Asaas only: no function here logs or stores it.

export class AsaasError extends Error {
  constructor(
    public status: number,
    public errors: { code?: string; description?: string }[] = [],
  ) {
    super(`asaas ${status}`);
  }
  /** The first description from Asaas (safe to show: it never echoes card data). */
  get description(): string | undefined {
    return this.errors.find((e) => e.description)?.description;
  }
}

const TIMEOUT_MS = 30_000;

export function asaasBase(): string {
  return process.env.ASAAS_ENV === "sandbox" ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3";
}

export async function asaas<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const key = process.env.ASAAS_API_KEY;
  if (!key) throw new AsaasError(0, [{ code: "config", description: "ASAAS_API_KEY ausente" }]);
  let res: Response;
  try {
    res = await fetch(`${asaasBase()}${path}`, {
      method: init.method ?? "GET",
      headers: { access_token: key, "content-type": "application/json", "User-Agent": "quality-yoga" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new AsaasError(0, [{ code: "network" }]);
  }
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    // empty body
  }
  if (!res.ok) {
    const errors = (json as { errors?: { code?: string; description?: string }[] } | null)?.errors;
    throw new AsaasError(res.status, Array.isArray(errors) ? errors.slice(0, 5) : []);
  }
  return json as T;
}

export type AsaasPayment = {
  id: string;
  status: string;
  value: number;
  billingType: string;
  externalReference?: string | null;
  installment?: string | null;
  invoiceUrl?: string;
  /** Present on card payments: the token lets a later charge use the same card without the number. */
  creditCard?: { creditCardNumber?: string; creditCardBrand?: string; creditCardToken?: string };
};

export type PixQr = { encodedImage: string; payload: string; expirationDate: string };

export type CustomerInput = { name: string; email: string; cpf: string; phone: string };

export async function findOrCreateCustomer(c: CustomerInput): Promise<string> {
  const found = await asaas<{ data?: { id: string; deleted?: boolean }[] }>(`/customers?cpfCnpj=${encodeURIComponent(c.cpf)}&limit=1`);
  const existing = found.data?.find((x) => !x.deleted);
  if (existing) return existing.id;
  const created = await asaas<{ id: string }>("/customers", {
    method: "POST",
    // notificationDisabled: the buyer gets our e-mail, not Asaas' charge notices.
    body: { name: c.name, email: c.email, cpfCnpj: c.cpf, mobilePhone: c.phone, notificationDisabled: true },
  });
  return created.id;
}

/** Today in São Paulo as YYYY-MM-DD. */
export function todaySP(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export type PaymentInput = {
  customerId: string;
  orderId: string;
  description: string;
  method: "pix" | "card";
  installments: 1 | 2 | 3;
  totalCents: number;
  remoteIp: string;
  /** A saved card (creditCardToken from an earlier payment of the same customer): no card data, no holder. */
  cardToken?: string;
  card?: { holderName: string; number: string; expiryMonth: string; expiryYear: string; ccv: string };
  holder?: { name: string; email: string; cpf: string; phone: string; postalCode: string; addressNumber: string };
};

/** The body sent to POST /payments. Exported for tests; holds card data, so never log it. */
export function paymentBody(p: PaymentInput, now = new Date()): Record<string, unknown> {
  const body: Record<string, unknown> = {
    customer: p.customerId,
    billingType: p.method === "pix" ? "PIX" : "CREDIT_CARD",
    dueDate: todaySP(now),
    description: p.description.slice(0, 500),
    externalReference: p.orderId,
  };
  const total = p.totalCents / 100;
  if (p.method === "card" && p.installments > 1) {
    body.installmentCount = p.installments;
    body.totalValue = total;
  } else {
    body.value = total;
  }
  if (p.method === "card" && p.cardToken) {
    body.creditCardToken = p.cardToken;
    body.remoteIp = p.remoteIp;
  } else if (p.method === "card") {
    body.creditCard = p.card;
    body.creditCardHolderInfo = p.holder && {
      name: p.holder.name,
      email: p.holder.email,
      cpfCnpj: p.holder.cpf,
      postalCode: p.holder.postalCode,
      addressNumber: p.holder.addressNumber,
      phone: p.holder.phone,
      mobilePhone: p.holder.phone,
    };
    body.remoteIp = p.remoteIp;
  }
  return body;
}

export function createPayment(p: PaymentInput): Promise<AsaasPayment> {
  return asaas<AsaasPayment>("/payments", { method: "POST", body: paymentBody(p) });
}

export function getPayment(id: string): Promise<AsaasPayment> {
  return asaas<AsaasPayment>(`/payments/${encodeURIComponent(id)}`);
}

/** Payments created for an order (looked up by externalReference), oldest first. */
export async function paymentsForOrder(orderId: string): Promise<AsaasPayment[]> {
  const r = await asaas<{ data?: AsaasPayment[] }>(`/payments?externalReference=${encodeURIComponent(orderId)}&limit=20`);
  return r.data ?? [];
}

/** Removes a charge that was not paid (a class Pix left open when the buyer pays another way). */
export async function cancelPayment(id: string): Promise<void> {
  await asaas(`/payments/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function getPixQr(paymentId: string): Promise<PixQr> {
  return asaas<PixQr>(`/payments/${encodeURIComponent(paymentId)}/pixQrCode`);
}

/** Asaas statuses that mean the money is confirmed. */
export const PAID_STATUSES = new Set(["CONFIRMED", "RECEIVED", "RECEIVED_IN_CASH"]);
/** Statuses where the charge is still open. */
export const OPEN_STATUSES = new Set(["PENDING", "AWAITING_RISK_ANALYSIS", "AUTHORIZED"]);

export type MappedStatus = "pending" | "paid" | "failed" | "expired" | "refunded" | "chargeback";

export function mapAsaasStatus(s: string): MappedStatus {
  if (PAID_STATUSES.has(s)) return "paid";
  if (OPEN_STATUSES.has(s)) return "pending";
  if (s === "OVERDUE") return "expired";
  if (s === "REFUNDED" || s === "REFUND_REQUESTED" || s === "REFUND_IN_PROGRESS") return "refunded";
  if (s.startsWith("CHARGEBACK")) return "chargeback";
  return "failed";
}
