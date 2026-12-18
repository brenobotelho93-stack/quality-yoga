import { describe, expect, it } from "vitest";
import { PLANS } from "@/config/plans";
import { quote } from "@/lib/pricing";

describe("quote", () => {
  it("essencial R$ 27,90 e completo R$ 47,90, em centavos", () => {
    expect(PLANS.essencial.priceCents).toBe(2790);
    expect(PLANS.completo.priceCents).toBe(4790);
    expect(quote("essencial", "pix").totalCents).toBe(2790);
    expect(quote("completo", "pix").totalCents).toBe(4790);
  });

  it("cartão em até 3x sem juros: o total não muda, a parcela é o piso da divisão", () => {
    expect(quote("completo", "card", 1)).toMatchObject({ totalCents: 4790, installmentCents: 4790 });
    expect(quote("completo", "card", 3)).toMatchObject({ totalCents: 4790, installmentCents: 1596 });
    expect(quote("essencial", "card", 2)).toMatchObject({ totalCents: 2790, installmentCents: 1395 });
  });

  it("recusa plano desconhecido, Pix parcelado e parcelas fora de 1 a 3", () => {
    expect(() => quote("gratis", "pix")).toThrow();
    expect(() => quote("__proto__", "pix")).toThrow();
    expect(() => quote("essencial", "pix", 2)).toThrow();
    expect(() => quote("essencial", "card", 4)).toThrow();
    expect(() => quote("essencial", "card", 0)).toThrow();
    expect(() => quote("essencial", "card", 1.5)).toThrow();
  });
});
