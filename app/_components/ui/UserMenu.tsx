"use client";
 
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogIn, LogOut, Settings } from "lucide-react";
import Avatar from "./Avatar";
import { supabase } from "../../_lib/supabase";
import { profileOf, useUser } from "../../_lib/useUser";
 
// Right side of the header. Signed out: a "Log In" button.
// Signed in: Settings, the user's picture (links to Profile) and Log Out.
export default function UserMenu() {
  const router = useRouter();
  const { user, loading } = useUser();
 
  // While Supabase reads the saved session, show an empty space of the same
  // size so the header doesn't jump.
  if (loading) return <div className="h-10 w-46.5" aria-hidden="true" />;
 
  if (!user) {
    return (
      <Link
        href="/login"
        className="flex w-46.5 shrink-0 items-center justify-center gap-2 rounded-2xl bg-surface px-6 py-4 text-base leading-6 font-semibold text-brand shadow-neu transition-shadow active:shadow-neu-inset"
      >
        Log In
        <LogIn size={20} aria-hidden="true" />
      </Link>
    );
  }
 
  const { username, avatarUrl } = profileOf(user);
 
  async function logOut() {
    await supabase.auth.signOut();
    router.push("/login");
  }
 
  return (
    <div className="flex shrink-0 items-center gap-4">
      <Link
        href="/settings"
        aria-label="Settings"
        className="flex items-center justify-center rounded-full bg-surface p-2 shadow-neu active:shadow-neu-inset"
      >
        <Settings size={20} aria-hidden="true" />
      </Link>
      <Link
        href="/profile"
        aria-label="Profile"
        title={username}
        className="flex items-center gap-2 rounded-full active:shadow-neu-inset"
      >
        <Avatar url={avatarUrl} size={36} alt="" />
        <span className="hidden max-w-32 truncate text-sm font-medium text-ink-strong md:inline">
          {username}
        </span>
      </Link>
      <button
        type="button"
        onClick={logOut}
        aria-label="Log out"
        className="flex cursor-pointer items-center justify-center rounded-full bg-surface p-2 shadow-neu active:shadow-neu-inset"
      >
        <LogOut size={20} aria-hidden="true" />
      </button>
    </div>
  );
}