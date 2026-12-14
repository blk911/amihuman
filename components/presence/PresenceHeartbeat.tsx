"use client";

import { useEffect } from "react";

const PING_MS = 60_000;

/** Visible-tab heartbeat. Does nothing for the site admin account. */
export function PresenceHeartbeat({ disabled = false }: { disabled?: boolean }) {
  useEffect(() => {
    if (disabled) return;
    let timer: number | undefined;

    const ping = () => {
      if (document.visibilityState !== "visible") return;
      void fetch("/api/presence/ping", { method: "POST", credentials: "include" }).catch(() => null);
    };

    const stop = () => {
      if (timer != null) window.clearInterval(timer);
      timer = undefined;
    };

    const arm = () => {
      stop();
      if (document.visibilityState !== "visible") return;
      ping();
      timer = window.setInterval(ping, PING_MS);
    };

    arm();
    document.addEventListener("visibilitychange", arm);
    return () => {
      document.removeEventListener("visibilitychange", arm);
      stop();
    };
  }, [disabled]);

  return null;
}
