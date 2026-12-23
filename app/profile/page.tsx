"use client";
 
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ArrowRight, AtSign, CalendarDays, History, IdCard, Pencil } from "lucide-react";
import Header from "../_components/ui/Header";
import Avatar from "../_components/ui/Avatar";
import TextField, { FormMessage } from "../_components/auth/TextField";
import { AVATAR_BUCKET, supabase } from "../_lib/supabase";
import { profileOf, useRequireUser } from "../_lib/useUser";
 
const MAX_PICTURE_BYTES = 2 * 1024 * 1024; // 2 MB
const PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp"];
 
// "22 Dec 2026, 11:03 PM" in the visitor's own time zone.
function formatDate(iso?: string | null) {
  if (!iso) return "Unknown";
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
 
// Figma frame 4095:207 "Packet2Flow - User Profile"
export default function ProfilePage() {
  const { user, loading } = useRequireUser();
  const saved = profileOf(user);
 
  // null = "not edited yet", so the box shows the saved username.
  const [edited, setEdited] = useState<string | null>(null);
  const [pictureFile, setPictureFile] = useState<File | null>(null); // chosen, not uploaded yet
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
 
  // Free the temporary preview URL when it is replaced or the page closes.
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);
 
  if (loading || !user) {
    return (
      <div className="flex flex-1 flex-col bg-surface text-ink">
        <Header />
        <p className="p-10 text-center text-sm text-ink-muted">Loading profile...</p>
      </div>
    );
  }
 
  const username = edited ?? saved.username;
  const changed = username.trim() !== saved.username || pictureFile !== null;
 
  function choosePicture(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // so picking the same file again still triggers onChange
    if (!file) return;
    setError(null);
    setSuccess(null);
 
    if (!PICTURE_TYPES.includes(file.type)) {
      setError("Please choose a PNG, JPG or WebP image.");
      return;
    }
    if (file.size > MAX_PICTURE_BYTES) {
      setError("The picture must be 2 MB or smaller.");
      return;
    }
    setPictureFile(file);
    setPreview(URL.createObjectURL(file)); // show it before it is uploaded
  }
 
  function discard() {
    setEdited(null);
    setPictureFile(null);
    setPreview(null);
    setError(null);
    setSuccess(null);
  }
 
  async function save() {
    if (!user) return;
    const name = username.trim();
    if (!name) {
      setError("Username cannot be empty.");
      return;
    }
    setBusy(true);
    setError(null);
    setSuccess(null);
 
    let avatarUrl = saved.avatarUrl;
 
    // 1. Upload the new picture (if one was chosen) into the user's own folder:
    //    avatars/<user id>/avatar. upsert: true replaces the old picture.
    if (pictureFile) {
      const path = `${user.id}/avatar`;
      const { error: uploadError } = await supabase.storage
        .from(AVATAR_BUCKET)
        .upload(path, pictureFile, {
          upsert: true,
          contentType: pictureFile.type,
        });
      if (uploadError) {
        setBusy(false);
        setError(`Picture upload failed: ${uploadError.message}`);
        return;
      }
      const { data } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
      // ?v=<time> makes the browser fetch the new picture instead of a cached old one.
      avatarUrl = `${data.publicUrl}?v=${Date.now()}`;
    }
 
    // 2. Save username and picture link on the account.
    //    The header updates by itself because useUser listens for "USER_UPDATED".
    const { error: updateError } = await supabase.auth.updateUser({
      data: { username: name, avatar_url: avatarUrl },
    });
    setBusy(false);
 
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setEdited(null);
    setPictureFile(null);
    setPreview(null);
    setSuccess("Profile saved.");
  }
 
  return (
    <div className="flex flex-1 flex-col bg-surface text-ink">
      <Header />
      <main className="mx-auto flex w-full max-w-3xl flex-col items-center gap-8 px-4 py-10">
        {/* Picture with the pencil button */}
        <div className="flex flex-col items-center gap-3">
          <div className="relative">
            <Avatar url={preview ?? saved.avatarUrl} size={128} alt="Profile picture" />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              aria-label="Change profile picture"
              className="absolute right-0 bottom-1 flex size-9 cursor-pointer items-center justify-center rounded-full bg-surface text-brand shadow-neu active:shadow-neu-inset"
            >
              <Pencil size={16} aria-hidden="true" />
            </button>
            <input
              ref={fileInput}
              type="file"
              accept={PICTURE_TYPES.join(",")}
              onChange={choosePicture}
              className="hidden"
            />
          </div>
          <h1 className="text-3xl leading-9 font-semibold text-ink-strong">
            {saved.username}
          </h1>
          {pictureFile && (
            <p className="text-xs text-ink-muted">New picture chosen. Press Save Changes to keep it.</p>
          )}
        </div>
 
        {/* Editable details */}
        <section className="grid w-full gap-6 sm:grid-cols-2">
          <div className="rounded-3xl bg-surface p-5 shadow-neu">
            <TextField
              label="USERNAME"
              icon={<IdCard size={18} />}
              maxLength={40}
              value={username}
              onChange={(e) => setEdited(e.target.value)}
            />
          </div>
          <div className="rounded-3xl bg-surface p-5 shadow-neu">
            {/* Email is shown but not editable here: changing it needs a confirmation email. */}
            <TextField
              label="EMAIL ADDRESS"
              icon={<AtSign size={18} />}
              value={user.email ?? ""}
              disabled
              readOnly
            />
          </div>
        </section>
 
        {/* Account facts straight from Supabase */}
        <section className="grid w-full gap-4 sm:grid-cols-2">
          <InfoTile icon={<History size={18} />} title="Last Login" text={formatDate(user.last_sign_in_at)} />
          <InfoTile icon={<CalendarDays size={18} />} title="Member Since" text={formatDate(user.created_at)} />
        </section>
 
        <div className="w-full">
          {error && <FormMessage kind="error">{error}</FormMessage>}
          {success && <FormMessage kind="success">{success}</FormMessage>}
        </div>
 
        <div className="flex w-full items-center justify-end gap-6">
          <button
            type="button"
            onClick={discard}
            disabled={!changed || busy}
            className="cursor-pointer text-base font-medium text-ink-strong disabled:cursor-default disabled:opacity-40"
          >
            Discard
          </button>
          <button
            type="button"
            onClick={save}
            disabled={!changed || busy}
            className="flex cursor-pointer items-center gap-2 rounded-2xl bg-surface px-6 py-3 text-base font-semibold text-brand shadow-neu active:shadow-neu-inset disabled:cursor-default disabled:opacity-40"
          >
            {busy ? "Saving..." : "Save Changes"}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
      </main>
    </div>
  );
}
 
function InfoTile({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 shadow-neu">
      <span className="text-brand" aria-hidden="true">{icon}</span>
      <div>
        <p className="text-sm font-semibold text-ink-strong">{title}</p>
        <p className="text-xs text-ink-muted">{text}</p>
      </div>
    </div>
  );
}