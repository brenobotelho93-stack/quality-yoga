import { NextResponse, type NextRequest } from "next/server";
import type { AttemptStatusResponse } from "@/lib/checkout-types";
import { noStore, statusBody, UUID, type StatusDeps } from "@/lib/server/order-status";
import { orderRepo } from "@/lib/server/orders";
import { attemptCookie } from "@/lib/server/request";

export const runtime = "nodejs";

/**
 * GET /api/attempts/{attemptId}: what became of an attempt whose answer the browser never got.
 * The attempt id is the secret (only the browser that made the attempt knows it), and the answer sets the
 * ownership cookie, so the same browser can then poll /api/orders/{id}. 404 = no order for it (the request never
 * arrived). Never creates anything.
 */
export async function handleAttempt(req: NextRequest, attemptId: string, d: StatusDeps = {}): Promise<NextResponse> {
  if (!UUID.test(attemptId)) return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  const order = await (d.repo ?? orderRepo).byAttempt(attemptId);
  if (!order) return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  const status = await statusBody(req, order, { check: true, withPix: order.method === "pix" }, d);
  const body: AttemptStatusResponse = { ...status, orderId: order.id, method: order.method };
  const res = NextResponse.json(body, { headers: noStore });
  res.cookies.set(attemptCookie(attemptId));
  return res;
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleAttempt(req, id);
}
