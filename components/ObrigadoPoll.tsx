"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useOrderPoll } from "@/lib/client/useOrderPoll";

/** Pedido ainda pendente (cartão em análise, Pix recém-pago): consulta o servidor e recarrega a página quando pagar. */
export default function ObrigadoPoll({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [until] = useState(() => Date.now() + 30 * 60_000);
  const [late, setLate] = useState(false);
  useOrderPoll({
    orderId,
    active: true,
    until,
    onResult: (o) => {
      if (o?.status === "paid") router.refresh();
      else if (o && o.status !== "pending") router.replace("/");
    },
    onDeadline: () => setLate(true),
  });
  return <p className="qy-wait" role="status">{late ? "Ainda não vimos o pagamento. Se você já pagou, o acesso chega no seu e-mail em instantes." : "Confirmando o seu pagamento… esta página atualiza sozinha."}</p>;
}
