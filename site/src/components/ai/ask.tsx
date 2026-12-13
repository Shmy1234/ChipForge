"use client";
import Link from "next/link";
import { useState } from "react";
import { grid, title, type Item } from "@/grid";
import { Challenge } from "../ui/challenge";
export function Ask({
  items,
  siteKey,
  selected,
  left,
  used,
}: {
  items: Item[];
  siteKey: string;
  selected: string;
  left: number;
  used: () => void;
}) {
  const [answer, say] = useState("");
  const [links, cite] = useState<string[]>([]);
  const [busy, wait] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  return (
    <>
      <h2>Ask about a design</h2>
      <p>{left} requests left today · resets at midnight UTC</p>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const id = String(form.get("id"));
          wait(true);
          cite([]);
          say("");
          try {
            const res = await fetch("/api/ask", {
              method: "POST",
              body: JSON.stringify({
                id,
                question: form.get("question"),
                token: form.get("cf-turnstile-response"),
              }),
            });
            if (!res.ok) return say((await res.json()).error);
            used();
            cite([id, res.headers.get("X-Alternative")!]);
            const reader = res
              .body!.pipeThrough(new TextDecoderStream())
              .getReader();
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              say((a) => a + value);
            }
          } catch {
            say("Check your connection and retry.");
          } finally {
            wait(false);
            setResetKey((n) => n + 1);
          }
        }}
      >
        <label>
          Simulation
          <select name="id" defaultValue={selected}>
            <optgroup label="Seeded sweep">
              {grid.map((r) => (
                <option key={r.id} value={r.id}>
                  {title(r)}
                </option>
              ))}
            </optgroup>
            <optgroup label="Library">
              {items
                .filter((i) => i.run)
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} · {i.run?.seed}
                  </option>
                ))}
            </optgroup>
          </select>
        </label>
        <label>
          Question
          <textarea
            name="question"
            required
            maxLength={600}
            defaultValue="Which change would reduce cycles, and what would it cost?"
          />
        </label>
        <Challenge siteKey={siteKey} resetKey={resetKey} />
        <button className="primary" disabled={busy}>
          {busy ? "Checking design…" : "Ask AI"}
        </button>
      </form>
      <p role="status">{answer}</p>
      {links.map((id) => (
        <p key={id}>
          <Link prefetch={false} href={"/app/results/" + id}>
            Result · {items.find((i) => i.id === id)?.name || id}
          </Link>
        </p>
      ))}
      <Link prefetch={false} href="/app/results">
        Explore results
      </Link>
    </>
  );
}
