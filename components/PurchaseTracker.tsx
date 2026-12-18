"use client";

import { useEffect } from "react";
import { funnel, once } from "@/lib/client/funnel";

/** Obrigado confirmado como pago: um purchase_view por pedido (localStorage; recarregar a página não repete). */
export default function PurchaseTracker({ orderId, plan }: { orderId: string; plan?: string }) {
  useEffect(() => {
    if (once("qy_purchase_" + orderId, true)) funnel("yoga_purchase_view", plan ? { plan } : {});
  }, [orderId, plan]);
  return null;
}
