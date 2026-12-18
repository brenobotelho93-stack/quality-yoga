import "server-only";
import { NextResponse } from "next/server";
import { verifyAccessToken } from "@/lib/server/access-token";
import { isYoga, type Order } from "@/lib/server/orders";

// O PDF nunca entra no repositório (é público): fica num bucket privado do Supabase e só sai por link assinado e curto.
export const EBOOK_BUCKET = "quality-yoga";
export const EBOOK_FILE = "desafio-quality-yoga-21-dias.pdf";
const DOWNLOAD_NAME = "Desafio-Quality-Yoga-21-Dias.pdf";
const LINK_SECONDS = 300;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Caminho da rota de download. O token só vai quando a pessoa chegou por ele (link do e-mail); senão vale o cookie. */
export function ebookPath(orderId: string, token?: string): string {
  return `/api/ebook?o=${orderId}${token ? `&t=${encodeURIComponent(token)}` : ""}`;
}

export type EbookDeps = {
  byId: (id: string) => Promise<Order | null>;
  sign: (bucket: string, file: string, seconds: number, downloadName: string) => Promise<string | null>;
};

/** Entrega o e-book a quem prova a posse de um pedido pago (token do e-mail ou cookie da compra). Reembolso corta o acesso. */
export async function handleEbook(q: { orderId: string | null; token: string | null; attempt: string | undefined }, d: EbookDeps): Promise<NextResponse> {
  const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" };
  const notFound = () => new NextResponse("Link inválido ou expirado. Abra pelo link do seu e-mail de confirmação.", { status: 404, headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } });
  if (!q.orderId || !UUID.test(q.orderId)) return notFound();
  const order = await d.byId(q.orderId);
  if (!order || !isYoga(order) || order.status !== "paid") return notFound();
  const owns = verifyAccessToken(q.token, order.access_token_hash) || (!!q.attempt && q.attempt === order.attempt_id);
  if (!owns) return notFound();
  const url = await d.sign(EBOOK_BUCKET, EBOOK_FILE, LINK_SECONDS, DOWNLOAD_NAME);
  if (!url) return new NextResponse("Não conseguimos abrir o e-book agora. Tente de novo em instantes.", { status: 503, headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } });
  return NextResponse.redirect(url, { status: 302, headers });
}
