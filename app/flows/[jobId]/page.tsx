"use client";
 
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { FlagBadge } from "../../_components/AnalysisResults";
import FlowCharts from "../../_components/FlowCharts";
import ThreatCharts from "../../_components/ThreatCharts";
import {
  csvUrl,
  fetchJob,
  type AnalysisJob,
  type IdsMatch,
} from "../../_lib/useAnalysis";
 
// "10.0.0.5:443", or just "10.0.0.5" when there's no port, or "?" when VirusTotal didn't say.
function endpoint(ip?: string | null, port?: number | null) {
  if (!ip) return "?";
  return port == null ? ip : `${ip}:${port}`;
}
 
// The list of IDS alerts under the charts, so the marked bars can be explained.
function AlertList({ alerts }: { alerts: IdsMatch[] }) {
  return (
    <section className="rounded-2xl bg-surface-raised p-4">
      <h4 className="text-base leading-6 font-semibold text-ink-strong">
        IDS alerts
      </h4>
      <p className="mb-3 text-xs leading-4 text-ink-muted">
        Suricata/Snort rules that VirusTotal matched in this capture
      </p>
      <ul className="flex flex-col gap-2 text-sm leading-5">
        {alerts.map((a, i) => (
          <li key={i} className="flex flex-wrap items-center gap-3">
            <FlagBadge flag={a.flag} />
            <span className="font-medium text-ink-strong">{a.rule}</span>
            <span className="font-mono text-xs text-ink-muted">
              {a.src_ip || a.dest_ip
                ? `${endpoint(a.src_ip, a.src_port)} → ${endpoint(a.dest_ip, a.dest_port)}`
                : "no IPs given"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
export default function FlowsPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const [job, setJob] = useState<AnalysisJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!jobId) return;
    fetchJob(jobId)
      .then(setJob)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Something went wrong."),
      );
  }, [jobId]);
  const summary = job?.conversion?.summary;
  // Every IDS alert from every file in this analysis, in one list.
  const alerts = job?.files.flatMap((f) => f.ids_matches ?? []) ?? [];
 
  return (
    <div className="flex flex-1 flex-col bg-surface text-ink">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-4 rounded-b-3xl bg-surface px-6 py-4 shadow-neu">
        <Link href="/" className="text-xl leading-7 font-semibold text-brand">
          Packet2Flow
        </Link>
        <Link
          href="/"
          className="text-sm leading-5 font-semibold text-brand underline"
        >
          New analysis
        </Link>
      </header>
 
      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <div className="mb-6 flex flex-col gap-1">
          <div className="flex items-center gap-3">
            <h2 className="text-2xl leading-8 font-semibold text-ink-strong">
              Analysis results
            </h2>
            {/* The VirusTotal verdict for the whole analysis */}
            {job?.overall && <FlagBadge flag={job.overall} />}
          </div>
          <p className="truncate text-sm leading-5 text-ink-muted">
            {job
              ? job.files.map((f) => f.name).join(", ")
              : error
                ? ""
                : "Loading..."}
          </p>
        </div>
 
        {/* One of four things is shown: the error, "loading", "not converted", or the charts */}
        {error ? (
          <p className="rounded-3xl bg-surface p-6 text-sm text-danger shadow-neu">
            {error}
          </p>
        ) : !job ? (
          <p className="text-sm text-ink-muted">Loading the analysis...</p>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Part 1: what VirusTotal found. This works even before Convert to CSV. */}
            <div className="flex flex-col gap-4 rounded-3xl bg-surface p-6 shadow-neu">
              <h3 className="text-lg leading-7 font-semibold text-ink-strong">
                Threat details
              </h3>
              <ThreatCharts files={job.files} />
            </div>
 
            {/* Part 2: the network flows from CICFlowMeter */}
            {!summary ? (
              <p className="rounded-3xl bg-surface p-6 text-sm text-ink-muted shadow-neu">
                This capture hasn&apos;t been converted yet. Go back and press
                Convert to CSV first.
              </p>
            ) : (
              <div className="flex flex-col gap-4 rounded-3xl bg-surface p-6 shadow-neu">
                <h3 className="text-lg leading-7 font-semibold text-ink-strong">
                  Network flows
                </h3>
                {/* Antivirus detections are about the whole file, so they can't point at a bar */}
                {job.overall !== "clean" &&
                  !alerts.some((a) => a.src_ip || a.dest_ip) && (
                    <p className="text-sm leading-5 text-ink-muted">
                      The flag is for the file as a whole: no IDS alert named
                      specific IPs or ports, so no bars are marked.
                    </p>
                  )}
                <FlowCharts summary={summary} alerts={alerts} />
                {alerts.length > 0 && <AlertList alerts={alerts} />}
                <ul className="flex flex-wrap gap-3 text-sm leading-5">
                  {job.conversion?.csv_files?.map((name) => (
                    <li key={name}>
                      <a
                        href={csvUrl(job.id, name)}
                        className="font-semibold text-brand underline"
                      >
                        Download {name}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
