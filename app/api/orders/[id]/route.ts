import { NextResponse, type NextRequest } from "next/server";
import { noStore, ownOrder, statusBody, UUID, type StatusDeps } from "@/lib/server/order-status";

export const runtime = "nodejs";

/** GET /api/orders/{id}?pix=1&check=1: status of the caller's own order (the jj_a cookie must hold its attempt id). */
export async function handleOrder(req: NextRequest, id: string, d: StatusDeps = {}): Promise<NextResponse> {
  if (!UUID.test(id)) return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  const order = await ownOrder(req, (repo) => repo.byId(id), d);
  if (!order) return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  const q = new URL(req.url).searchParams;
  const body = await statusBody(req, order, { check: q.get("check") === "1", withPix: q.get("pix") === "1" }, d);
  return NextResponse.json(body, { headers: noStore });
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleOrder(req, id);
}
