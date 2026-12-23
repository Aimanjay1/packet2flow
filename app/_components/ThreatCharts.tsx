"use client";
 
// "Threat details" on the charts page: how serious the threat is and what type it is.
// It uses two sources from VirusTotal:
// - Antivirus engines: how many flagged the file, and the threat types they agree on.
// - IDS alerts (Suricata/Snort rules run on the PCAP traffic): how many alerts of each
//   severity, and of each type (the rule's category).
 
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { FileResult } from "../_lib/useAnalysis";
 
const BAR = "var(--color-chart-bar)";
const GRID = "var(--color-chart-grid)";
const TEXT = "var(--color-chart-text)";
const TICK = { fill: TEXT, fontSize: 12, fontWeight: 500 };
 
// The 4 IDS severities, most serious first, each with its colour from globals.css.
const SEVERITIES = [
  { key: "high", label: "High", colour: "var(--color-chart-high)" },
  { key: "medium", label: "Medium", colour: "var(--color-chart-medium)" },
  { key: "low", label: "Low", colour: "var(--color-chart-low)" },
  { key: "info", label: "Info", colour: "var(--color-chart-info)" },
] as const;
 
type SeverityKey = (typeof SEVERITIES)[number]["key"]; // "high" | "medium" | "low" | "info"
 
function ChartCard({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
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
      <p
        className="truncate text-2xl leading-8 font-semibold text-ink-strong"
        title={value}
      >
        {value}
      </p>
      <p className="text-xs leading-4 text-ink-muted">{label}</p>
    </div>
  );
}
 
function Empty({ text }: { text: string }) {
  return <p className="py-6 text-sm leading-5 text-ink-muted">{text}</p>;
}
 
export default function ThreatCharts({ files }: { files: FileResult[] }) {
  // --- Add up the numbers from every file (a bulk scan has more than one) ---
 
  // Antivirus: engines that flagged the file, out of all engines that answered.
  const flagged = files.reduce(
    (n, f) => n + (f.malicious ?? 0) + (f.suspicious ?? 0),
    0,
  );
  const engines = files.reduce((n, f) => n + (f.engines ?? 0), 0);
  const labels = files
    .map((f) => f.threat_label)
    .filter(Boolean)
    .join(", ");
 
  // IDS alerts per severity, e.g. [{ label: "High", alerts: 3, colour: ... }, ...]
  const severityRows = SEVERITIES.map((s) => ({
    label: s.label,
    colour: s.colour,
    alerts: files.reduce((n, f) => n + (f.ids_alerts?.[s.key] ?? 0), 0),
  }));
  const totalAlerts = severityRows.reduce((n, r) => n + r.alerts, 0);
 
  // IDS alerts per type. Two files can have the same type, so merge them by name.
  const byType = new Map<string, Record<SeverityKey, number>>();
  for (const f of files) {
    for (const c of f.ids_categories ?? []) {
      const row = byType.get(c.category) ?? {
        high: 0,
        medium: 0,
        low: 0,
        info: 0,
      };
      for (const s of SEVERITIES) row[s.key] += c[s.key];
      byType.set(c.category, row);
    }
  }
  const typeRows = [...byType.entries()].map(([category, counts]) => ({
    category,
    ...counts,
  }));
 
  // Antivirus threat types, merged by name the same way, biggest first.
  const avTypes = new Map<string, number>();
  for (const f of files) {
    for (const c of f.threat_categories ?? []) {
      avTypes.set(c.name, (avTypes.get(c.name) ?? 0) + c.engines);
    }
  }
  const avRows = [...avTypes.entries()]
    .map(([name, count]) => ({ name, engines: count }))
    .sort((a, b) => b.engines - a.engines);
 
  // Older scans (before the backend change) don't have these fields yet.
  const hasDetails = files.some((f) => f.ids_categories !== undefined);
 
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label="Antivirus engines that flagged it"
          value={engines ? `${flagged} of ${engines}` : `${flagged}`}
        />
        <StatTile label="IDS alerts" value={totalAlerts.toLocaleString()} />
        <StatTile
          label="Threat name (VirusTotal)"
          value={labels || "None given"}
        />
      </div>
 
      {!hasDetails && (
        <p className="text-sm leading-5 text-ink-muted">
          Upload the file again to see threat types: this scan was made before
          the backend sent them.
        </p>
      )}
 
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Severity: one bar per level, coloured by how serious it is */}
        <ChartCard
          title="Alert severity"
          note="IDS alerts at each severity level"
        >
          {totalAlerts === 0 ? (
            <Empty text="No IDS alerts for this capture." />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={severityRows} margin={{ right: 16 }}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="label" tick={TICK} stroke={GRID} />
                <YAxis
                  tick={TICK}
                  stroke={GRID}
                  allowDecimals={false}
                  width={40}
                />
                <Tooltip
                  cursor={{ fill: GRID, opacity: 0.4 }}
                  formatter={(value) => [
                    Number(value).toLocaleString(),
                    "Alerts",
                  ]}
                />
                <Bar dataKey="alerts" radius={[4, 4, 0, 0]} maxBarSize={48}>
                  {severityRows.map((row) => (
                    <Cell key={row.label} fill={row.colour} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
 
        {/* Antivirus threat types, e.g. trojan, spyware */}
        <ChartCard
          title="Threat types (antivirus)"
          note="What the antivirus engines call it, and how many agree"
        >
          {avRows.length === 0 ? (
            <Empty text="The antivirus engines didn't name a threat type." />
          ) : (
            <ResponsiveContainer
              width="100%"
              height={Math.max(avRows.length * 32, 96) + 32}
            >
              <BarChart
                data={avRows}
                layout="vertical"
                margin={{ left: 8, right: 16 }}
              >
                <CartesianGrid horizontal={false} stroke={GRID} />
                <XAxis
                  type="number"
                  tick={TICK}
                  stroke={GRID}
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={TICK}
                  width={100}
                  stroke={GRID}
                  interval={0}
                />
                <Tooltip
                  cursor={{ fill: GRID, opacity: 0.4 }}
                  formatter={(value) => [
                    Number(value).toLocaleString(),
                    "Engines",
                  ]}
                />
                <Bar
                  dataKey="engines"
                  fill={BAR}
                  radius={[0, 4, 4, 0]}
                  maxBarSize={20}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>
 
      {/* IDS threat types: one row per type, each bar split into its severities */}
      <ChartCard
        title="Threat types (IDS alerts)"
        note="Alert categories from the Suricata/Snort rules, split by severity"
      >
        {typeRows.length === 0 ? (
          <Empty text="No IDS alerts for this capture." />
        ) : (
          <ResponsiveContainer
            width="100%"
            height={Math.max(typeRows.length * 36, 96) + 64}
          >
            <BarChart
              data={typeRows}
              layout="vertical"
              margin={{ left: 8, right: 16 }}
            >
              <CartesianGrid horizontal={false} stroke={GRID} />
              <XAxis
                type="number"
                tick={TICK}
                stroke={GRID}
                allowDecimals={false}
              />
              <YAxis
                type="category"
                dataKey="category"
                tick={TICK}
                width={240}
                stroke={GRID}
                interval={0}
              />
              <Tooltip cursor={{ fill: GRID, opacity: 0.4 }} />
              <Legend
                // Keep the order High, Medium, Low, Info (not A to Z), with grey text
                itemSorter={null}
                wrapperStyle={{ fontSize: 12 }}
                formatter={(label) => (
                  <span style={{ color: TEXT }}>{label}</span>
                )}
              />
              {/* stackId="severity" puts the 4 bars end to end instead of side by side */}
              {SEVERITIES.map((s) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  stackId="severity"
                  fill={s.colour}
                  stroke="var(--color-surface-raised)"
                  strokeWidth={2}
                  maxBarSize={22}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        )}
      </ChartCard>
    </div>
  );
}
 