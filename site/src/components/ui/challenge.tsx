"use client";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
export type TurnstileApi = {
  render: (
    el: HTMLElement,
    opts: {
      sitekey: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}
export function mountTurnstile(
  api: TurnstileApi,
  el: HTMLElement,
  siteKey: string,
  onToken: (token: string) => void,
) {
  const id = api.render(el, {
    sitekey: siteKey,
    callback: (token) => onToken(token),
    "expired-callback": () => onToken(""),
    "error-callback": () => onToken(""),
  });
  return {
    reset: () => {
      onToken("");
      api.reset(id);
    },
    remove: () => {
      onToken("");
      api.remove(id);
    },
  };
}
export function Challenge({
  siteKey,
  resetKey = 0,
}: {
  siteKey: string;
  resetKey?: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<{ reset: () => void; remove: () => void } | null>(
    null,
  );
  const mountedResetRef = useRef(resetKey);
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(
    () => typeof window !== "undefined" && Boolean(window.turnstile),
  );
  useEffect(() => {
    if (!siteKey || !ready || !hostRef.current || !window.turnstile) return;
    const handle = mountTurnstile(
      window.turnstile,
      hostRef.current,
      siteKey,
      setToken,
    );
    handleRef.current = handle;
    return () => {
      handle.remove();
      handleRef.current = null;
    };
  }, [siteKey, ready]);
  useEffect(() => {
    if (resetKey === mountedResetRef.current) return;
    mountedResetRef.current = resetKey;
    handleRef.current?.reset();
  }, [resetKey]);
  return siteKey ? (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)}
      />
      <div ref={hostRef} />
      <input type="hidden" name="cf-turnstile-response" value={token} />
    </>
  ) : null;
}
