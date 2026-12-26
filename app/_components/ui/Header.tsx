import Link from "next/link";
import HashSearch from "./HashSearch";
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

      {/* Search a hash on VirusTotal */}
      <HashSearch />

      {/* Log In, or Settings + Profile + Log Out when signed in */}
      <UserMenu />

      {/* Notifications */}
      <div className="flex shrink-0 items-center gap-4">
        <NotificationBell />
      </div>
    </header>
  );
}
