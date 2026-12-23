"use client";
 
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { ArrowRight, Lock, Mail, ShieldHalf } from "lucide-react";
import AuthCard from "../_components/auth/AuthCard";
import TextField, {
  FormMessage,
  PrimaryButton,
} from "../_components/auth/TextField";
import { supabase } from "../_lib/supabase";
 
// Figma frame 4029:1061 "Packet2Flow - Login"
export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
 
  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault(); // stop the browser reloading the page
    setError(null);
    setBusy(true);
 
    // Supabase checks the email and password for us. Passwords are never stored
    // in plain text: Supabase keeps only a bcrypt hash.
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
 
    setBusy(false);
    if (error) {
      setError(error.message); // e.g. "Invalid login credentials"
      return;
    }
    router.push("/"); // signed in: back to New Analysis
  }
 
  return (
    <AuthCard
      icon={<ShieldHalf size={24} />}
      title="Welcome Back"
      subtitle="Please enter your credentials to continue."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <TextField
          label="Email Address"
          icon={<Mail size={18} />}
          type="email"
          placeholder="name@company.com"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label="Password"
          icon={<Lock size={18} />}
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
 
        {error && <FormMessage kind="error">{error}</FormMessage>}
 
        <PrimaryButton type="submit" busy={busy}>
          {busy ? "Signing in..." : "Sign In"}
          <ArrowRight size={20} aria-hidden="true" />
        </PrimaryButton>
      </form>
 
      <p className="mt-6 text-center text-sm text-ink-muted">
        Don&apos;t have an account?{" "}
        <Link href="/register" className="font-medium text-brand hover:underline">
          Create an account
        </Link>
      </p>
    </AuthCard>
  );
}