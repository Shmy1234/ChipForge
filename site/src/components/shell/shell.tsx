"use client";
import Link from "next/link";
import { useRef, useState, useEffect } from "react";
import {
  Menu,
  Search,
  PanelRight,
  LayoutDashboard,
  Folder,
  Grid2X2,
  ChartScatter,
  Cpu,
  MessageSquare,
  Settings,
  Download,
} from "lucide-react";
import { Stats } from "@/components/ui/stats";
import { grid, examples, title, type Run, type Item } from "@/grid";
import { Theme } from "../ui/controls";
import { Brand } from "../brand/brand";
import { Workbench, Evidence } from "../ui/workbench";
import { Ask } from "../ai/ask";
import { Library, save } from "../library/library";
const nav = [
  ["dashboard", "Dashboard", LayoutDashboard],
  ["library", "Library", Folder],
  ["workbench", "Workbench runs", Cpu],
  ["designs", "Designs", Grid2X2],
  ["results", "Results", ChartScatter],
  ["ask", "Ask AI", MessageSquare],
  ["settings", "Settings", Settings],
  ["download", "Download", Download],
] as const;
type Props = {
  page: string;
  id: string;
  items: Item[];
  guest: boolean;
  accounts: string[];
  admin: string;
  email: string;
  name: string;
  initialLeft: number;
  siteKey: string;
  copy: string;
};
export function Shell({
  page,
  id,
  items,
  guest,
  accounts,
  admin,
  email,
  name,
  initialLeft,
  siteKey,
  copy,
}: Props) {
  const [collapsed, collapse] = useState(false);
  const [panel, open] = useState(false);
  const [query, search] = useState("");
  const [left, set] = useState(initialLeft);
  const [status, say] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  function show(ask: boolean) {
    open(ask);
    search("");
    modal.current?.showModal();
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        ["j", "k"].includes(e.key.toLowerCase())
      ) {
        e.preventDefault();
        show(e.key.toLowerCase() === "j");
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const saved = items.filter((i) => i.run);
  const selected =
    saved.find((i) => i.id === id)?.run ||
    grid.find((r) => r.id === id) ||
    examples[0];
  const ask = (
    <Ask
      {...{ items, siteKey, left }}
      selected={id && page !== "library" ? id : selected.id}
      used={() => set((n) => n - 1)}
    />
  );
  const links = nav
    .filter(([, label]) => label.toLowerCase().includes(query.toLowerCase()))
    .map(([slug, label, Icon]) => (
      <Link
        prefetch={false}
        key={slug}
        aria-current={page === slug ? "page" : undefined}
        href={
          slug === "download"
            ? "/download"
            : slug === "dashboard"
              ? "/app"
              : "/app/" + slug
        }
      >
        <Icon size={19} />
        {label}
      </Link>
    ));
  function action(r: Run) {
    return (
      <>
        {guest ? (
          <Link
            prefetch={false}
            className="primary"
            href={"/sign-up?copy=" + r.id}
          >
            Duplicate to my workspace
          </Link>
        ) : (
          <button
            className="primary"
            onClick={async () => {
              try {
                await save({ run: r.id });
                location.assign("/app/library");
              } catch (e) {
                say(String(e));
              }
            }}
          >
            Save to Library
          </button>
        )}
        <Link prefetch={false} href={"/app/results/" + r.id}>
          View results
        </Link>
      </>
    );
  }
  return (
    <div className={"shell " + (collapsed ? "toggled" : "")}>
      <aside>
        <Brand />
        <nav>
          {query
            ? nav.map(([slug, label, Icon]) => (
                <Link
                  key={slug}
                  href={
                    slug === "download"
                      ? "/download"
                      : slug === "dashboard"
                        ? "/app"
                        : "/app/" + slug
                  }
                >
                  <Icon size={19} />
                  {label}
                </Link>
              ))
            : links}
        </nav>
        <p>{left} AI requests left</p>
        {guest ? (
          <Link prefetch={false} href="/sign-in">
            Sign in
          </Link>
        ) : (
          <button
            onClick={async () => {
              await fetch("/api/auth/sign-out", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: "{}",
              });
              location.assign("/sign-in");
            }}
          >
            Sign out
          </button>
        )}
      </aside>
      <main>
        <header>
          <button
            aria-label="Toggle sidebar"
            onClick={() => collapse(!collapsed)}
          >
            <Menu />
          </button>
          <button aria-keyshortcuts="Control+K" onClick={() => show(false)}>
            <Search size={17} />
            <span>Search pages</span>
            <kbd>Ctrl K</kbd>
          </button>
          <Theme />
          <button onClick={() => show(true)}>
            <PanelRight size={17} />
            Ask
          </button>
        </header>
        <section className="workspace">
          {guest && (
            <p>
              Read-only demo ·{" "}
              <Link prefetch={false} href="/sign-up">
                Create a workspace
              </Link>
            </p>
          )}
          <h1>{nav.find(([slug]) => slug === page)?.[1]}</h1>
          <div role="status">{status}</div>
          {page === "dashboard" && (
            <>
              <Link prefetch={false} className="primary" href="/app/workbench">
                New run
              </Link>
              <p>
                {saved.length} saved runs ·{" "}
                {saved.length
                  ? "Best simulated time " +
                    Math.min(...saved.map((i) => i.run!.cycles)) +
                    " cycles · Last update " +
                    items[0].updated.slice(0, 10)
                  : "Save a run to see your metrics."}
              </p>
              <h2>Run library</h2>
              <Stats />
              <h2>Recent runs</h2>
              {saved.slice(0, 5).map((i) => (
                <Link
                  prefetch={false}
                  className="line"
                  key={i.id}
                  href={"/app/results/" + i.id}
                >
                  {i.name}
                  <code>{i.run!.cycles} cycles</code>
                </Link>
              ))}
            </>
          )}
          {page === "library" && (
            <>
              {!guest && grid.some((r) => r.id === copy) && (
                <button
                  className="primary"
                  onClick={() =>
                    save({ run: copy })
                      .then(() => location.assign("/app/library"))
                      .catch((e) => say(String(e)))
                  }
                >
                  Duplicate {copy} to my workspace
                </button>
              )}
              <Library {...{ items, guest }} folder={id || null} />
            </>
          )}
          {page === "workbench" && (
            <>
              <p>
                Pre-computed simulations ·{" "}
                <Link prefetch={false} href="/download">
                  Download for live runs
                </Link>
              </p>
              <Workbench initial={selected} action={action} />
            </>
          )}
          {(page === "designs" || page === "results") && (
            <Compare {...{ page, selected, id }} />
          )}
          {page === "ask" && ask}
          {page === "settings" && (
            <>
              <h2>{name}</h2>
              <p>{email}</p>
              <p>Linked accounts · {accounts.join(", ") || "Guest"}</p>
              <Theme />
              <p>{left} AI requests remaining today</p>
              {!guest && (
                <button
                  onClick={async () => {
                    const r = await fetch("/api/device", {
                      method: "POST",
                      body: JSON.stringify({ issue: true }),
                    });
                    const data = await r.json();
                    say(
                      data.code
                        ? "Enter " +
                            data.code +
                            " in ChipForge desktop within five minutes. Never share this code."
                        : data.error,
                    );
                  }}
                >
                  Get device code
                </button>
              )}
              <p>{admin}</p>
            </>
          )}
        </section>
      </main>
      <dialog className={panel ? "panel" : ""} ref={modal}>
        <button onClick={() => modal.current?.close()}>Close</button>
        {panel ? (
          ask
        ) : (
          <>
            <label>
              Find a page
              <input
                autoFocus
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <nav>{links.length ? links : "Try a different page name."}</nav>
          </>
        )}
      </dialog>
    </div>
  );
}
function Compare({
  page,
  selected: r,
  id,
}: {
  page: string;
  selected: Run;
  id: string;
}) {
  const [front, filter] = useState(false);
  const [coarse, toggle] = useState(false);
  const [metric, sort] = useState<"cycles" | "energy_pj" | "area_au">("cycles");
  const error = coarse ? r.coarse : r.error;
  const pass = error <= r.limit;
  return (
    <>
      <Evidence r={r} />
      <p>
        Workload {r.dims.join(" → ")} ·{" "}
        {r.on_front
          ? "On the simulated Pareto front"
          : "Outside the simulated Pareto front"}
      </p>
      <Link
        prefetch={false}
        href={
          "/app/" +
          (page === "results" ? "designs" : "results") +
          "/" +
          (id || r.id)
        }
      >
        {page === "results" ? "Inspect design" : "See calibration"}
      </Link>
      {page === "results" && (
        <>
          <h2>Calibration gate</h2>
          <label>
            Model
            <select
              value={coarse ? "coarse" : "improved"}
              onChange={(e) => toggle(e.target.value === "coarse")}
            >
              <option value="improved">Improved</option>
              <option value="coarse">Coarse v1</option>
            </select>
          </label>
          <p>
            {pass ? "Pass" : "Ranking refused"} · Maximum held-out error{" "}
            {(error * 100).toFixed(1)}% {pass ? "within" : "exceeds"} the{" "}
            {r.limit * 100}% limit.
          </p>
        </>
      )}
      <h2>Seeded designs</h2>
      <div className="row">
        <button aria-pressed={front} onClick={() => filter(!front)}>
          Pareto front only
        </button>
        <label>
          Sort simulations
          <select
            value={metric}
            onChange={(e) => sort(e.target.value as typeof metric)}
          >
            <option value="cycles">Cycles</option>
            <option value="energy_pj">Modeled pJ</option>
            <option value="area_au">Estimated area</option>
          </select>
        </label>
      </div>
      {grid
        .filter(
          (p) =>
            p.workload === (r.workload || "mlp-s") && (!front || p.on_front),
        )
        .sort((a, b) => a[metric] - b[metric])
        .map((p) => (
          <Link
            prefetch={false}
            className="line"
            key={p.id}
            aria-current={p.id === r.id ? "true" : undefined}
            href={"/app/" + page + "/" + p.id}
          >
            {title(p)}
            <code>{Number(p[metric].toFixed(1))}</code>
          </Link>
        ))}
    </>
  );
}
