"use client";

import { useEffect, useState } from "react";

/** Seconds left of `seconds`, starting when `key` changes. */
export function useCountdown(seconds: number, key: unknown): number {
  const [state, setState] = useState({ key, left: seconds });
  if (state.key !== key) setState({ key, left: seconds });
  const running = state.left > 0;
  useEffect(() => {
    if (!running) return;
    const end = Date.now() + seconds * 1000;
    const timer = setInterval(
      () => setState({ key, left: Math.max(0, Math.ceil((end - Date.now()) / 1000)) }),
      500,
    );
    return () => clearInterval(timer);
  }, [running, seconds, key]);
  return state.left;
}
