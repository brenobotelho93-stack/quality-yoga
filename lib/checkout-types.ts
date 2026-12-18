// Contrato entre a UI do checkout e a API. Só tipos.
import type { PlanId } from "@/config/plans";

export type PayMethod = "pix" | "card";

export type CheckoutCustomer = {
  name: string;
  email: string;
  cpf: string;
  phone: string;
  postalCode?: string;
  addressNumber?: string;
};

export type CheckoutCard = {
  holderName: string;
  number: string;
  expiryMonth: string;
  expiryYear: string;
  ccv: string;
};

export type CheckoutRequest = {
  attemptId: string;
  plan: PlanId;
  method: PayMethod;
  /** Pix: 1. Cartão: 1 a 3 (sem juros). */
  installments: 1 | 2 | 3;
  customer: CheckoutCustomer;
  card?: CheckoutCard;
};

export type PixData = { qr: string; payload: string; expiresAt: string }; // qr = PNG base64 sem o prefixo data:

export type CheckoutResponse =
  | { orderId: string; status: "pending"; pix: PixData } // Pix criado
  | { orderId: string; status: "pending" } // cartão em análise
  | { orderId: string; status: "paid"; accessUrl: string }; // cartão aprovado

export type CheckoutError = {
  error: "declined" | "invalid" | "rate_limited" | "gateway";
  message?: string;
  fields?: string[];
};

export type OrderStatusResponse = {
  status: "pending" | "paid" | "failed" | "expired" | "refunded" | "chargeback";
  /** Só em pedido pago: o link do conteúdo (ou a página de obrigado, enquanto o link não existir). */
  accessUrl?: string;
  plan?: string;
  totalCents?: number;
  pix?: PixData;
};

/** `GET /api/attempts/{attemptId}`: o que aconteceu com uma tentativa cujo resultado o navegador não sabe. */
export type AttemptStatusResponse = OrderStatusResponse & { orderId: string; method: PayMethod };
