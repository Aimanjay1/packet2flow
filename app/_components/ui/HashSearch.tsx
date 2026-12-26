"use client";
 
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ExternalLink, LoaderCircle, Search, X } from "lucide-react";
import { FlagBadge } from "../AnalysisResults";
import { isHash, searchHash, type HashResult } from "../../_lib/hashSearch";
 
// What the box under the search bar is showing right now.
type View =
  | { state: "closed" }
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "found"; result: HashResult };
 
// 1536 bytes -> "2 KB", 5 000 000 bytes -> "4.8 MB"
function formatSize(bytes: number) {
  const MB = 1024 * 1024;
  if (bytes >= MB) return `${(bytes / MB).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
 
// The result card: the same flag and Antivirus/IDS wording as the results list.
function ResultCard({ result }: { result: HashResult }) {
  const details = [result.type, result.size != null ? formatSize(result.size) : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="flex flex-col gap-3 text-sm leading-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink-strong" title={result.name ?? undefined}>
            {result.name ?? "Unnamed file"}
          </p>
          {details && <p className="text-xs leading-4 text-ink-muted">{details}</p>}
        </div>
        {result.flag && <FlagBadge flag={result.flag} />}
      </div>
 
      <p className="text-ink-muted">
        <span className="font-semibold text-brand-dark">Antivirus:</span>{" "}
        {(result.malicious ?? 0) + (result.suspicious ?? 0)} detections
        {" · "}
        <span className="font-semibold text-accent">IDS:</span>{" "}
        {result.ids_alerts?.high ?? 0} high, {result.ids_alerts?.medium ?? 0} medium
      </p>
      {result.threat_label && (
        <p className="text-ink-muted">
          Threat label: <span className="font-medium text-ink-strong">{result.threat_label}</span>
        </p>
      )}
 
      <p className="truncate font-mono text-xs leading-4 text-ink-subtle" title={result.sha256}>
        SHA-256 {result.sha256}
      </p>
 
      {result.permalink && (
        <a
          href={result.permalink}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1 self-end font-semibold text-brand underline"
        >
          View Report <ExternalLink size={14} aria-hidden="true" />
        </a>
      )}
    </div>
  );
}
 
export default function HashSearch() {
  const [text, setText] = useState("");
  const [view, setView] = useState<View>({ state: "closed" });
  // Lets a new search cancel the one before it.
  const cancel = useRef<AbortController | null>(null);
 
  // Close the box with the Esc key.
  useEffect(() => {
    if (view.state === "closed") return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view.state]);
 
  // If the user leaves the page, stop any search that is still running.
  useEffect(() => () => cancel.current?.abort(), []);
 
  function close() {
    cancel.current?.abort();
    setView({ state: "closed" });
  }
 
  // Runs when the user presses Enter in the search bar.
  async function onSubmit(e: FormEvent) {
    e.preventDefault(); // stop the browser from reloading the page
    if (!text.trim()) return;
    // Check the shape here first, so we don't spend a VirusTotal request on a typo.
    if (!isHash(text)) {
      setView({
        state: "error",
        message: "Paste an MD5 (32), SHA-1 (40) or SHA-256 (64 characters) hash.",
      });
      return;
    }
 
    cancel.current?.abort();
    const controller = new AbortController();
    cancel.current = controller;
    setView({ state: "loading" });
    try {
      const result = await searchHash(text, controller.signal);
      setView({ state: "found", result });
    } catch (err) {
      if (controller.signal.aborted) return; // cancelled on purpose, so not an error
      setView({ state: "error", message: err instanceof Error ? err.message : "Search failed." });
    }
  }
 
  return (
    <div className="relative max-w-124 min-w-0 flex-1 px-6">
      <form onSubmit={onSubmit} role="search">
        <label className="flex items-center rounded-full bg-surface px-4 py-2 shadow-neu-inset focus-within:ring-2 focus-within:ring-brand/40">
          <Search size={18} className="shrink-0" aria-hidden="true" />
          <span className="sr-only">Search hash values</span>
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search hash values..."
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent py-px pl-2 text-sm text-ink outline-none placeholder:text-ink-muted/70"
          />
        </label>
      </form>
 
      {view.state !== "closed" && (
        <>
          {/* A see-through layer over the page: clicking it closes the box */}
          <div className="fixed inset-0 z-20" onClick={close} aria-hidden="true" />
          <div
            role="dialog"
            aria-label="Hash search result"
            aria-live="polite"
            className="absolute top-full right-6 left-6 z-30 mt-3 rounded-3xl bg-surface p-5 shadow-neu"
          >
            <div className="mb-3 flex items-center justify-between gap-4">
              <h2 className="text-base leading-6 font-semibold text-ink-strong">VirusTotal lookup</h2>
              <button
                type="button"
                onClick={close}
                aria-label="Close"
                className="cursor-pointer rounded-full p-1 text-ink-muted hover:text-ink-strong"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
 
            {view.state === "loading" && (
              <p className="flex items-center gap-2 text-sm leading-5 text-ink-muted">
                <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                Asking VirusTotal... this can take a few seconds if a scan is running.
              </p>
            )}
            {view.state === "error" && (
              <p className="text-sm leading-5 text-danger">{view.message}</p>
            )}
            {view.state === "found" && <ResultCard result={view.result} />}
          </div>
        </>
      )}
    </div>
  );
}