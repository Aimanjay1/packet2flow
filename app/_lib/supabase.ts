"use client";
 
import { createClient } from "@supabase/supabase-js";
 
// One Supabase client for the whole site.
// Both values come from .env.local (on your PC) or Vercel's Environment Variables.
// The publishable key is SAFE to show in the browser: what it can do is limited
// by the rules (policies) you set in the Supabase dashboard.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 
if (!url || !key) {
  throw new Error(
    "NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is missing. Add them to .env.local and restart npm run dev.",
  );
}
 
// The client keeps the signed-in session in the browser's localStorage,
// so a user stays logged in after a refresh.
export const supabase = createClient(url, key);
 
// Name of the Storage bucket that holds profile pictures.
export const AVATAR_BUCKET = "avatars";
 
