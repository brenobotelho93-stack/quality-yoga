import type { PayMethod } from "@/lib/checkout-types";
import type { PostCheckoutResult } from "@/lib/client/checkout-api";

// The server treats a repeated attemptId as the same order. This policy is what keeps a retry from
// charging twice: when the last outcome is unknown, the next try must carry the same id.

export type Attempt = { id: string; fingerprint: string };

/**
 * How the last POST /api/checkout ended. `none`: no attempt yet, or it settled. `in_flight`: sent and
 * not answered (a reload or a close in the middle): as unknown as `network`.
 */
export type AttemptOutcome = "none" | "in_flight" | "network" | "server_error" | "declined" | "invalid" | "expired";

/** An attempt whose outcome is unknown. Persisted (vsl_state_v1), so it survives a close or a reload. No card or buyer data. */
export type PendingAttempt = Attempt & {
  outcome: "in_flight" | "network" | "server_error";
  method: PayMethod;
  /** The amount requested (from the quote), for the Purchase event if this attempt turns out paid. */
  totalCents?: number;
};

const isUnknown = (o: AttemptOutcome) => o === "in_flight" || o === "network" || o === "server_error";

/** What is being bought and how: the same fingerprint means the same purchase. Item order does not matter. */
export function fingerprintOf(plan: string, method: PayMethod, installments: number, parentOrderId?: string, bumps: readonly string[] = []): string {
  // Add-ons change the amount, so they are part of the purchase (a plain package keeps the old shape).
  const extra = bumps.length > 0 ? `|+${[...bumps].sort().join("+")}` : "";
  return `${plan}|${parentOrderId ?? ""}|${method}|${installments}${extra}`;
}

/**
 * Same id only when the purchase is unchanged AND the last outcome is unknown (`in_flight`,
 * `network`, `server_error`: the charge may exist). Every other case starts a new attempt.
 */
export function nextAttempt(current: Attempt | null, fp: string, last: AttemptOutcome, newId: () => string): Attempt {
  if (current && current.fingerprint === fp && isUnknown(last)) return { id: current.id, fingerprint: current.fingerprint };
  return { id: newId(), fingerprint: fp };
}

/** A v4 UUID (the server validates the attempt id as one). `crypto.randomUUID` is missing on plain http. */
export function randomAttemptId(): string {
  try {
    if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch {
    // fall through to the manual v4 below
  }
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * The persisted attempt after the server's answer. Only a definitive answer clears it: a readable
 * 2xx (an order id takes over), 400, 402 or 410. Everything else keeps it: status 0 (network,
 * timeout, unreadable 2xx) as `network`, any other status (401, 403, 404, 408, 409, 413, 422, 429,
 * 5xx…) as `server_error`. A status nobody planned for must never lead to a new id.
 */
export function attemptAfter(sent: PendingAttempt, res: PostCheckoutResult): PendingAttempt | null {
  if (res.ok) return null;
  if (res.status === 0) return { ...sent, outcome: "network" };
  if (res.status === 400 || res.status === 402 || res.status === 410) return null;
  return { ...sent, outcome: "server_error" };
}

/** An unresolved attempt for another purchase: nothing new may be sent until it is resolved. */
export function blocksNewAttempt(pending: PendingAttempt | null, fp: string): boolean {
  return !!pending && pending.fingerprint !== fp;
}
