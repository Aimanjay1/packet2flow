import Link from "next/link";
import { csvUrl, type AnalysisJob, type FileResult, type Flag } from "../_lib/useAnalysis";
 
// One colour per flag, using the colours already defined in globals.css.
const FLAG_STYLES: Record<Flag, string> = {
  clean: "bg-success/15 text-success-strong",
  suspicious: "bg-warning/25 text-ink-strong",
  malicious: "bg-danger-soft text-danger-strong",
};
 
export function FlagBadge({ flag }: { flag: Flag }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs leading-4 font-semibold uppercase ${FLAG_STYLES[flag]}`}
    >
      {flag}
    </span>
  );
}
 
// 1536 bytes -> "2 KB", 5 000 000 bytes -> "4.8 MB"
function formatSize(bytes: number) {
  const MB = 1024 * 1024;
  if (bytes >= MB) return `${(bytes / MB).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
 
// The order the backend works in: finished and scanning files first, then the queue (smallest first).
function processingOrder(files: FileResult[]) {
  const rank = (f: FileResult) => f.queue_position ?? 0; // not waiting -> 0, so it goes first
  return [...files].sort((a, b) => rank(a) - rank(b) || (a.size ?? 0) - (b.size ?? 0));
}
 
// The right-hand side of one row: the flag when finished, otherwise the progress.
function FileStatus({ file }: { file: FileResult }) {
  if (file.status === "error") {
    return <span className="shrink-0 text-danger">{file.error ?? "Scan failed"}</span>;
  }
  if (file.status !== "done" || !file.flag) {
    return (
      <span className="shrink-0 text-ink-muted">
        {file.status === "scanning"
          ? "Scanning..."
          : file.queue_position
            ? `In queue · #${file.queue_position}`
            : "Waiting"}
      </span>
    );
  }
  return (
    <span className="flex shrink-0 items-center gap-3">
      <span className="text-ink-muted">
        <span className="font-semibold text-brand-dark">Antivirus:</span>{" "}
        {(file.malicious ?? 0) + (file.suspicious ?? 0)} detections
        {" · "}
        <span className="font-semibold text-accent">IDS:</span>{" "}
        {file.ids_alerts?.high ?? 0} high, {file.ids_alerts?.medium ?? 0} medium
      </span>
      <FlagBadge flag={file.flag} />
      {file.permalink && (
        <a
          href={file.permalink}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-brand underline"
        >
          View Report
        </a>
      )}
    </span>
  );
}
 
// Shown under the VirusTotal results: the Convert button, then CICFlowMeter's output.
function FlowSection({
  job,
  converting,
  onConvert,
}: {
  job: AnalysisJob;
  converting: boolean;
  onConvert: () => void;
}) {
  const conversion = job.conversion;
 
  // Not converted yet (or it failed): show the button, plus the reason if it failed.
  if (!conversion || conversion.status === "error") {
    return (
      <div className="flex items-center justify-end gap-4">
        {conversion?.error && (
          <p className="min-w-0 truncate text-sm leading-5 text-danger" title={conversion.error}>
            {conversion.error}
          </p>
        )}
        <button
          type="button"
          onClick={onConvert}
          disabled={converting}
          className="flex h-12 shrink-0 cursor-pointer items-center rounded-3xl bg-brand px-8 py-3 text-base leading-6 font-semibold text-white shadow-neu transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {converting ? "Starting..." : conversion ? "Try again" : "Convert to CSV"}
        </button>
      </div>
    );
  }
 
  if (conversion.status === "queued") {
    return (
      <p className="text-right text-sm leading-5 text-ink-muted">
        In queue · #{conversion.queue_position ?? 1}. Another capture is being converted first,
        so the server isn&apos;t overloaded.
      </p>
    );
  }
 
  if (conversion.status === "running") {
    return (
      <p className="text-right text-sm leading-5 text-ink-muted">
        Converting with CICFlowMeter... this can take a minute for big captures.
      </p>
    );
  }
 
  const summary = conversion.summary;
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 text-sm leading-5">
      <div className="flex min-w-0 flex-col gap-3">
        {summary && (
          <p className="text-ink-strong">
            <span className="font-semibold">{summary.flows.toLocaleString()} flows</span>
            {" · "}
            {summary.protocols.map((p) => `${p.name} ${p.flows}`).join(" · ")}
          </p>
        )}
        <ul className="flex flex-wrap gap-3">
          {conversion.csv_files?.map((name) => (
            <li key={name}>
              <a href={csvUrl(job.id, name)} className="font-semibold text-brand underline">
                Download {name}
              </a>
            </li>
          ))}
        </ul>
      </div>
      {/* Opens the charts in a new tab, so these results stay on this page */}
      {summary && (
        <Link
          href={`/flows/${job.id}`}
          target="_blank"
          className="flex h-12 shrink-0 items-center rounded-3xl bg-brand px-8 py-3 text-base leading-6 font-semibold text-white shadow-neu transition-colors hover:bg-brand-hover"
        >
          View charts
        </Link>
      )}
    </div>
  );
}
 
type Props = {
  job: AnalysisJob;
  converting: boolean;
  onConvert: () => void;
};
 
export default function AnalysisResults({ job, converting, onConvert }: Props) {
  const finished = job.files.filter((f) => f.status === "done" || f.status === "error").length;
 
  return (
    <div className="mt-6 rounded-3xl bg-surface p-6 shadow-neu" aria-live="polite">
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <h3 className="text-lg leading-7 font-semibold text-ink-strong">VirusTotal results</h3>
          <p className="text-sm leading-5 text-ink-muted">
            {finished} of {job.files.length} scanned
            {job.status === "running" && " · smallest files go first, so quick results come sooner"}
          </p>
        </div>
        {job.status === "done" && job.overall && <FlagBadge flag={job.overall} />}
      </div>
      <ul className="flex flex-col gap-3">
        {processingOrder(job.files).map((file, i) => (
          <li key={i} className="flex items-center justify-between gap-4 text-sm leading-5">
            <span className="min-w-0 truncate font-medium text-ink-strong">
              {file.name}
              {file.size != null && (
                <span className="ml-2 font-normal text-ink-muted">{formatSize(file.size)}</span>
              )}
            </span>
            <FileStatus file={file} />
          </li>
        ))}
      </ul>
 
      {/* Step 2: CICFlowMeter, only once every file has been scanned */}
      {job.status === "done" && (
        <div className="mt-6 border-t border-border pt-6">
          <h3 className="mb-3 text-lg leading-7 font-semibold text-ink-strong">Network flows</h3>
          <FlowSection job={job} converting={converting} onConvert={onConvert} />
        </div>
      )}
    </div>
  );
}