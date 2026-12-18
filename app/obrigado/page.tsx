import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import ObrigadoPoll from "@/components/ObrigadoPoll";
import PurchasePixel from "@/components/PurchasePixel";
import PurchaseTracker from "@/components/PurchaseTracker";
import { isPlanId, PLANS } from "@/config/plans";
import { verifyAccessToken } from "@/lib/server/access-token";
import { ebookPath } from "@/lib/server/ebook";
import { contentUrlOf } from "@/lib/server/fulfillment";
import { orderRepo } from "@/lib/server/orders";
import { ATTEMPT_COOKIE } from "@/lib/server/request";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pagamento confirmado | Desafio Quality Yoga", robots: { index: false, follow: false }, referrer: "no-referrer" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Props = { searchParams: Promise<{ o?: string | string[]; t?: string | string[] }> };
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/**
 * Página de obrigado. O pedido só abre para o navegador que pagou (cookie qy_a = attempt_id do pedido) ou com o token do
 * link do e-mail. O link de acesso só é lido do servidor, e só quando o pedido está pago.
 */
export default async function Obrigado({ searchParams }: Props) {
  const sp = await searchParams;
  const orderId = one(sp.o);
  const token = one(sp.t);
  if (!orderId || !UUID.test(orderId)) notFound();
  const order = await orderRepo.byId(orderId);
  if (!order) notFound();
  const attempt = (await cookies()).get(ATTEMPT_COOKIE)?.value;
  const byToken = !!token && verifyAccessToken(token, order.access_token_hash);
  const byCookie = !!attempt && attempt === order.attempt_id;
  if (!byToken && !byCookie) notFound();
  if (order.status !== "paid" && order.status !== "pending") redirect("/");

  const firstName = order.customer.name.trim().split(/\s+/)[0] ?? "";
  const plan = order.plan && isPlanId(order.plan) ? PLANS[order.plan] : null;
  // Sem link externo configurado, o e-book sai pela rota protegida (mesma prova de posse desta página).
  const url = order.status === "paid" ? (contentUrlOf(order) ?? ebookPath(order.id, byToken ? token : undefined)) : null;

  return (
    <main data-clarity-mask="true" style={{ minHeight: "100dvh", background: "#FFF8F0", fontFamily: "'Nunito Sans', system-ui, sans-serif", color: "#3A1830" }}>
      <div style={{ maxWidth: 520, margin: "0 auto", padding: "48px 22px" }}>
        <p className="qy-kicker">Desafio Quality Yoga</p>
        {order.status === "pending" ? (
          <>
            <h1 className="qy-title">Quase lá{firstName ? `, ${firstName}` : ""}</h1>
            <ObrigadoPoll orderId={order.id} />
          </>
        ) : (
          <>
            <PurchasePixel orderId={order.id} value={order.total_cents / 100} plan={order.plan ?? null} />
            <PurchaseTracker orderId={order.id} plan={order.plan ?? undefined} />
            <h1 className="qy-title">Pagamento confirmado{firstName ? `, ${firstName}` : ""}!</h1>
            <p style={{ fontSize: 18, lineHeight: "27px" }}>
              Seu {plan?.name ?? "acesso"} está liberado. Também enviamos o link para <strong>{order.customer.email}</strong>.
            </p>
            {url ? (
              <a className="qy-btn" style={{ textDecoration: "none", marginTop: 18 }} href={url} rel="noopener noreferrer">
                Baixar o e-book agora
              </a>
            ) : (
              <p className="qy-msg">O seu link de acesso está sendo preparado e chega no e-mail acima. Se não receber em algumas horas, responda o e-mail de confirmação.</p>
            )}
            <p className="qy-fine" style={{ textAlign: "left" }}>Garantia de 7 dias: se não for para você, é só pedir e devolvemos o valor.</p>
          </>
        )}
      </div>
    </main>
  );
}
