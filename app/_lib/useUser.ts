"use client";
 
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";
 
// Password rule shared by Create Account and Settings.
// Supabase's own minimum is 6; you can raise it in Authentication > Providers > Email.
export const MIN_PASSWORD_LENGTH = 8;
 
// The extra details we keep on each account (Supabase calls this "user_metadata").
export type Profile = {
  username: string;
  avatarUrl: string | null;
};
 
export function profileOf(user: User | null): Profile {
  const meta = user?.user_metadata ?? {};
  return {
    // Fall back to the part of the email before the @ if no username was set.
    username: meta.username || user?.email?.split("@")[0] || "",
    avatarUrl: meta.avatar_url || null,
  };
}
 
// Tells any component who is signed in.
// loading is true for a moment while Supabase reads the saved session.
export function useUser() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
 
  useEffect(() => {
    // 1. Read the session saved in the browser.
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setLoading(false);
    });
 
    // 2. Listen for changes: sign in, sign out, username or picture updated.
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null);
        setLoading(false);
      },
    );
 
    // 3. Stop listening when the component goes away.
    return () => listener.subscription.unsubscribe();
  }, []);
 
  return { user, loading };
}
 
// Same as useUser, but sends visitors who are not signed in to /login.
// Use it on pages that only make sense for a signed-in user (profile, settings).
export function useRequireUser() {
  const router = useRouter();
  const { user, loading } = useUser();
 
  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);
 
  return { user, loading };
}