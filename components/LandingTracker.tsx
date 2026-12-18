"use client";

import { useEffect } from "react";
import { firstUtms, funnel, once } from "@/lib/client/funnel";

const inApp = (ua: string): "instagram" | "facebook" | null => (/instagram/i.test(ua) ? "instagram" : /FBAN|FBAV|FB_IAB/i.test(ua) ? "facebook" : null);

function referrerHost(): string | undefined {
  try {
    const h = document.referrer ? new URL(document.referrer).hostname : "";
    return h && h !== window.location.hostname ? h.slice(0, 100) : undefined;
  } catch {
    return undefined;
  }
}

/** Rastreio da landing: page_view, clique nos botões #planos e plans_view. Não renderiza nada. */
export default function LandingTracker() {
  useEffect(() => {
    try {
      // once() evita a segunda execução do StrictMode; sessionStorage-less cai na memória.
      const ua = navigator.userAgent;
      if (once("qy_pv_" + location.pathname + performance.timeOrigin)) {
        funnel("yoga_page_view", {
          ...firstUtms(),
          referrer: referrerHost(),
          device: /Mobi|Android|iPhone|iPad/i.test(ua) ? "mobile" : "desktop",
          in_app: inApp(ua),
        });
      }
    } catch {
      // segue
    }

    const onClick = (e: MouseEvent) => {
      try {
        const a = (e.target as Element | null)?.closest?.('a[href="#planos"]');
        if (!a) return;
        const all = Array.from(document.querySelectorAll('a[href="#planos"]'));
        funnel("yoga_cta_click", { position: all.indexOf(a), label: (a.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60) });
      } catch {
        // segue
      }
    };
    document.addEventListener("click", onClick);

    let io: IntersectionObserver | undefined;
    try {
      const el = document.getElementById("planos");
      if (el && "IntersectionObserver" in window) {
        io = new IntersectionObserver((entries) => {
          if (!entries.some((en) => en.isIntersecting)) return;
          io?.disconnect();
          if (once("qy_plans_" + performance.timeOrigin)) funnel("yoga_plans_view");
        });
        io.observe(el);
      }
    } catch {
      // segue
    }

    return () => {
      document.removeEventListener("click", onClick);
      io?.disconnect();
    };
  }, []);
  return null;
}
