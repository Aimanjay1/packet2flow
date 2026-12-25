"use client";
 
import { useSyncExternalStore } from "react";
import type { AnalysisJob, Flag } from "./useAnalysis";
 
// One card in the notification panel.
export type AppNotification = {
  id: string; // the same id replaces the old card, so a "Processing" card can update itself
  kind: "processing" | "finished" | "alert" | "csv" | "error";
  title: string; // e.g. "Security Alert"
  message: string; // e.g. "agenttesla.pcap"
  detail?: string; // a smaller line under the message
  flag?: Flag; // "malicious" or "suspicious" for alerts, otherwise "clean"
  progress?: number; // 0 to 100, only for "processing"
  href?: string; // where "View report" goes
  time: number; // when it happened, in milliseconds since 1970 (Date.now())
  read: boolean;
};
 
// The browser keeps this list in localStorage, so it survives a page refresh
// and the charts page (opened in a new tab) sees the same list.
const KEY = "packet2flow-notifications";
const MAX = 30; // keep only the newest 30
const CHANGED = "packet2flow-notifications-changed";
 
let cachedRaw: string | null = null;
let cachedList: AppNotification[] = [];
const EMPTY: AppNotification[] = [];
 
function read(): AppNotification[] {
  const raw = localStorage.getItem(KEY);
  // React asks for the list very often. Only parse the JSON again if it changed,
  // otherwise React thinks the list is new every time and redraws forever.
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cachedList = raw ? (JSON.parse(raw) as AppNotification[]) : [];
    } catch {
      cachedList = [];
    }
  }
  return cachedList;
}
 
function save(list: AppNotification[]) {
  localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  window.dispatchEvent(new Event(CHANGED)); // tell this tab's bell to redraw
}
 
// Lets React redraw when the list changes, in this tab ("CHANGED") or another tab ("storage").
function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}
 
/** The current list, newest first. Any component that calls this redraws when it changes. */
export function useNotifications() {
  // The third function is for the server, which has no localStorage: it sees an empty list.
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
 
/** Add a card, or replace the card with the same id and move it to the top. */
export function pushNotification(n: Omit<AppNotification, "time" | "read">) {
  const others = read().filter((old) => old.id !== n.id);
  save([{ ...n, time: Date.now(), read: false }, ...others]);
}
 
export function dismissNotification(id: string) {
  save(read().filter((n) => n.id !== id));
}
 
export function markAllRead() {
  save(read().map((n) => ({ ...n, read: true })));
}
 
// ---------- Pop-ups outside the page ----------
 
/** Ask once if the site may show pop-ups. Must be called from a click, or browsers ignore it. */
export function askForPopups() {
  if ("Notification" in window && Notification.permission === "default") {
    void Notification.requestPermission();
  }
}
 
// Only pop up when the user is on another tab: if they are looking at the page, the bell is enough.
function popup(title: string, body: string) {
  if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
    new Notification(`Packet2Flow: ${title}`, { body, icon: "/favicon.ico" });
  }
}
 
// ---------- Turning job changes into notifications ----------
 
/**
 * Called every time the page gets a fresh copy of the job from the backend.
 * It compares the old copy with the new one and adds a card for anything that changed.
 */
export function notifyChanges(before: AnalysisJob | null, after: AnalysisJob) {
  const total = after.files.length;
  const label = total === 1 ? after.files[0].name : `${total} files`;
 
  // 1. Still scanning: one "Processing" card per job that updates itself.
  if (after.status === "running") {
    const finished = after.files.filter((f) => f.status === "done" || f.status === "error").length;
    const finishedBefore =
      before?.files.filter((f) => f.status === "done" || f.status === "error").length ?? -1;
    if (finished !== finishedBefore) {
      const next = after.files.find((f) => f.status === "scanning");
      pushNotification({
        id: `scan-${after.id}`,
        kind: "processing",
        title: "Processing",
        message: label,
        detail: next ? `Scanning ${next.name} (${finished} of ${total} done)` : `${finished} of ${total} done`,
        progress: Math.round((finished / total) * 100),
      });
    }
  }
 
  // 2. The scan just finished: replace the "Processing" card with the result.
  if (after.status === "done" && before?.status !== "done") {
    const failed = after.files.filter((f) => f.status === "error").length;
    const threat = after.overall === "malicious" || after.overall === "suspicious";
    const detail = threat
      ? `Flagged ${after.overall?.toUpperCase()} by VirusTotal.`
      : failed === total
        ? "The scan failed. Open the page to see why."
        : "No threats found. Convert to CSV to see the flows.";
    pushNotification({
      id: `scan-${after.id}`,
      kind: threat ? "alert" : failed === total ? "error" : "finished",
      title: threat ? "Security Alert" : failed === total ? "Scan failed" : "Analysis Finished",
      message: label,
      detail,
      flag: after.overall ?? undefined,
      href: `/flows/${after.id}`,
    });
    popup(threat ? "Security Alert" : "Analysis Finished", `${label}: ${detail}`);
  }
 
  // 3. CICFlowMeter just finished (or failed).
  const conv = after.conversion?.status;
  if (conv !== before?.conversion?.status) {
    if (conv === "done") {
      const flows = after.conversion?.summary?.flows;
      pushNotification({
        id: `csv-${after.id}`,
        kind: "csv",
        title: "CSV ready!",
        message: label,
        detail: flows == null ? "The flows are converted." : `${flows.toLocaleString()} flows converted. Charts are ready.`,
        href: `/flows/${after.id}`,
      });
      popup("CSV ready!", `${label} is converted.`);
    } else if (conv === "error") {
      pushNotification({
        id: `csv-${after.id}`,
        kind: "error",
        title: "Conversion failed",
        message: label,
        detail: after.conversion?.error ?? "CICFlowMeter stopped with an error.",
      });
    }
  }
}
 