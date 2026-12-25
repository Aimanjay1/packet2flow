"use client";
 
import { useEffect, useRef, useState } from "react";
import { askForPopups, notifyChanges } from "./notifications";
 
// Where the Python backend runs. Set NEXT_PUBLIC_API_URL in .env.local to change it.
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
// How often to ask the backend "is it finished yet?", in milliseconds.
const POLL_MS = 3000;
 
// The shapes of the JSON that GET /analyses/{job_id} sends back.
export type Flag = "clean" | "suspicious" | "malicious";
 
// One IDS (Suricata/Snort) alert from VirusTotal, with the IPs and ports it was about.
// The IPs and ports can be missing when VirusTotal didn't say.
export type IdsMatch = {
  flag: "malicious" | "suspicious";
  rule: string;
  category: string;
  src_ip?: string | null;
  src_port?: number | null;
  dest_ip?: string | null;
  dest_port?: number | null;
  protocol?: string | null;
};
 
export type FileResult = {
  name: string;
  status: "queued" | "scanning" | "done" | "error";
  size?: number; // in bytes
  queue_position?: number | null; // 1 = next in line; null when not waiting
  flag?: Flag;
  malicious?: number;
  suspicious?: number;
  source?: "cached" | "uploaded";
  permalink?: string;
  ids_alerts?: { high?: number; medium?: number; low?: number; info?: number };
  ids_matches?: IdsMatch[]; // missing for scans made before the backend sent it
  // Alerts per type, split by severity, e.g. { category: "A Network Trojan was detected", high: 3, ... }
  ids_categories?: { category: string; high: number; medium: number; low: number; info: number }[];
  engines?: number; // how many antivirus engines gave an answer
  threat_label?: string | null; // e.g. "trojan.agenttesla/msil"
  threat_categories?: { name: string; engines: number }[]; // e.g. [{ name: "trojan", engines: 30 }]
  error?: string;
};
 
// The small numbers the backend works out from CICFlowMeter's CSVs.
export type FlowSummary = {
  flows: number;
  total_bytes: number;
  protocols: { name: string; flows: number }[];
  top_dst_ports: { port: string; flows: number }[];
  top_talkers: { ip: string; bytes: number }[];
  flows_over_time: { minute: string; flows: number }[];
};
 
export type Conversion = {
  status: "queued" | "running" | "done" | "error";
  queue_position?: number; // only while "queued"
  csv_files?: string[];
  summary?: FlowSummary;
  error?: string;
};
 
export type AnalysisJob = {
  id: string;
  status: "running" | "done";
  overall: Flag | null;
  files: FileResult[];
  conversion?: Conversion; // only there after "Convert to CSV" was pressed
};
 
// The address of one CSV file, for a download link.
export function csvUrl(jobId: string, name: string) {
  return `${API_URL}/analyses/${jobId}/csv/${encodeURIComponent(name)}`;
}
 
export async function fetchJob(jobId: string) {
  const res = await fetch(`${API_URL}/analyses/${jobId}`);
  if (res.status === 404) {
    throw new Error("This analysis is no longer on the server. Please upload the file again.");
  }
  if (!res.ok) throw new Error(`Could not read the analysis (${res.status})`);
  return (await res.json()) as AnalysisJob;
}
 
// Wait `ms` milliseconds, but stop early if the analysis is cancelled.
function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}
 
// FastAPI puts its error text in a "detail" field. Use it if it's there.
async function readError(res: Response, fallback: string) {
  const body = await res.json().catch(() => null);
  return typeof body?.detail === "string" ? body.detail : `${fallback} (${res.status})`;
}
 
// Turn any error into a sentence for the screen.
function describe(err: unknown) {
  // fetch throws a TypeError when it can't reach the server at all.
  if (err instanceof TypeError) return `Can't reach the backend at ${API_URL}. Is uvicorn running?`;
  return err instanceof Error ? err.message : "Something went wrong.";
}
 
/**
 * Everything the page needs to run an analysis:
 * - start(files): upload the files, then keep checking until the VirusTotal scan is done
 * - convert(): run CICFlowMeter on the same files, then keep checking until it's done
 * - reset(): forget the current analysis (and stop checking)
 * - job / busy / converting / error: what to show on screen
 */
export function useAnalysis() {
  const [job, setJob] = useState<AnalysisJob | null>(null);
  const [busy, setBusy] = useState(false);
  const [converting, setConverting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Lets us cancel the current upload or polling loop.
  const cancel = useRef<AbortController | null>(null);
 
  // The last copy of the job we saw, so we can tell what changed (for notifications).
  const lastSeen = useRef<AnalysisJob | null>(null);
 
  // If the user leaves the page, stop polling.
  useEffect(() => () => cancel.current?.abort(), []);
 
  // Ask the backend about the job every few seconds until `finished(job)` is true.
  async function pollUntil(
    jobId: string,
    signal: AbortSignal,
    finished: (job: AnalysisJob) => boolean,
  ) {
    for (;;) {
      const res = await fetch(`${API_URL}/analyses/${jobId}`, { signal });
      if (!res.ok) throw new Error(await readError(res, "Could not read the analysis"));
      const data = (await res.json()) as AnalysisJob;
      notifyChanges(lastSeen.current, data);
      lastSeen.current = data;
      setJob(data);
      if (finished(data)) return;
      await wait(POLL_MS, signal);
    }
  }
 
  // Cancel whatever is running and get a fresh cancel button for the new work.
  function newSignal() {
    cancel.current?.abort();
    const controller = new AbortController();
    cancel.current = controller;
    return controller.signal;
  }
 
  async function start(files: File[]) {
    const signal = newSignal(); // stop any older analysis first
    askForPopups(); // the browser asks "Allow notifications?" the first time
    lastSeen.current = null;
 
    setBusy(true);
    setError(null);
    setJob(null);
 
    try {
      // 1. Send the files. FormData is how browsers send files in a request.
      const body = new FormData();
      for (const file of files) body.append("files", file, file.name);
      // No Content-Type header here: the browser adds the right one by itself.
      const res = await fetch(`${API_URL}/analyses`, { method: "POST", body, signal });
      if (!res.ok) throw new Error(await readError(res, "Upload failed"));
      const { job_id } = (await res.json()) as { job_id: string };
 
      // 2. Ask for the result every few seconds until the scan is done.
      await pollUntil(job_id, signal, (data) => data.status === "done");
    } catch (err) {
      if (signal.aborted) return; // cancelled on purpose, so this is not an error
      setError(describe(err));
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
 
  async function convert() {
    if (!job) return;
    const signal = newSignal();
    setConverting(true);
    setError(null);
 
    try {
      // 1. Ask the backend to start CICFlowMeter on the files it already has.
      const res = await fetch(`${API_URL}/analyses/${job.id}/convert`, { method: "POST", signal });
      if (!res.ok) throw new Error(await readError(res, "Could not start the conversion"));
 
      // 2. Keep checking until the conversion is no longer waiting or running.
      await pollUntil(
        job.id,
        signal,
        (data) => data.conversion?.status !== "queued" && data.conversion?.status !== "running",
      );
    } catch (err) {
      if (signal.aborted) return;
      setError(describe(err));
    } finally {
      if (!signal.aborted) setConverting(false);
    }
  }
 
  function reset() {
    cancel.current?.abort();
    lastSeen.current = null;
    setJob(null);
    setError(null);
    setBusy(false);
    setConverting(false);
  }
 
  return { job, busy, converting, error, start, convert, reset };
}