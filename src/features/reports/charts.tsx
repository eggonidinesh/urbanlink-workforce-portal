"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatHours, formatNumber } from "@/lib/format";

type Point = { name: string; regular: number; overtime: number };
const COLORS = { regular: "var(--chart-regular)", overtime: "var(--chart-overtime)" };
/** Rounds the axis up so its labels are whole, familiar numbers. */
const top = (max: number) => {
  if (!(max > 0)) return 1;
  const step = 10 ** Math.floor(Math.log10(max)) / 2;
  return Math.ceil(max / step) * step;
};
const AXIS = { fontSize: 12, fill: "var(--muted-foreground)" };

/** Regular and overtime hours, stacked. A table with the same numbers is one click away. */
export function HoursChart({ data, horizontal, title }: { data: Point[]; horizontal?: boolean; title: string }) {
  if (!data.length) return <p className="py-6 text-sm text-muted-foreground">No submitted hours in this period.</p>;
  const height = horizontal ? Math.max(140, data.length * 38 + 60) : 260;
  const overtime = data.some((d) => d.overtime > 0);
  return (
    <div>
      <div role="img" aria-label={`${title}. The numbers are in the table below.`} style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ left: 0, right: 12, top: 8, bottom: 0 }} maxBarSize={22}>
            <CartesianGrid stroke="var(--border)" vertical={Boolean(horizontal)} horizontal={!horizontal} />
            {horizontal ? (
              <><XAxis type="number" domain={[0, top]} tick={AXIS} tickLine={false} axisLine={false} tickFormatter={formatNumber} /><YAxis type="category" dataKey="name" width={130} tick={AXIS} tickLine={false} axisLine={{ stroke: "var(--input)" }} /></>
            ) : (
              <><XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={{ stroke: "var(--input)" }} minTickGap={16} /><YAxis domain={[0, top]} width={44} tick={AXIS} tickLine={false} axisLine={false} tickFormatter={formatNumber} /></>
            )}
            <Tooltip cursor={{ fill: "var(--muted)" }} formatter={(v, name) => [`${formatHours(Number(v))} hours`, name]} contentStyle={{ borderRadius: 8, borderColor: "var(--border)", fontSize: 13 }} itemStyle={{ color: "var(--foreground)" }} />
            {overtime && <Legend itemSorter={null} iconType="square" iconSize={10} align="left" wrapperStyle={{ fontSize: 13, paddingTop: 8 }} formatter={(v) => <span style={{ color: "var(--foreground)" }}>{v}</span>} />}
            <Bar dataKey="regular" name="Regular" stackId="h" fill={COLORS.regular} stroke="var(--card)" strokeWidth={1} isAnimationActive={false} />
            {overtime && <Bar dataKey="overtime" name="Overtime" stackId="h" fill={COLORS.overtime} stroke="var(--card)" strokeWidth={1} isAnimationActive={false} />}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-link">Show as table</summary>
        <table className="mt-2 w-full">
          <thead><tr className="border-b text-left text-muted-foreground"><th scope="col" className="py-1.5 font-medium">Name</th><th scope="col" className="text-right font-medium">Regular</th><th scope="col" className="text-right font-medium">Overtime</th></tr></thead>
          <tbody className="divide-y">{data.map((d) => <tr key={d.name}><td className="py-1.5">{d.name}</td><td className="text-right font-mono tabular-nums">{formatHours(d.regular)}</td><td className="text-right font-mono tabular-nums">{formatHours(d.overtime)}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}

