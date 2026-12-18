import "server-only";
import { Resend } from "resend";
import { GUARANTEE_DAYS } from "@/config/plans";

// E-mail de entrega enviado quando o pedido é pago (Resend, mesmo remetente EMAIL_FROM do Farol). Texto simples.

export function displayName(raw: string): string {
  const first = raw.trim().split(/\s+/)[0]?.slice(0, 40) ?? "";
  if (!first) return "";
  return first.charAt(0).toLocaleUpperCase("pt-BR") + first.slice(1).toLocaleLowerCase("pt-BR");
}

export type AccessEmail = { to: string; firstName: string; planName: string; accessUrl: string };

export function accessEmailSubject(firstName: string): string {
  const name = displayName(firstName);
  return name ? `${name}, seu acesso ao Desafio Quality Yoga está liberado` : "Seu acesso ao Desafio Quality Yoga está liberado";
}

export function accessEmailText(m: Omit<AccessEmail, "to">): string {
  const name = displayName(m.firstName);
  return [
    name ? `Olá, ${name}!` : "Olá!",
    "",
    `Seu pagamento foi confirmado e o ${m.planName} do Desafio Quality Yoga já está liberado.`,
    "",
    "Acesse aqui:",
    m.accessUrl,
    "",
    "Guarde este e-mail: o link abre o desafio sempre que você quiser.",
    "",
    `Garantia de ${GUARANTEE_DAYS} dias: se não for para você, é só responder este e-mail e devolvemos o valor.`,
    "",
    "Quality Yoga",
  ].join("\n");
}

/** Envia o e-mail. Nunca lança: devolve ok:false se não estiver configurado ou falhar. */
export async function sendAccessEmail(m: AccessEmail): Promise<{ ok: boolean; reason?: string }> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return { ok: false, reason: "not_configured" };
  const replyTo = process.env.EMAIL_REPLY_TO || undefined;
  try {
    const { error } = await new Resend(key).emails.send({ from, to: m.to, replyTo, subject: accessEmailSubject(m.firstName), text: accessEmailText(m) });
    return error ? { ok: false, reason: String(error.name ?? "resend_error").slice(0, 80) } : { ok: true };
  } catch {
    return { ok: false, reason: "exception" };
  }
}
