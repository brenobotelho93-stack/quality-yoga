// Money is integer centavos everywhere; this is the only place it becomes text.
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** `1990` gives `R$ 19,90` (regular space instead of Intl's non-breaking one). */
export function formatBRL(cents: number): string {
  return brl.format(cents / 100).replace(/ /g, " ");
}
