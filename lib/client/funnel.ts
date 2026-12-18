import type { EventProps, YogaEvent } from "@/lib/events";

// API única de rastreio do funil (POST /api/events). No servidor e no navegador, nunca lança erro nem espera resposta:
// falha de rastreio não pode quebrar nem atrasar a página ou o pagamento.

const SID_KEY = "qy_sid";
const UTM_KEY = "qy_utm";
const UTMS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;

let memSession: string | undefined;
let memUtm: EventProps | undefined;

function newId(): string {
  try {
    if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch {
    // cai no v4 manual (http fora de localhost não tem randomUUID)
  }
  const b = new Uint8Array(16);
  try {
    crypto.getRandomValues(b);
  } catch {
    for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  }
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function sessionId(): string {
  try {
    const cur = sessionStorage.getItem(SID_KEY);
    if (cur) return cur;
    const id = memSession ?? newId();
    sessionStorage.setItem(SID_KEY, id);
    return (memSession = id);
  } catch {
    return (memSession ??= newId());
  }
}

/** UTMs da primeira página da sessão (guardadas na sessionStorage, com cópia em memória). */
export function firstUtms(): EventProps {
  try {
    const saved = sessionStorage.getItem(UTM_KEY);
    if (saved) return JSON.parse(saved) as EventProps;
  } catch {
    // segue
  }
  if (memUtm) return memUtm;
  const out: Record<string, string> = {};
  try {
    const q = new URLSearchParams(window.location.search);
    for (const k of UTMS) {
      const v = q.get(k)?.trim().slice(0, 100);
      if (v) out[k] = v;
    }
  } catch {
    // segue sem UTMs
  }
  memUtm = out;
  try {
    sessionStorage.setItem(UTM_KEY, JSON.stringify(out));
  } catch {
    // a memória basta
  }
  return out;
}

export function funnel(name: YogaEvent, props: EventProps = {}): void {
  try {
    if (typeof window === "undefined") return;
    const body = JSON.stringify({ session_id: sessionId(), event_id: newId(), name, props });
    const blob = new Blob([body], { type: "application/json" });
    if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/events", blob)) return;
    void fetch("/api/events", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true, credentials: "same-origin" }).catch(() => {});
  } catch {
    // o rastreio nunca quebra a página
  }
}

/** Marca "uma vez" por chave. Com storage bloqueado, cai para a memória do módulo. */
const claimedMem = new Set<string>();
export function once(key: string, persist = false): boolean {
  if (claimedMem.has(key)) return false;
  claimedMem.add(key);
  try {
    const store = persist ? localStorage : sessionStorage;
    if (store.getItem(key)) return false;
    store.setItem(key, "1");
  } catch {
    // só memória
  }
  return true;
}
