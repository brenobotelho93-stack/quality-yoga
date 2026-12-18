import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { PRODUTO, YOGA_EVENTS } from "@/lib/events";
import { hit as defaultHit } from "@/lib/server/ratelimit";
import { clientIp, isBot, readJsonBody, userAgent } from "@/lib/server/request";
import { db } from "@/lib/server/supabase";

export const runtime = "nodejs";

const MAX_BODY = 2048;
/** Por IP: 120 eventos em 10 min. */
const IP_LIMIT = 120;
const WINDOW = 600;

const s = (max: number) => z.string().trim().max(max);

// Lista fechada de chaves: qualquer outra (email, cpf, produto...) derruba o evento inteiro.
const Props = z.strictObject({
  utm_source: s(100).optional(),
  utm_medium: s(100).optional(),
  utm_campaign: s(100).optional(),
  utm_content: s(100).optional(),
  utm_term: s(100).optional(),
  referrer: s(100).optional(),
  device: z.enum(["mobile", "desktop"]).optional(),
  in_app: z.enum(["instagram", "facebook"]).nullable().optional(),
  position: z.number().int().min(0).max(200).optional(),
  label: s(60).optional(),
  plan: s(20).optional(),
  value_cents: z.number().int().min(0).max(10_000_000).optional(),
  method: z.enum(["pix", "card"]).optional(),
  installments: z.number().int().min(1).max(12).optional(),
  ok: z.boolean().optional(),
  status: z.number().int().min(0).max(599).optional(),
  step: z.enum(["data", "pay", "pix", "wait"]).optional(),
});

const Body = z.strictObject({
  session_id: z.uuid(),
  event_id: z.uuid(),
  name: z.enum(YOGA_EVENTS),
  props: Props.optional(),
});

export type EventRow = { session_id: string; name: string; props: Record<string, unknown>; event_id: string };

export type EventsDeps = {
  hit: (key: string, limit: number, windowSec: number) => Promise<boolean>;
  insert: (row: EventRow) => Promise<void>;
};

async function insertEvent(row: EventRow): Promise<void> {
  // Só insert em funnel_events; event_id repetido (reenvio do cliente) é ignorado.
  const { error } = await db().from("funnel_events").upsert(row, { onConflict: "event_id", ignoreDuplicates: true });
  if (error) throw new Error("insert");
}

const noContent = () => new NextResponse(null, { status: 204 });

export async function handleEvents(req: NextRequest, deps: EventsDeps = { hit: defaultHit, insert: insertEvent }) {
  if (isBot(userAgent(req))) return noContent();
  if (!(await deps.hit(`ev:${clientIp(req)}`, IP_LIMIT, WINDOW))) return new NextResponse(null, { status: 429 });
  const raw = await readJsonBody(req, MAX_BODY);
  if (!raw.ok) return new NextResponse(null, { status: raw.status });
  const parsed = Body.safeParse(raw.data);
  if (!parsed.success) return new NextResponse(null, { status: 400 });
  const { session_id, event_id, name, props } = parsed.data;
  try {
    await deps.insert({ session_id, event_id, name, props: { ...props, produto: PRODUTO } });
  } catch {
    // Rastreamento nunca derruba nada. Sem dados da requisição no log.
    console.error("events: falha ao gravar", name);
  }
  return noContent();
}

export function POST(req: NextRequest) {
  return handleEvents(req);
}
