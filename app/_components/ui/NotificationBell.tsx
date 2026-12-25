"use client";
 
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Bell,
  CircleCheck,
  CircleX,
  FileSpreadsheet,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import {
  dismissNotification,
  markAllRead,
  useNotifications,
  type AppNotification,
} from "../../_lib/notifications";
 
// One look per kind of card: the coloured line on the left, the icon, and the title colour.
const LOOKS: Record<
  AppNotification["kind"],
  { accent: string; title: string; iconBg: string; Icon: typeof Bell }
> = {
  alert: { accent: "bg-danger", title: "text-danger", iconBg: "bg-danger-soft text-danger", Icon: TriangleAlert },
  error: { accent: "bg-danger", title: "text-danger", iconBg: "bg-danger-soft text-danger", Icon: CircleX },
  finished: { accent: "bg-accent", title: "text-accent", iconBg: "bg-accent-soft text-accent", Icon: CircleCheck },
  processing: { accent: "bg-brand", title: "text-brand", iconBg: "bg-brand-soft text-brand", Icon: RefreshCw },
  csv: { accent: "bg-success", title: "text-success-strong", iconBg: "bg-success/15 text-success-strong", Icon: FileSpreadsheet },
};
 
// 30 seconds ago -> "Just now", 5 minutes ago -> "5m ago", 2 hours ago -> "2h ago"
function timeAgo(time: number, now: number) {
  const minutes = Math.floor((now - time) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}
 
function NotificationCard({ n, now }: { n: AppNotification; now: number }) {
  const look = LOOKS[n.kind];
  return (
    <li
      className={`relative flex gap-4 overflow-hidden rounded-2xl p-4 pl-6 ${
        n.read ? "opacity-70" : "bg-surface shadow-neu"
      }`}
    >
      {/* The coloured line on the left. Read cards don't have it. */}
      {!n.read && <span className={`absolute inset-y-0 left-0 w-1 ${look.accent}`} aria-hidden="true" />}
      <span className={`flex size-8 shrink-0 items-center justify-center rounded-full ${look.iconBg}`}>
        <look.Icon size={16} aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm leading-5">
        <div className="flex items-start justify-between gap-3">
          <p className={`font-semibold ${n.read ? "text-ink-muted" : look.title}`}>{n.title}</p>
          <span className="shrink-0 text-xs leading-4 text-ink-muted">{timeAgo(n.time, now)}</span>
        </div>
        <p className="truncate text-ink-strong" title={n.message}>{n.message}</p>
        {n.detail && <p className="text-xs leading-4 text-ink-muted">{n.detail}</p>}
 
        {/* The progress bar, only while a scan is running */}
        {n.kind === "processing" && n.progress != null && (
          <div className="mt-1 flex items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-sunken">
              <div className="h-full rounded-full bg-brand" style={{ width: `${n.progress}%` }} />
            </div>
            <span className="text-xs leading-4 text-ink-muted">{n.progress}%</span>
          </div>
        )}
 
        {/* Buttons: a red "Review report" for alerts, a plain link for the rest */}
        {(n.href || n.kind !== "processing") && (
          <div className="mt-1 flex items-center gap-4 text-xs leading-4 font-semibold">
            {n.href && n.kind === "alert" && (
              <Link href={n.href} target="_blank" className="rounded-lg bg-danger px-3 py-1.5 text-white">
                Review report
              </Link>
            )}
            {n.href && n.kind !== "alert" && (
              <Link href={n.href} target="_blank" className="flex items-center gap-1 text-accent">
                View report <ArrowRight size={12} aria-hidden="true" />
              </Link>
            )}
            {n.kind !== "processing" && (
              <button
                type="button"
                onClick={() => dismissNotification(n.id)}
                className="cursor-pointer text-ink-muted hover:text-ink-strong"
              >
                Dismiss
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
 
// The panel that opens under the bell. It is only on the page while it is open.
function NotificationPanel({ onClose }: { onClose: () => void }) {
  const list = useNotifications();
  // "now" for the "5m ago" labels, updated every 30 seconds while the panel is open.
  const [now, setNow] = useState(() => Date.now());
 
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    // Close with the Esc key too.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
 
  return (
    <>
      {/* A see-through layer over the whole page: clicking it closes the panel */}
      <div className="fixed inset-0 z-20 bg-ink-strong/20" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-label="Notifications"
        className="absolute top-full right-0 z-30 mt-3 flex max-h-[70vh] w-[min(32rem,calc(100vw-2rem))] flex-col rounded-3xl bg-surface shadow-neu"
      >
        <div className="flex items-center justify-between gap-4 px-6 pt-5 pb-3">
          <h2 className="flex items-center gap-2 text-lg leading-7 font-semibold text-ink-strong">
            <Bell size={18} className="text-brand" fill="currentColor" aria-hidden="true" />
            Notifications
          </h2>
          <span className="text-xs leading-4 text-ink-muted">Click outside to close</span>
        </div>
 
        <ul className="flex flex-1 flex-col gap-3 overflow-y-auto px-6 py-3">
          {list.length === 0 && (
            <li className="py-8 text-center text-sm leading-5 text-ink-muted">
              No notifications yet. Start an analysis and its progress shows up here.
            </li>
          )}
          {list.map((n) => (
            <NotificationCard key={n.id} n={n} now={now} />
          ))}
        </ul>
 
        <button
          type="button"
          onClick={markAllRead}
          disabled={list.every((n) => n.read)}
          className="cursor-pointer rounded-b-3xl border-t border-border py-3 text-sm leading-5 font-medium text-ink hover:text-brand disabled:cursor-default disabled:text-ink-subtle"
        >
          Mark all as read
        </button>
      </div>
    </>
  );
}
 
export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const unread = useNotifications().filter((n) => !n.read).length;
 
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={unread ? `Notifications (${unread} unread)` : "Notifications"}
        className="relative flex cursor-pointer items-center justify-center rounded-full bg-surface p-2 shadow-neu active:shadow-neu-inset"
      >
        <Bell size={20} aria-hidden="true" />
        {/* The red dot, only when something is unread */}
        {unread > 0 && (
          <span className="absolute top-1 right-1 size-2.5 rounded-full bg-danger ring-2 ring-surface" />
        )}
      </button>
      {open && <NotificationPanel onClose={() => setOpen(false)} />}
    </div>
  );
}
 