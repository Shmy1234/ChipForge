"use client";
import { useState } from "react";
import { choose, grid, title, workloads, type Run } from "../../grid";
export function Evidence({ r }: { r: Run }) {
  return (
    <section className="evidence">
      <div>
        <p className="kicker">
          Synthetic INT8 · {r.workload || "mlp-s"} · seed {r.seed}
        </p>
        <h2>{title(r)}</h2>
        <div
          className="matrix"
          style={{
            gridTemplateColumns: "repeat(" + r.cols + ",1fr)",
            aspectRatio: r.cols + "/" + r.rows,
          }}
          aria-hidden="true"
        >
          {Array.from({ length: r.rows * r.cols }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <small>Processing elements · schematic</small>
      </div>
      <dl>
        {[
          ["Simulated cycles", r.cycles],
          ["Compute cycles", r.compute_cycles],
          ["Load cycles", r.load_cycles],
          ["Estimated area", r.area_au + " a.u."],
          ["Modeled energy", r.energy_pj.toFixed(1) + " pJ"],
          ["DRAM traffic", r.dram_bytes + " B"],
          ["Resident layers", r.residency_regime],
        ].map(([label, v]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
export function Workbench({
  initial = grid[0],
  live,
  action,
}: {
  initial?: Run;
  live?: Run[];
  action: (r: Run) => React.ReactNode;
}) {
  const [settings, set] = useState(initial);
  if (live?.length === 0) return null;
  const r = choose(settings, live);
  return (
    <>
      <div className="row pick">
        {!live && (
          <label>
            Workload
            <select
              value={settings.workload}
              onChange={(e) => set({ ...settings, workload: e.target.value })}
            >
              {workloads.map((w) => (
                <option key={w}>{w}</option>
              ))}
            </select>
          </label>
        )}
        {(["rows", "cols", "bytes"] as const).map((key, i) => (
          <label key={key}>
            {["Rows", "Columns", "Scratchpad (B)"][i]}
            <select
              value={settings[key]}
              onChange={(e) =>
                set({ ...settings, [key]: Number(e.target.value) })
              }
            >
              {[...new Set(grid.map((p) => p[key]))].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {r ? (
        <>
          <Evidence r={r} />
          <div className="row">{action(r)}</div>
        </>
      ) : (
        <p role="alert">
          Selected configuration unavailable. Choose another design.
        </p>
      )}
    </>
  );
}
