import { Snow } from "@/components/scenery/snow";
import { Demo } from "@/components/ui/controls";
import { Cases } from "@/components/scenery/cases";
import { grid } from "@/grid";
import { Stats } from "@/components/ui/stats";
export default function Home() {
  return (
    <main>
      <section className="hero">
        <div>
          <p className="kicker">An INT8 accelerator workbench</p>
          <h1>What does a faster chip cost?</h1>
          <p>
            Compare {grid.length} simulated designs. See how array size and
            scratchpad memory change cycles, estimated area and modeled energy.
          </p>
          <Stats />
          <Demo />
        </div>
        <Snow />
      </section>
      <Cases />
    </main>
  );
}
