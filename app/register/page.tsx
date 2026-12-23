"use client";
 
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { ArrowRight, Lock, LockKeyhole, Mail, Network, User } from "lucide-react";
import AuthCard from "../_components/auth/AuthCard";
import TextField, {
  FormMessage,
  PrimaryButton,
} from "../_components/auth/TextField";
import { supabase } from "../_lib/supabase";
import { MIN_PASSWORD_LENGTH } from "../_lib/useUser";
 
// Figma frame 4029:1141 "Packet2Flow - Create Account"
export default function RegisterPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
 
  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
 
    // Checks done in the browser first, so the user gets a quick answer.
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
 
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        // Extra details saved on the account (user_metadata).
        data: { username: username.trim() },
        // Where the "confirm your email" link sends the user back to.
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });
    setBusy(false);
 
    if (error) {
      setError(error.message); // e.g. "User already registered"
      return;
    }
 
    if (data.session) {
      // "Confirm email" is OFF in Supabase: the user is signed in straight away.
      router.push("/");
    } else {
      // "Confirm email" is ON: Supabase sent a link, nothing more to do here.
      setInfo("Account created. Check your email for the confirmation link, then sign in.");
    }
  }
 
  return (
    <AuthCard
      icon={<Network size={24} />}
      title="Create Account"
      subtitle="Start securing your data flows today."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <TextField
          label="Username"
          icon={<User size={18} />}
          placeholder="John Doe"
          autoComplete="username"
          required
          maxLength={40}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <TextField
          label="Email Address"
          icon={<Mail size={18} />}
          type="email"
          placeholder="john@packet2flow.com"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Password"
            icon={<Lock size={18} />}
            type="password"
            placeholder="••••••••"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <TextField
            label="Confirm Password"
            icon={<LockKeyhole size={18} />}
            type="password"
            placeholder="••••••••"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
 
        {error && <FormMessage kind="error">{error}</FormMessage>}
        {info && <FormMessage kind="success">{info}</FormMessage>}
 
        <PrimaryButton type="submit" busy={busy}>
          {busy ? "Creating account..." : "Register"}
          <ArrowRight size={20} aria-hidden="true" />
        </PrimaryButton>
      </form>
 
      <p className="mt-6 border-t border-border pt-4 text-center text-sm">
        <Link href="/login" className="text-ink-muted underline hover:text-brand">
          Sign in to existing account
        </Link>
      </p>
    </AuthCard>
  );
}