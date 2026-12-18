"use client";

import { useEffect } from "react";
import { track } from "@/lib/client/tracking";

/** Envia o Purchase uma única vez por pedido (a página de obrigado pode ser recarregada ou aberta pelo e-mail). */
export default function PurchasePixel({ orderId, value, plan }: { orderId: string; value: number; plan: string | null }) {
  useEffect(() => {
    const key = `qy_px_purchase_${orderId}`;
    try {
      if (window.localStorage.getItem(key)) return;
    } catch {
      // sem localStorage: segue e manda o evento (o eventID deduplica no Meta)
    }
    let tries = 0;
    const send = () => {
      const fbq = (window as unknown as { fbq?: unknown }).fbq;
      if (typeof fbq !== "function" && tries++ < 20) {
        setTimeout(send, 250);
        return;
      }
      track("Purchase", { value, content_name: plan ?? "quality-yoga", content_type: "product" }, orderId);
      try {
        window.localStorage.setItem(key, "1");
      } catch {
        // ignora
      }
    };
    send();
  }, [orderId, value, plan]);
  return null;
}
