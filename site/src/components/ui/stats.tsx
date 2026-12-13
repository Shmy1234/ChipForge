import { headline } from "@/grid";
export function Stats() {
  return (
    <dl className="stats">
      {headline.map(([value, label]) => (
        <div key={label}>
          <dt>{value}</dt>
          <dd>{label}</dd>
        </div>
      ))}
    </dl>
  );
}
