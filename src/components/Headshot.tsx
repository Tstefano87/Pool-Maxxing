import { useState } from 'react';
import type { PlayerInfo } from '../domain/espn';

/** ESPN headshot with the golfer's flag in the corner; nothing until ESPN has the field. */
export function Headshot({ info }: { info?: PlayerInfo }) {
  const [failed, setFailed] = useState(false);
  if (!info?.headshot || failed) return null;
  return (
    <span className="relative mr-2 inline-block h-7 w-7 shrink-0 align-middle">
      <img src={info.headshot} alt="" loading="lazy" onError={() => setFailed(true)} className="h-7 w-7 rounded-full border border-line bg-bg3 object-cover" />
      {info.flag && <img src={info.flag} alt={info.country ?? ''} title={info.country} loading="lazy" className="absolute -right-1 -bottom-0.5 h-2.5 w-3.5 rounded-[2px] object-cover" />}
    </span>
  );
}
