import { User } from "lucide-react";
 
// Round profile picture. Shows a person icon when there is no picture yet.
export default function Avatar({
  url,
  size,
  alt = "",
}: {
  url: string | null;
  size: number;
  alt?: string;
}) {
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface text-ink-subtle shadow-neu"
      style={{ width: size, height: size }}
    >
      {url ? (
        // A plain <img> instead of next/image, so no extra image config is needed
        // for pictures stored on supabase.co.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={alt} className="size-full object-cover" />
      ) : (
        <User size={size * 0.45} aria-hidden="true" />
      )}
    </span>
  );
}