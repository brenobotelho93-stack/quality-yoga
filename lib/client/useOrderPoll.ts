"use client";

import { useEffect, useRef } from "react";
import type { OrderStatusResponse } from "@/lib/checkout-types";
import { fetchOrder } from "@/lib/client/checkout-api";
import { shouldPoll } from "@/lib/client/poll";

export const POLL_INTERVAL_MS = 3000;
/** Every fifth poll asks the server to check with the payment provider (about every 15 s). */
const CHECK_EVERY = 5;

type Options = {
  orderId: string | null;
  /** Polls only while true (the order is known to be pending). */
  active: boolean;
  /** Epoch ms after which polling ends and `onDeadline` runs once. */
  until: number;
  /** Asks for the Pix QR too (`?pix=1`): only while waiting for a QR that has not arrived. */
  withPix?: boolean;
  onResult: (order: OrderStatusResponse | null) => void;
  onDeadline?: () => void;
};

const isVisible = () => typeof document === "undefined" || document.visibilityState !== "hidden";

/**
 * Fetches the order every 3 s while `shouldPoll` allows it. A hidden tab stops the timer; coming
 * back fetches once right away and resumes. Unmount (or `active` turning false) stops everything.
 */
export function useOrderPoll({ orderId, active, until, withPix = false, onResult, onDeadline }: Options) {
  const callbacks = useRef({ onResult, onDeadline });
  useEffect(() => {
    callbacks.current = { onResult, onDeadline };
  });

  useEffect(() => {
    if (!active || !orderId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | null = null;
    let inFlight = false;
    let stopped = false;
    let count = 0;

    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void tick(), POLL_INTERVAL_MS);
    };

    const tick = async () => {
      if (stopped || inFlight) return;
      const now = Date.now();
      if (now >= until) {
        stopped = true;
        callbacks.current.onDeadline?.();
        return;
      }
      // Hidden: no timer until the tab comes back (the visibility listener restarts it).
      if (!shouldPoll("pending", isVisible(), until, now)) return;
      count += 1;
      inFlight = true;
      controller = new AbortController();
      const order = await fetchOrder(orderId, { withPix, check: count % CHECK_EVERY === 0, signal: controller.signal });
      inFlight = false;
      if (stopped) return;
      callbacks.current.onResult(order);
      schedule();
    };

    const onVisibility = () => {
      clearTimeout(timer);
      if (isVisible()) void tick();
    };

    document.addEventListener("visibilitychange", onVisibility);
    schedule();
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [orderId, active, until, withPix]);
}
