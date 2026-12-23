import Link from "next/link";
import type { ReactNode } from "react";
 
// The page frame shared by Login and Create Account (Figma 4029:1061 and 4029:1141):
// a slim header with the logo, a centred card, and a footer.
export default function AuthCard({
  icon,
  title,
  subtitle,
  children,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col bg-surface text-ink">
      <header className="px-6 py-4 shadow-neu">
        <Link href="/" className="text-xl leading-7 font-semibold text-brand">
          Packet2Flow
        </Link>
      </header>
 
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-3xl bg-surface p-8 shadow-neu">
          <div className="mb-6 flex flex-col items-center gap-2 text-center">
            <div className="mb-2 flex size-14 items-center justify-center rounded-2xl bg-surface text-brand shadow-neu">
              {icon}
            </div>
            <h1 className="text-2xl leading-8 font-semibold text-ink-strong">
              {title}
            </h1>
            <p className="text-sm leading-5 text-ink-muted">{subtitle}</p>
          </div>
          {children}
        </div>
      </main>
 
      <footer className="flex flex-wrap items-end justify-between gap-4 border-t border-border px-8 py-6 text-xs text-ink-muted">
        <div>
          <p className="text-sm font-semibold text-ink-strong">Packet2Flow</p>
          <p>© 2026 Packet2Flow.</p>
        </div>
      </footer>
    </div>
  );
}