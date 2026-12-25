import Link from "next/link";
import { Search } from "lucide-react";
import NotificationBell from "./NotificationBell";
import UserMenu from "./UserMenu";
export default function Header() {
    return (
      <header className="sticky top-0 z-10 flex items-center justify-between gap-4 rounded-b-3xl bg-surface px-6 py-4 shadow-neu">
        <Link
          href="/"
          className="shrink-0 text-xl leading-7 font-semibold text-brand"
        >
          Packet2Flow
        </Link>
 
        {/* Search */}
        <div className="max-w-124 min-w-0 flex-1 px-6">
          <label className="flex items-center rounded-full bg-surface px-4 py-2 shadow-neu-inset focus-within:ring-2 focus-within:ring-brand/40">
            <Search size={18} className="shrink-0" aria-hidden="true" />
            <span className="sr-only">Search hash values</span>
            <input
              type="search"
              placeholder="Search hash values..."
              className="min-w-0 flex-1 bg-transparent py-px text-sm text-ink outline-none placeholder:text-ink-muted/70"
            />
          </label>
        </div>
 
        {/* Log In, or Settings + Profile + Log Out when signed in */}
        <UserMenu />
 
        {/* Notifications */}
        <div className="flex shrink-0 items-center gap-4">
          <NotificationBell />
        </div>
      </header>
    );
}