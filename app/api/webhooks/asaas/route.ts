import { NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "@/lib/server/access-token";
import { getPayment } from "@/lib/server/asaas";
import { applyPayment, type Deps } from "@/lib/server/fulfillment";
import { isYoga, orderRepo } from "@/lib/server/orders";
import { clientIp, readJsonBody } from "@/lib/server/request";

export const runtime = "nodejs";
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ok = () => NextResponse.json({ received: true }, { headers: { "Cache-Control": "no-store" } });

type Event = { event?: unknown; payment?: { id?: unknown; externalReference?: unknown } };

/**
 * POST /api/webhooks/asaas. A conta Asaas é COMPARTILHADA com o Farol e o Jejum, então todo evento da conta chega aqui.
 * Só pedidos com produto = PRODUTO ("quality-yoga") são tratados; qualquer outro (pedido do Farol/Jejum, externalReference
 * que não é UUID ou desconhecido, evento que não é de pagamento) recebe 200 silencioso: sem log, sem escrita, sem efeito.
 *
 * O corpo só diz QUAL cobrança mudou: o status é lido de novo no Asaas, então um evento forjado ou repetido nunca libera
 * acesso. A idempotência vem do claim atômico pending→paid em `orders` (a tabela payment_webhooks do Farol NÃO é usada:
 * o Farol grava ali os mesmos ids de evento e este site veria todo evento como duplicado). Sempre 200 depois de
 * autenticado, para o Asaas não pausar a fila; 500 só quando falha o processamento de um pedido do yoga (o Asaas tenta de novo).
 */
export async function handleWebhook(req: NextRequest, d: Deps = {}): Promise<NextResponse> {
  const repo = d.repo ?? orderRepo;
  const expected = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!expected || !safeEqual(req.headers.get("asaas-access-token"), expected)) {
    await repo.log({ step: "webhook_unauthorized", ok: false, ip: clientIp(req), http_status: 401 });
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const raw = await readJsonBody(req, 64 * 1024);
  if (!raw.ok) return ok();
  const e = raw.data as Event;
  const name = typeof e.event === "string" ? e.event.slice(0, 80) : "";
  const paymentId = typeof e.payment?.id === "string" ? e.payment.id.slice(0, 80) : null;
  const ref = typeof e.payment?.externalReference === "string" ? e.payment.externalReference : null;
  if (!name.startsWith("PAYMENT_") || !paymentId || !ref || !UUID.test(ref)) return ok();

  try {
    const order = await repo.byIdAnyProduto(ref);
    if (!order || !isYoga(order)) return ok();
    const payment = await (d.fetchPayment ?? getPayment)(paymentId);
    await repo.log({ step: "webhook", order_id: order.id, method: order.method, detail: { event: name, payment_id: paymentId, status: payment.status } });
    await applyPayment(order, payment, { ...d, origin: new URL(req.url).origin });
  } catch (err) {
    await repo.log({ step: "webhook_error", ok: false, detail: { event: name, payment_id: paymentId, error: String((err as Error).message).slice(0, 200) } });
    return NextResponse.json({ error: "retry" }, { status: 500 });
  }
  return ok();
}

export function POST(req: NextRequest) {
  return handleWebhook(req);
}
