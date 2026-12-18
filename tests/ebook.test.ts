import { describe, expect, it, vi } from "vitest";
import { hashToken } from "@/lib/server/access-token";
import { EBOOK_BUCKET, handleEbook } from "@/lib/server/ebook";
import type { Order } from "@/lib/server/orders";

const id = "3f0c1f0e-6f0a-4b51-9c55-0d9d3c1f2a11";
const base = { id, produto: "quality-yoga", items: ["quality-yoga-essencial"], plan: "essencial", status: "paid", attempt_id: "tentativa-1", access_token_hash: hashToken("segredo") };
const run = (over: object, q: { token?: string; attempt?: string; orderId?: string }, signed: string | null = "https://exemplo.test/assinado") => {
  const sign = vi.fn(async () => signed);
  return handleEbook({ orderId: q.orderId ?? id, token: q.token ?? null, attempt: q.attempt }, { byId: async () => ({ ...base, ...over }) as unknown as Order, sign }).then((res) => ({ res, sign }));
};

describe("entrega do e-book", () => {
  it("pedido pago com o token do e-mail ou o cookie da compra recebe o link assinado", async () => {
    for (const q of [{ token: "segredo" }, { attempt: "tentativa-1" }]) {
      const { res, sign } = await run({}, q);
      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toBe("https://exemplo.test/assinado");
      expect(sign).toHaveBeenCalledWith(EBOOK_BUCKET, expect.any(String), 300, expect.any(String));
    }
  });
  it("sem prova de posse, ou com id inválido, não assina nada", async () => {
    for (const q of [{}, { token: "errado" }, { attempt: "outra" }, { token: "segredo", orderId: "x" }]) {
      const { res, sign } = await run({}, q);
      expect(res.status).toBe(404);
      expect(sign).not.toHaveBeenCalled();
    }
  });
  it("pendente, reembolsado ou de outro produto não baixa", async () => {
    for (const over of [{ status: "pending" }, { status: "refunded" }, { status: "chargeback" }, { produto: "farol" }]) {
      const { res, sign } = await run(over, { token: "segredo" });
      expect(res.status).toBe(404);
      expect(sign).not.toHaveBeenCalled();
    }
  });
  it("falha no armazenamento vira 503", async () => {
    expect((await run({}, { token: "segredo" }, null)).res.status).toBe(503);
  });
});
