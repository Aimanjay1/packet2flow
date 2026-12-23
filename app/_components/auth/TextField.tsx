"use client";
 
import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
 
// A labelled input with an icon on the left, in the "pressed in" neumorphic style.
// For type="password" it adds the eye button that shows or hides the password.
export default function TextField({
  label,
  icon,
  type = "text",
  ...inputProps
}: {
  label: string;
  icon: ReactNode;
} & InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
 
  return (
    <label className="flex flex-col gap-2 text-sm leading-5 font-medium text-ink-strong">
      {label}
      <span className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 shadow-neu-inset focus-within:ring-2 focus-within:ring-brand/40">
        <span className="shrink-0 text-ink-subtle" aria-hidden="true">
          {icon}
        </span>
        <input
          {...inputProps}
          type={isPassword && show ? "text" : type}
          className="min-w-0 flex-1 bg-transparent text-sm font-normal text-ink outline-none placeholder:text-ink-subtle disabled:cursor-not-allowed disabled:text-ink-muted"
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            className="shrink-0 cursor-pointer text-ink-subtle hover:text-ink"
          >
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </span>
    </label>
  );
}
 
// Red or green line under a form, for errors and success messages.
export function FormMessage({
  kind,
  children,
}: {
  kind: "error" | "success";
  children: ReactNode;
}) {
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={`rounded-xl px-3 py-2 text-sm ${
        kind === "error"
          ? "bg-danger-soft text-danger-strong"
          : "bg-success/15 text-success-strong"
      }`}
    >
      {children}
    </p>
  );
}
 
// The big raised button used for Sign In, Register, Save Changes...
export function PrimaryButton({
  children,
  busy,
  ...props
}: { busy?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      disabled={busy || props.disabled}
      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-surface px-6 py-4 text-base leading-6 font-semibold text-brand shadow-neu transition-shadow active:shadow-neu-inset disabled:cursor-wait disabled:opacity-60"
    >
      {children}
    </button>
  );
}
