import { useState } from 'react';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

/** Round picture from a link, or initials if there's no link or it doesn't load. */
export function Avatar({ name, photo, size, border }: { name: string; photo?: string | null; size: number; border: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const show = photo && failed !== photo;
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-bg3 font-display text-gold"
      style={{ width: size, height: size, borderColor: border, fontSize: size * 0.4 }}
      aria-hidden="true"
    >
      {show ? (
        // no-referrer: Google profile photos refuse requests that carry a referrer.
        <img src={photo} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" onError={() => setFailed(photo)} />
      ) : (
        initials(name)
      )}
    </span>
  );
}
