"use client";
import Link from "next/link";
import { useState } from "react";
import { Demo } from "@/components/ui/controls";
import { Challenge } from "@/components/ui/challenge";
export function Login({
  signup,
  providers,
  siteKey,
  copy,
}: {
  signup: boolean;
  providers: string[];
  siteKey: string;
  copy: string;
}) {
  const [message, say] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const target =
    "/app" + (copy ? "/library?copy=" + encodeURIComponent(copy) : "");
  async function submit(path: string, data: object, token = "") {
    say("Signing in…");
    try {
      const res = await fetch("/api/auth/" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-turnstile": token },
        body: JSON.stringify({ ...data, callbackURL: target }),
      });
      const result = await res.json();
      if (!res.ok)
        return say(result.message || "Check your details and try again.");
      location.assign(result.url || target);
    } catch {
      say("Check your connection and try again.");
    } finally {
      if (signup) setResetKey((n) => n + 1);
    }
  }
  return (
    <section>
      <h1>{signup ? "Create account" : "Sign in"}</h1>
      <Demo />
      {providers.map((p) => (
        <button
          key={p}
          onClick={() => submit("sign-in/social", { provider: p })}
        >
          Continue with {p === "github" ? "GitHub" : "Google"}
        </button>
      ))}
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void submit(
            signup ? "sign-up/email" : "sign-in/email",
            {
              email: f.get("email"),
              password: f.get("password"),
              name: f.get("name") || undefined,
            },
            String(f.get("cf-turnstile-response") || ""),
          );
        }}
      >
        {signup && (
          <label>
            Name
            <input required name="name" autoComplete="name" />
          </label>
        )}
        <label>
          Email
          <input type="email" required name="email" autoComplete="email" />
        </label>
        <label>
          Password
          <input
            type="password"
            minLength={8}
            required
            name="password"
            autoComplete={signup ? "new-password" : "current-password"}
          />
        </label>
        {signup && <Challenge siteKey={siteKey} resetKey={resetKey} />}
        <button>{signup ? "Sign up" : "Sign in"}</button>
        <span role="status">{message}</span>
      </form>
      <Link
        prefetch={false}
        href={
          (signup ? "/sign-in" : "/sign-up") +
          (copy ? "?copy=" + encodeURIComponent(copy) : "")
        }
      >
        {signup ? "Sign in instead" : "Create an account"}
      </Link>
    </section>
  );
}
