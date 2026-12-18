"use client";

import { useCallback, useEffect, useState } from "react";
import Checkout from "@/components/Checkout";
import { isPlanId, type PlanId } from "@/config/plans";

/** Abre o checkout do plano certo quando se clica num botão da página com data-plan="essencial|completo". */
export default function CheckoutHost() {
  const [plan, setPlan] = useState<PlanId | null>(null);
  const close = useCallback(() => setPlan(null), []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[data-plan]");
      const id = a?.getAttribute("data-plan");
      if (!a || !isPlanId(id)) return;
      e.preventDefault();
      setPlan(id);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return plan ? <Checkout plan={plan} onClose={close} /> : null;
}
