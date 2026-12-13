"use client";
import Script from "next/script";
export function Challenge({ siteKey }: { siteKey: string }) {
  return siteKey ? (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" />
      <div className="cf-turnstile" data-sitekey={siteKey} />
    </>
  ) : null;
}
