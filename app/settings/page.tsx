"use client";
 
import { useState, type SubmitEvent } from "react";
import { KeyRound, Lock, LockKeyhole, UserCog } from "lucide-react";
import Header from "../_components/ui/Header";
import TextField, {
  FormMessage,
  PrimaryButton,
} from "../_components/auth/TextField";
import { supabase } from "../_lib/supabase";
import { MIN_PASSWORD_LENGTH, useRequireUser } from "../_lib/useUser";
 
// Figma frame 4095:57 "Packet2Flow - Settings" (Account Settings part only, for now)
export default function SettingsPage() {
  const { user, loading } = useRequireUser();
 
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
 
  async function changePassword(e: SubmitEvent) {
    e.preventDefault();
    if (!user?.email) return;
    setError(null);
    setSuccess(null);
 
    if (next.length < MIN_PASSWORD_LENGTH) {
      setError(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (next !== confirm) {
      setError("The new passwords do not match.");
      return;
    }
    if (next === current) {
      setError("The new password must be different from the current one.");
      return;
    }
 
    setBusy(true);
 
    // 1. Prove it's really the owner: sign in again with the CURRENT password.
    //    Without this, anyone at an unlocked computer could change the password.
    const { error: checkError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: current,
    });
    if (checkError) {
      setBusy(false);
      setError("Current password is wrong.");
      return;
    }
 
    // 2. Save the new password. Supabase hashes it before storing.
    const { error: updateError } = await supabase.auth.updateUser({
      password: next,
    });
    setBusy(false);
 
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setCurrent("");
    setNext("");
    setConfirm("");
    setSuccess("Password changed. Use the new password next time you sign in.");
  }
 
  return (
    <div className="flex flex-1 flex-col bg-surface text-ink">
      <Header />
      <main className="mx-auto w-full max-w-3xl px-4 py-10">
        <h1 className="mb-6 text-2xl leading-8 font-semibold text-brand">System Settings</h1>
 
        <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-ink-strong">
          <UserCog size={20} className="text-brand" aria-hidden="true" />
          Account Settings
        </h2>
 
        {loading || !user ? (
          <p className="text-sm text-ink-muted">Loading...</p>
        ) : (
          <section className="rounded-3xl bg-surface p-6 shadow-neu">
            <h3 className="flex items-center gap-2 text-base font-semibold text-ink-strong">
              <KeyRound size={18} aria-hidden="true" />
              Password Management
            </h3>
            <p className="mb-5 text-sm text-ink-muted">
              Change your security credentials to keep your packet analysis secure.
            </p>
 
            <form onSubmit={changePassword} className="flex flex-col gap-5">
              {/* Hidden email field so password managers know which account this is. */}
              <input type="email" autoComplete="username" value={user.email ?? ""} readOnly hidden />
              <TextField
                label="Current Password"
                icon={<Lock size={18} />}
                type="password"
                autoComplete="current-password"
                required
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
              />
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField
                  label="New Password"
                  icon={<LockKeyhole size={18} />}
                  type="password"
                  autoComplete="new-password"
                  required
                  value={next}
                  onChange={(e) => setNext(e.target.value)}
                />
                <TextField
                  label="Confirm New Password"
                  icon={<LockKeyhole size={18} />}
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </div>
 
              {error && <FormMessage kind="error">{error}</FormMessage>}
              {success && <FormMessage kind="success">{success}</FormMessage>}
 
              <PrimaryButton type="submit" busy={busy}>
                {busy ? "Saving..." : "Reset Password"}
              </PrimaryButton>
            </form>
          </section>
        )}
      </main>
    </div>
  );
}