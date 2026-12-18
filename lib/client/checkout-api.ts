import type { AttemptStatusResponse, CheckoutError, CheckoutRequest, CheckoutResponse, OrderStatusResponse } from "@/lib/checkout-types";

export type PostCheckoutResult =
  | { ok: true; data: CheckoutResponse }
  | { ok: false; status: number; error: CheckoutError }
  | { ok: false; status: 0; error: { error: "network" } };

// Longer than the server's own provider timeout, so a slow charge is not cut short by us.
const CHECKOUT_TIMEOUT_MS = 45_000;

const timeoutSignal = (ms: number) => (typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(ms) : undefined);

/**
 * Creates (or, for a repeated attemptId, finds) the order. Never throws. A network failure, a
 * timeout or an unreadable 200 all mean "outcome unknown" and come back as status 0.
 * The body carries card data: it is never logged here.
 */
export async function postCheckout(body: CheckoutRequest): Promise<PostCheckoutResult> {
  const unknown = { ok: false, status: 0, error: { error: "network" } } as const;
  let res: Response;
  try {
    res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      credentials: "same-origin",
      cache: "no-store",
      signal: timeoutSignal(CHECKOUT_TIMEOUT_MS),
    });
  } catch {
    return unknown;
  }
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    // an empty or non-JSON body
  }
  if (res.status === 200) {
    const data = json as CheckoutResponse | null;
    return data && typeof data.orderId === "string" && typeof data.status === "string" ? { ok: true, data } : unknown;
  }
  const error = json && typeof json === "object" && typeof (json as CheckoutError).error === "string" ? (json as CheckoutError) : { error: "gateway" as const };
  return { ok: false, status: res.status, error };
}

export type FetchOrderOptions = {
  /** `?pix=1`: also return the QR of a pending Pix (only to restore the panel, never while polling). */
  withPix?: boolean;
  /** `?check=1`: the server asks the payment provider directly instead of waiting for the webhook. */
  check?: boolean;
  signal?: AbortSignal;
};

/** Status of an order. `null` on any failure. */
export async function fetchOrder(orderId: string, opts: FetchOrderOptions = {}): Promise<OrderStatusResponse | null> {
  const query = new URLSearchParams();
  if (opts.withPix) query.set("pix", "1");
  if (opts.check) query.set("check", "1");
  const qs = query.size > 0 ? `?${query}` : "";
  try {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}${qs}`, {
      signal: opts.signal,
      cache: "no-store",
      credentials: "same-origin",
    });
    if (res.status !== 200) return null;
    const json = (await res.json()) as OrderStatusResponse | null;
    return json && typeof json.status === "string" ? json : null;
  } catch {
    return null;
  }
}

const KNOWN_STATUSES = new Set<string>(["pending", "paid", "failed", "expired", "refunded", "chargeback"]);

export type ResolveAttemptResult = { found: false } | { found: true; data: AttemptStatusResponse } | null;

/**
 * Asks the server what became of an attempt (it never creates anything). 404: the request never
 * arrived. 200: its order. Anything else, or no answer: null (still unknown).
 */
export async function resolveAttempt(attemptId: string, signal?: AbortSignal): Promise<ResolveAttemptResult> {
  try {
    const res = await fetch(`/api/attempts/${encodeURIComponent(attemptId)}`, { signal, cache: "no-store", credentials: "same-origin" });
    if (res.status === 404) return { found: false };
    if (res.status !== 200) return null;
    const data = (await res.json()) as AttemptStatusResponse | null;
    // Only a body that matches the contract counts; an unknown status stays unknown.
    const known = data && typeof data.orderId === "string" && KNOWN_STATUSES.has(data.status) && (data.method === "pix" || data.method === "card");
    return known ? { found: true, data } : null;
  } catch {
    return null;
  }
}
