"use client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
 
import type { FlowSummary, IdsMatch } from "../_lib/useAnalysis";
 
const BAR = "var(--color-chart-bar)";
const GRID = "var(--color-chart-grid)";
const TEXT = "var(--color-chart-text)";
// Bars for IPs or ports that appear in a VirusTotal IDS alert get these colours instead.
const FLAG_COLOURS = {
  malicious: "var(--color-chart-malicious)",
  suspicious: "var(--color-chart-suspicious)",
};
 
type AlertFlag = IdsMatch["flag"]; // "malicious" or "suspicious"
 
// Build a lookup table: name -> worst flag. For example "10.0.0.5" -> "malicious".
// If the same IP is in a malicious and a suspicious alert, malicious wins.
function worstFlags(pairs: [string | null | undefined, AlertFlag][]) {
  const flags = new Map<string, AlertFlag>();
  for (const [name, flag] of pairs) {
    if (name == null) continue; // this alert didn't say which IP/port
    if (flags.get(name) !== "malicious") flags.set(name, flag);
  }
  return flags;
}
const TICK = { fill: TEXT, fontSize: 12, fontWeight: 500 };
 
function formatBytes(bytes: number): string {
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let i = 0;
  if (value === 0) return "0 Bytes";
  while (value >= k && i < sizes.length - 1) {
    value /= k;
    i++;
  }
  return `${value.toFixed(2)} ${sizes[i]}`;
}
 
function ChartCard({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl bg-surface-raised p-4">
      <h4 className="text-base leading-6 font-semibold text-ink-strong">
        {title}
      </h4>
      <p className="mb-3 text-xs leading-4 text-ink-muted">{note}</p>
      {children}
    </section>
  );
}
 
function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface-raised p-4">
      <p className="text-2xl leading-8 font-semibold text-ink-strong">
        {value}
      </p>
      <p className="text-xs leading-4 text-ink-muted">{label}</p>
    </div>
  );
}
 
function SidewaysBars({
  data,
  labelKey,
  valueKey,
  valueName,
  formatValue = (v) => v.toLocaleString(),
  flags = new Map(),
}: {
  data: Record<string, string | number>[];
  labelKey: string;
  valueKey: string;
  valueName: string;
  formatValue?: (value: number) => string;
  flags?: Map<string, AlertFlag>; // which labels to mark, e.g. "443" -> "suspicious"
}) {
  const height = Math.max(data.length * 32, 96) + 32;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis
          type="number"
          tick={TICK}
          tickFormatter={formatValue}
          stroke={GRID}
        />
        <YAxis
          type="category"
          dataKey={labelKey}
          tick={TICK}
          width={110}
          stroke={GRID}
          interval={0}
          // A warning sign in front of flagged names, so it isn't shown by colour alone.
          tickFormatter={(label) =>
            flags.has(String(label)) ? `⚠ ${label}` : String(label)
          }
        />
        <Tooltip
          cursor={{ fill: GRID, opacity: 0.4 }}
          labelFormatter={(label) => {
            const flag = flags.get(String(label));
            return flag ? `${label} (in a ${flag} IDS alert)` : String(label);
          }}
          formatter={(value) => [formatValue(Number(value)), valueName]}
        />
        <Bar
          dataKey={valueKey}
          fill={BAR}
          radius={[0, 4, 4, 0]}
          maxBarSize={20}
        >
          {/* One <Cell> per bar lets each bar have its own colour */}
          {data.map((row) => {
            const flag = flags.get(String(row[labelKey]));
            return (
              <Cell
                key={String(row[labelKey])}
                fill={flag ? FLAG_COLOURS[flag] : BAR}
              />
            );
          })}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
 
export default function FlowCharts({
  summary,
  alerts = [],
}: {
  summary: FlowSummary;
  alerts?: IdsMatch[];
}) {
  // An IP is marked if it was the source or the destination of an alert.
  const ipFlags = worstFlags(
    alerts.flatMap((a): [string | null | undefined, AlertFlag][] => [
      [a.src_ip, a.flag],
      [a.dest_ip, a.flag],
    ]),
  );
  // A port is marked if it was either end of an alert (e.g. a reply from port 80 counts too).
  const portFlags = worstFlags(
    alerts.flatMap((a): [string | null | undefined, AlertFlag][] => [
      [a.dest_port?.toString(), a.flag],
      [a.src_port?.toString(), a.flag],
    ]),
  );
 
  const timeline = summary.flows_over_time.map((row) => ({
    ...row,
    time: row.minute.slice(11),
  }));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4">
        <StatTile
          label="Network flows"
          value={summary.flows.toLocaleString()}
        />
        <StatTile
          label="Data transferred"
          value={formatBytes(summary.total_bytes)}
        />
      </div>
 
      {/* Colour key, only when at least one bar is marked */}
      {(ipFlags.size > 0 || portFlags.size > 0) && (
        <p className="flex flex-wrap items-center gap-4 text-xs leading-4 text-ink-muted">
          <span className="flex items-center gap-1">
            <span className="size-3 rounded-sm bg-chart-malicious" /> Malicious
          </span>
          <span className="flex items-center gap-1">
            <span className="size-3 rounded-sm bg-chart-suspicious" />{" "}
            Suspicious
          </span>
          <span>⚠ = IP or port named in a VirusTotal IDS alert</span>
        </p>
      )}
 
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Protocols" note="How many flows used each protocol">
          <SidewaysBars
            data={summary.protocols}
            labelKey="name"
            valueKey="flows"
            valueName="Flows"
          />
        </ChartCard>
 
        <ChartCard
          title="Top destination ports"
          note="The ports that received the most flows"
        >
          <SidewaysBars
            data={summary.top_dst_ports}
            labelKey="port"
            valueKey="flows"
            valueName="Flows"
            flags={portFlags}
          />
        </ChartCard>
 
        <ChartCard
          title="Top talkers"
          note="Source IPs that sent the most data"
        >
          <SidewaysBars
            data={summary.top_talkers}
            labelKey="ip"
            valueKey="bytes"
            valueName="Data"
            formatValue={formatBytes}
            flags={ipFlags}
          />
        </ChartCard>
 
        <ChartCard
          title="Flows over time"
          note="New flows started in each minute"
        >
          {timeline.length === 0 ? (
            <p className="text-sm text-ink-muted">
              No timestamps in this capture.
            </p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={timeline} margin={{ right: 16 }}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis
                  dataKey="time"
                  tick={TICK}
                  stroke={GRID}
                  minTickGap={16}
                />
                <YAxis
                  tick={TICK}
                  stroke={GRID}
                  allowDecimals={false}
                  width={40}
                />
                <Tooltip
                  cursor={{ fill: GRID, opacity: 0.4 }}
                  labelFormatter={(_, rows) => rows?.[0]?.payload?.minute ?? ""}
                  formatter={(value) => [
                    Number(value).toLocaleString(),
                    "Flows",
                  ]}
                />
                <Bar
                  dataKey="flows"
                  fill={BAR}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>
    </div>
  );
}
 