import "server-only";
import type { NextRequest } from "next/server";
import type { OrderStatusResponse } from "@/lib/checkout-types";
import { getPixQr } from "@/lib/server/asaas";
import { accessUrlFor, reconcile, type Deps } from "@/lib/server/fulfillment";
import { orderRepo, type Order } from "@/lib/server/orders";
import { hit as defaultHit } from "@/lib/server/ratelimit";
import { readAttemptCookie } from "@/lib/server/request";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const noStore = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

export type StatusDeps = Deps & { hit?: typeof defaultHit; qr?: typeof getPixQr };

/**
 * The order, only for the browser that created it: its qy_a cookie holds the order's attempt id. Anyone else gets
 * null, which the routes turn into a 404: an order id alone reveals nothing.
 */
export async function ownOrder(req: NextRequest, find: (repo: typeof orderRepo) => Promise<Order | null>, d: StatusDeps): Promise<Order | null> {
  const attempt = readAttemptCookie(req);
  if (!attempt) return null;
  const order = await find(d.repo ?? orderRepo);
  return order && order.attempt_id === attempt ? order : null;
}

/** Status body. `check`: ask Asaas now (rate limited per order). `withPix`: the QR of a pending Pix. */
export async function statusBody(req: NextRequest, order: Order, opts: { check: boolean; withPix: boolean }, d: StatusDeps): Promise<OrderStatusResponse> {
  const origin = new URL(req.url).origin;
  const deps = { ...d, origin };
  let o = order;
  if (opts.check && o.status === "pending" && (await (d.hit ?? defaultHit)(`chk:${o.id}`, 40, 600))) o = await reconcile(o, deps);
  const body: OrderStatusResponse = { status: o.status };
  if (o.status === "paid") {
    const url = accessUrlFor(o, origin);
    if (url) body.accessUrl = url;
    if (o.plan) body.plan = o.plan;
    body.totalCents = o.total_cents;
  }
  if (opts.withPix && o.status === "pending" && o.method === "pix" && o.asaas_payment_id) {
    try {
      const qr = await (d.qr ?? getPixQr)(o.asaas_payment_id);
      body.pix = { qr: qr.encodedImage, payload: qr.payload, expiresAt: qr.expirationDate };
    } catch {
      // the client keeps polling for it
    }
  }
  return body;
}
