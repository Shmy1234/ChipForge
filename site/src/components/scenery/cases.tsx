"use client";
import Image from "next/image";
import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { examples, title } from "@/grid";
import { Demo } from "../ui/controls";
export function Cases() {
  const [index, set] = useState(0);
  const r = examples[index];
  return (
    <section className="cases" aria-label="Design examples">
      <div>
        <div className="row">
          <button
            aria-label="Previous example"
            onClick={() => set((index + 2) % 3)}
          >
            <ArrowLeft />
          </button>
          <button
            aria-label="Next example"
            onClick={() => set((index + 1) % 3)}
          >
            <ArrowRight />
          </button>
        </div>
        <div aria-live="polite">
          <p className="kicker">{title(r)}</p>
          <h2>
            {["Maximize throughput", "Minimize area", "Reduce energy"][index]}
          </h2>
          <p>
            {
              [
                "The simulator delivers " +
                  r.throughput_per_kcycle.toFixed(1) +
                  " inferences per thousand cycles.",
                "The smallest footprint is " +
                  r.area_au.toLocaleString("en-US") +
                  " estimated area units.",
                "Modeled energy falls to " +
                  Math.round(r.energy_pj).toLocaleString("en-US") +
                  " pJ per batch.",
              ][index]
            }
          </p>
        </div>
        <Demo id={r.id} />
      </div>
      <Image
        src={"/brand/" + r.id + ".png"}
        unoptimized
        width={780}
        height={400}
        alt={"Workbench result for " + title(r)}
      />
    </section>
  );
}
