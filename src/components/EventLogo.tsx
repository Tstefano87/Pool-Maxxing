import { useState } from 'react';
import { GolfCourseRounded } from '@mui/icons-material';
import { useTournament } from '../hooks/useTournaments';

/** Tournament logo on a white 3:2 tile (logos are drawn for light paper; many are wide), or a flag icon if none loads. */
export function EventLogo({ eventId, size = 40 }: { eventId: string; size?: number }) {
  const logo = useTournament(eventId)?.logo;
  const [failed, setFailed] = useState(false);
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-white"
      style={{ width: size * 1.5, height: size, padding: size / 12 }}
      aria-hidden="true"
    >
      {logo && !failed ? (
        <img src={logo} alt="" className="h-full w-full object-contain" referrerPolicy="no-referrer" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <GolfCourseRounded sx={{ fontSize: size * 0.55, color: '#7b7b7b' }} />
      )}
    </span>
  );
}
