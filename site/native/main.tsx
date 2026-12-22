import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import { Workbench } from "../src/components/ui/workbench";
import { grid, type Run } from "../src/grid";
import "../src/theme/base.css";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/inter";
import "@fontsource/ibm-plex-mono/400.css";
function Desktop() {
  const [host, address] = useState("");
  const [runs, load] = useState<Run[]>([]);
  const [seed, set] = useState(String(grid[0].seed));
  const [email, sign] = useState("");
  const [busy, wait] = useState(false);
  const [message, say] = useState("");
  useEffect(() => {
    invoke<string>("host").then(address);
  }, []);
  async function perform(action: () => Promise<void>) {
    wait(true);
    say("");
    try {
      await action();
    } catch (error) {
      say(String(error));
    } finally {
      wait(false);
    }
  }
  return (
    <main className="wrap native">
      <header>
        <strong className="brand">ChipForge</strong>
        <button
          onClick={() =>
            (document.documentElement.dataset.theme =
              document.documentElement.dataset.theme === "dark"
                ? "light"
                : "dark")
          }
        >
          Switch theme
        </button>
      </header>
      <h1>Workbench runs</h1>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void perform(async () => {
            load([]);
            const next = await invoke<Run[]>("simulate", {
              seed: Number(seed),
            });
            if (!next.length) say("No configurations available for this seed.");
            load(next);
          });
        }}
      >
        <label>
          Simulation seed
          <input
            type="number"
            required
            min="0"
            max="4294967295"
            value={seed}
            disabled={busy}
            onChange={(e) => {
              set(e.target.value);
              load([]);
              say("");
            }}
          />
        </label>
        <button disabled={busy} className="primary">
          Run locally
        </button>
      </form>
      <Workbench
        live={runs}
        action={(r) => (
          <button
            disabled={busy || !email}
            onClick={() =>
              perform(async () => {
                await invoke("push", { id: r.id });
                say("Saved to Library.");
              })
            }
          >
            Push to Library
          </button>
        )}
      />
      <p role="status">{busy ? "Working…" : message}</p>
      {email ? (
        <p>Connected as {email}. Close ChipForge to disconnect.</p>
      ) : (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            const code = new FormData(e.currentTarget).get("code");
            void perform(async () =>
              sign(await invoke<string>("connect", { code })),
            );
          }}
        >
          <label>
            Get a device code at {host}/app/settings
            <input name="code" required autoComplete="off" />
          </label>
          <button disabled={busy}>Connect account</button>
        </form>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Desktop />);
