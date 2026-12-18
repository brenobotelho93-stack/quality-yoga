import "server-only";
import type { NextRequest } from "next/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function clientIp(req: Request): string {
  const first = (v: string | null) => v?.split(",")[0]?.trim() ?? "";
  // On Vercel, x-vercel-forwarded-for is set by the platform. Elsewhere (Easypanel/Traefik) a client could send it,
  // so it is only trusted on Vercel; Traefik sets x-real-ip from the TCP peer.
  const ip =
    (process.env.VERCEL ? first(req.headers.get("x-vercel-forwarded-for")) : "") ||
    first(req.headers.get("x-real-ip")) ||
    first(req.headers.get("x-forwarded-for"));
  return ip ? ip.slice(0, 64) : "0.0.0.0";
}

export function userAgent(req: Request): string {
  return (req.headers.get("user-agent") ?? "").slice(0, 500);
}

// O cookie qy_a holds the attemptId of the buyer's latest checkout attempt. The checkout routes set it; it is the only
// proof that this browser created an order (pedidos do yoga não têm linha de sessão: a tabela sessions é do Farol).
export const ATTEMPT_COOKIE = "qy_a";
export function readAttemptCookie(req: NextRequest): string | null {
  const v = req.cookies.get(ATTEMPT_COOKIE)?.value;
  return v && UUID.test(v) ? v : null;
}

/** Sets the ownership cookie for an attempt (httpOnly, 1 day). */
export function attemptCookie(attemptId: string) {
  return { name: ATTEMPT_COOKIE, value: attemptId, httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 24, secure: process.env.NODE_ENV === "production" };
}

// Reads a small JSON body. The size cap applies before parsing, in bytes, even when
// content-length is missing or lies.
export async function readJsonBody(
  req: Request,
  maxBytes = 4096,
): Promise<{ ok: true; data: unknown } | { ok: false; status: 400 | 413 }> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, status: 413 };
  let text: string;
  try {
    text = await req.text();
  } catch {
    return { ok: false, status: 400 };
  }
  if (new TextEncoder().encode(text).length > maxBytes) return { ok: false, status: 413 };
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400 };
  }
}

const BOT_MARKERS = [
  "headlesschrome",
  "bot",
  "crawler",
  "spider",
  "facebookexternalhit",
  "whatsapp",
  "slackbot",
  "vercel-screenshot",
  "lighthouse",
  "pagespeed",
  "prerender",
  "phantomjs",
];

// Automated visits (screenshot robots, crawlers, link previewers) must not pollute the funnel nor
// reach Meta. A missing user agent counts as a bot.
export function isBot(ua: string): boolean {
  const s = ua.trim().toLowerCase();
  return s === "" || BOT_MARKERS.some((m) => s.includes(m));
}
