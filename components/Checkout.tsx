"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PLANS, type PlanId } from "@/config/plans";
import type { CheckoutRequest, PayMethod, PixData } from "@/lib/checkout-types";
import { nextAttempt, randomAttemptId, type Attempt, type AttemptOutcome } from "@/lib/client/attempt";
import { postCheckout } from "@/lib/client/checkout-api";
import { funnel } from "@/lib/client/funnel";
import { track } from "@/lib/client/tracking";
import { useOrderPoll } from "@/lib/client/useOrderPoll";
import { formatBRL } from "@/lib/format";
import { cardBrand, formatCEP, formatCPF, formatCardNumber, isValidCEP, isValidCPF, isValidEmail, isValidExpiry, isValidPhoneBR, luhn, nextPhoneValue, onlyDigits, phoneDigitsBR } from "@/lib/validators";

type Step = "data" | "pay" | "pix" | "wait";
type Errors = Record<string, string>;

const POLL_WINDOW_MS = 30 * 60_000;
const goThanks = (orderId: string) => window.location.assign(`/obrigado?o=${encodeURIComponent(orderId)}`);

const FIELD_LABEL: Record<string, string> = {
  name: "Nome e sobrenome",
  email: "E-mail",
  cpf: "CPF",
  phone: "Celular com DDD",
  number: "Número do cartão",
  expiry: "Validade",
  cep: "CEP",
  addressNumber: "Número do endereço",
  card: "Dados do cartão",
};

function Field({ id, label, error, ...rest }: { id: string; label: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="qy-field" htmlFor={id}>
      <span>{label}</span>
      <input id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} {...rest} />
      {error ? (
        <small id={`${id}-err`} role="alert">
          {error}
        </small>
      ) : null}
    </label>
  );
}

export default function Checkout({ plan, onClose }: { plan: PlanId; onClose: () => void }) {
  const p = PLANS[plan];
  const [step, setStep] = useState<Step>("data");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [cpf, setCpf] = useState("");
  const [phone, setPhone] = useState("");
  const [method, setMethod] = useState<PayMethod>("pix");
  const [installments, setInstallments] = useState<1 | 2 | 3>(1);
  const [holder, setHolder] = useState("");
  const [number, setNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [ccv, setCcv] = useState("");
  const [cep, setCep] = useState("");
  const [addrNumber, setAddrNumber] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [pix, setPix] = useState<PixData | null>(null);
  const [copied, setCopied] = useState(false);
  const [until, setUntil] = useState(0);
  const attempt = useRef<Attempt | null>(null);
  const lastOutcome = useRef<AttemptOutcome>("none");

  // Rastreio do funil. checkout_open só na montagem (o efeito abaixo roda de novo quando onClose/preço mudam; StrictMode também).
  const openSent = useRef(false);
  useEffect(() => {
    if (openSent.current) return;
    openSent.current = true;
    funnel("yoga_checkout_open", { plan, value_cents: p.priceCents });
  }, [plan, p.priceCents]);
  // Fechar (X ou Esc) registra em que etapa estava; o efeito do Esc lê esta ref para não depender de step.
  const closeRef = useRef<() => void>(() => {});
  useEffect(() => {
    closeRef.current = () => {
      funnel("yoga_checkout_close", { plan, step });
      onClose();
    };
  });

  useEffect(() => {
    track("InitiateCheckout", { plan, value: p.priceCents / 100 });
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", esc);
    };
  }, [plan, p.priceCents, onClose]);

  const parcela = useMemo(() => Math.floor(p.priceCents / installments), [p.priceCents, installments]);

  useOrderPoll({
    orderId,
    active: (step === "pix" || step === "wait") && !!orderId,
    until,
    withPix: step === "wait" && method === "pix",
    onResult: (o) => {
      if (!o || !orderId) return;
      if (o.status === "paid") return goThanks(orderId);
      if (o.pix && step === "wait") {
        setPix(o.pix);
        setStep("pix");
      }
      if (o.status === "failed" || o.status === "expired") {
        setMessage(method === "card" ? "O pagamento não foi aprovado. Confira os dados ou tente outro cartão." : "O Pix expirou. Gere um novo para pagar.");
        setOrderId(null);
        setPix(null);
        attempt.current = null;
        lastOutcome.current = "none";
        setStep("pay");
      }
    },
    onDeadline: () => setMessage("Ainda não vimos o pagamento. Se você já pagou, o acesso chega no seu e-mail em instantes."),
  });

  function selectMethod(m: PayMethod) {
    if (m !== method) funnel("yoga_method_select", { plan, method: m });
    setMethod(m);
  }

  function validateData(): Errors {
    const e: Errors = {};
    if (name.trim().split(/\s+/).filter(Boolean).length < 2 || name.trim().length < 5) e.name = "Digite nome e sobrenome.";
    if (!isValidEmail(email)) e.email = "Confira o e-mail.";
    if (!isValidCPF(cpf)) e.cpf = "CPF inválido.";
    if (!isValidPhoneBR(phone)) e.phone = "Digite o celular com DDD.";
    return e;
  }

  function parseExpiry(): [string, string] {
    const d = onlyDigits(expiry);
    return [d.slice(0, 2), d.slice(2, 4)];
  }

  function validateCard(): Errors {
    const e: Errors = {};
    const [mm, yy] = parseExpiry();
    if (holder.trim().length < 2) e.holder = "Nome como está no cartão.";
    if (!luhn(number)) e.number = "Número do cartão inválido.";
    if (!isValidExpiry(mm, yy, new Date())) e.expiry = "Validade inválida.";
    if (!/^\d{3,4}$/.test(ccv)) e.ccv = "Código inválido.";
    if (!isValidCEP(cep)) e.cep = "CEP inválido.";
    if (!addrNumber.trim()) e.addressNumber = "Informe o número.";
    return e;
  }

  function next(ev: React.FormEvent) {
    ev.preventDefault();
    const e = validateData();
    setErrors(e);
    if (Object.keys(e).length === 0) {
      setMessage(null);
      setStep("pay");
      track("AddPaymentInfo", { plan });
      funnel("yoga_checkout_data_ok", { plan });
    }
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (busy) return;
    const e = method === "card" ? validateCard() : {};
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    setBusy(true);
    setMessage(null);
    const inst = method === "pix" ? 1 : installments;
    funnel("yoga_pay_submit", { plan, method, installments: inst });
    const fp = `${plan}|${method}|${inst}`;
    // Mesmo id só quando o resultado anterior é desconhecido (rede/5xx): evita cobrar duas vezes.
    attempt.current = nextAttempt(attempt.current, fp, lastOutcome.current, randomAttemptId);
    const [mm, yy] = parseExpiry();
    const body: CheckoutRequest = {
      attemptId: attempt.current.id,
      plan,
      method,
      installments: inst,
      customer: { name: name.trim(), email: email.trim(), cpf: onlyDigits(cpf), phone: phoneDigitsBR(phone), ...(method === "card" ? { postalCode: onlyDigits(cep), addressNumber: addrNumber.trim() } : {}) },
      ...(method === "card" ? { card: { holderName: holder.trim(), number: onlyDigits(number), expiryMonth: mm, expiryYear: yy, ccv } } : {}),
    };
    const res = await postCheckout(body);
    setBusy(false);
    funnel("yoga_pay_result", { plan, method, ok: res.ok, status: res.ok ? 200 : res.status });
    if (res.ok) {
      lastOutcome.current = "none";
      const d = res.data;
      setOrderId(d.orderId);
      if (d.status === "paid") return goThanks(d.orderId);
      setUntil(Date.now() + POLL_WINDOW_MS);
      if ("pix" in d && d.pix) {
        setPix(d.pix);
        setStep("pix");
      } else {
        setStep("wait");
      }
      return;
    }
    const st = res.status;
    lastOutcome.current = st === 0 ? "network" : st >= 500 || st === 429 || st === 403 ? "server_error" : st === 402 ? "declined" : "invalid";
    if (st === 400 && "fields" in res.error && res.error.fields?.length) {
      const fe: Errors = {};
      for (const f of res.error.fields) fe[f] = `Confira: ${FIELD_LABEL[f] ?? f}.`;
      setErrors(fe);
      if (res.error.fields.some((f) => ["name", "email", "cpf", "phone"].includes(f))) setStep("data");
    }
    if (st === 402) setMessage(res.error.error === "declined" && "message" in res.error && res.error.message ? res.error.message : "Cartão recusado. Confira os dados ou use outro cartão.");
    else if (st === 429) setMessage("Muitas tentativas. Espere alguns minutos e tente de novo.");
    else if (st === 400) setMessage(("message" in res.error && res.error.message) || "Confira os dados e tente de novo.");
    else setMessage("Não conseguimos confirmar o pedido agora. Toque em tentar de novo: você não será cobrada duas vezes.");
  }

  async function copy() {
    if (!pix) return;
    try {
      await navigator.clipboard.writeText(pix.payload);
      setCopied(true);
      funnel("yoga_pix_copy", { plan });
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // o texto está visível para copiar à mão
    }
  }

  const brand = cardBrand(number);

  return (
    <div className="qy-overlay" data-clarity-mask="true" role="dialog" aria-modal="true" aria-label={`Pagamento do ${p.name}`}>
      <div className="qy-sheet">
        <button className="qy-close" type="button" onClick={() => closeRef.current()} aria-label="Fechar">
          ×
        </button>
        <p className="qy-kicker">Os 5 Movimentos-Base</p>
        <h2 className="qy-title">{p.name}</h2>
        <p className="qy-price">
          {formatBRL(p.priceCents)} <span>pagamento único · acesso imediato</span>
        </p>

        {step === "data" && (
          <form onSubmit={next} noValidate>
            <Field id="qy-name" label="Nome e sobrenome" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
            <Field id="qy-email" label="E-mail (o acesso chega aqui)" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
            <Field id="qy-cpf" label="CPF" inputMode="numeric" autoComplete="off" value={cpf} onChange={(e) => setCpf(formatCPF(e.target.value))} error={errors.cpf} />
            <Field id="qy-phone" label="Celular com DDD" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone((prev) => nextPhoneValue(prev, e.target.value))} error={errors.phone} />
            {message ? <p className="qy-msg" role="alert">{message}</p> : null}
            <button className="qy-btn" type="submit">Continuar para o pagamento</button>
            <p className="qy-fine">Compra segura · Garantia de 7 dias</p>
          </form>
        )}

        {step === "pay" && (
          <form onSubmit={submit} noValidate>
            <div className="qy-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={method === "pix"} className={method === "pix" ? "on" : ""} onClick={() => selectMethod("pix")}>Pix</button>
              <button type="button" role="tab" aria-selected={method === "card"} className={method === "card" ? "on" : ""} onClick={() => selectMethod("card")}>Cartão</button>
            </div>
            {method === "pix" ? (
              <p className="qy-note">Você paga pelo app do seu banco e o acesso é liberado na hora.</p>
            ) : (
              <>
                <Field id="qy-number" label={brand ? `Número do cartão (${brand})` : "Número do cartão"} inputMode="numeric" autoComplete="cc-number" value={number} onChange={(e) => setNumber(formatCardNumber(e.target.value))} error={errors.number} />
                <Field id="qy-holder" label="Nome no cartão" autoComplete="cc-name" value={holder} onChange={(e) => setHolder(e.target.value)} error={errors.holder} />
                <div className="qy-row">
                  <Field id="qy-exp" label="Validade (MM/AA)" inputMode="numeric" autoComplete="cc-exp" placeholder="MM/AA" value={expiry} onChange={(e) => { const d = onlyDigits(e.target.value).slice(0, 4); setExpiry(d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d); }} error={errors.expiry} />
                  <Field id="qy-ccv" label="Código (CVV)" inputMode="numeric" autoComplete="cc-csc" maxLength={4} value={ccv} onChange={(e) => setCcv(onlyDigits(e.target.value).slice(0, 4))} error={errors.ccv} />
                </div>
                <div className="qy-row">
                  <Field id="qy-cep" label="CEP" inputMode="numeric" autoComplete="postal-code" value={cep} onChange={(e) => setCep(formatCEP(e.target.value))} error={errors.cep} />
                  <Field id="qy-addr" label="Número" autoComplete="off" value={addrNumber} onChange={(e) => setAddrNumber(e.target.value.slice(0, 10))} error={errors.addressNumber} />
                </div>
                <label className="qy-field" htmlFor="qy-inst">
                  <span>Parcelas</span>
                  <select id="qy-inst" value={installments} onChange={(e) => setInstallments(Number(e.target.value) as 1 | 2 | 3)}>
                    {[1, 2, 3].map((n) => (
                      <option key={n} value={n}>{n}x de {formatBRL(Math.floor(p.priceCents / n))} sem juros</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {message ? <p className="qy-msg" role="alert">{message}</p> : null}
            <button className="qy-btn" type="submit" disabled={busy}>
              {busy ? "Processando..." : method === "pix" ? `Gerar Pix de ${formatBRL(p.priceCents)}` : `Pagar ${installments}x de ${formatBRL(parcela)}`}
            </button>
            <button className="qy-link" type="button" onClick={() => { setMessage(null); setStep("data"); }}>Voltar e editar meus dados</button>
          </form>
        )}

        {step === "pix" && pix && (
          <div className="qy-pix">
            <p className="qy-note">Abra o app do seu banco, escolha Pix e leia o código ou use o copia e cola.</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="qy-qr" alt="QR Code do Pix" width={220} height={220} src={`data:image/png;base64,${pix.qr}`} />
            <textarea readOnly className="qy-code" value={pix.payload} rows={3} aria-label="Pix copia e cola" onFocus={(e) => e.currentTarget.select()} />
            <button className="qy-btn" type="button" onClick={copy}>{copied ? "Código copiado" : "Copiar código Pix"}</button>
            <p className="qy-wait" role="status">Aguardando a confirmação do pagamento… esta tela muda sozinha.</p>
            {message ? <p className="qy-msg" role="alert">{message}</p> : null}
          </div>
        )}

        {step === "wait" && (
          <div className="qy-pix">
            <p className="qy-wait" role="status">{method === "card" ? "Estamos confirmando o pagamento com o banco… não feche esta tela." : "Gerando o seu Pix…"}</p>
            {message ? <p className="qy-msg" role="alert">{message}</p> : null}
          </div>
        )}
      </div>
    </div>
  );
}
