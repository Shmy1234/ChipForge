"use client";
import { useEffect, useRef } from "react";
import { animate, useInView, useReducedMotion } from "motion/react";
import { headline } from "@/grid";
function Count({ value }: { value: string }) {
  const ref = useRef<HTMLElement>(null);
  const seen = useInView(ref, { once: true });
  const still = useReducedMotion();
  useEffect(() => {
    const match = /^(\d+(?:\.\d+)?)(.*)$/.exec(value);
    const element = ref.current;
    if (!seen || still || !match || !element) return;
    const target = Number(match[1]);
    const places = match[1].split(".")[1]?.length || 0;
    const controls = animate(0, target, {
      duration: 1.3,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (n) => (element.textContent = n.toFixed(places) + match[2]),
    });
    return () => controls.stop();
  }, [seen, still, value]);
  return <dt ref={ref}>{value}</dt>;
}
export function Stats() {
  return (
    <dl className="stats">
      {headline.map(([value, label], i) => (
        <div key={label} style={{ "--i": i } as React.CSSProperties}>
          <Count value={value} />
          <dd>{label}</dd>
        </div>
      ))}
    </dl>
  );
}
