import { useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import { Alert, Button, Chip, TextField } from '@mui/material';
import GolfCourseRounded from '@mui/icons-material/GolfCourseRounded';
import { HomeBanner, ModeTile, PHOTOS } from '../components/HomeBanner';
import { authMessage, useAuth } from '../hooks/useAuth';
import { joinPublic, joinWithCode, listMine, listPublic, type EventDoc } from '../scoreboard/events';
import { FORMATS } from '../scoreboard/scoring';

export const when = (d: Date) => d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function StatusChip({ e }: { e: EventDoc }) {
  if (e.status === 'live') return <Chip size="small" label="Live" color="error" variant="outlined" />;
  if (e.status === 'done') return <Chip size="small" label="Final" variant="outlined" />;
  return <Chip size="small" label="Upcoming" color="secondary" variant="outlined" />;
}

function EventRow({ e, action }: { e: EventDoc; action?: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <RouterLink to={'/t/' + e.id} className="min-w-0 flex-1 rounded focus-visible:outline-2 focus-visible:outline-gold">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold text-cream hover:underline">{e.name}</span>
          <StatusChip e={e} />
        </span>
        <span className="mt-0.5 block truncate text-sm text-gray-l">
          {[e.course.name, when(e.startsAt), FORMATS[e.format].label + (e.handicaps ? ', net' : ''), e.memberUids.length + ' of ' + e.maxPlayers + ' golfers'].join(' · ')}
        </span>
      </RouterLink>
      {action}
    </li>
  );
}

export default function TournamentsPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const uid = session!.uid;
  const [mine, setMine] = useState<EventDoc[] | null>(null);
  const [pub, setPub] = useState<EventDoc[] | null>(null);
  const [err, setErr] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');
  const codeRef = useRef<HTMLInputElement>(null);
  const focusCode = () => {
    codeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    codeRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    listMine(uid).then(setMine, (e) => setErr(authMessage(e)));
    listPublic().then(setPub, (e) => setErr(authMessage(e)));
  }, [uid]);

  async function join(fn: () => Promise<string>, key: string) {
    setBusy(key);
    setErr('');
    try {
      navigate('/t/' + (await fn()));
    } catch (e) {
      setErr(authMessage(e));
      setBusy('');
    }
  }

  const mineIds = new Set(mine?.map((e) => e.id));
  const open = (pub ?? []).filter((e) => !mineIds.has(e.id));
  const order = { live: 0, open: 1, done: 2 };
  const sorted = [...(mine ?? [])].sort((a, b) => order[a.status] - order[b.status]);
  const live = sorted.find((e) => e.status === 'live');
  const playing = live && (live.memberUids.includes(uid) || live.hostUid === uid);

  return (
    <section className="max-w-4xl">
      <h1 className="sr-only">Tournaments</h1>
      <HomeBanner onJoin={focusCode} />
      <nav aria-label="Ways to play" className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {live ? (
          <ModeTile to={'/t/' + live.id} photo={PHOTOS.dusk} kicker="Live now" title={live.name} sub={live.course.name} live />
        ) : (
          <ModeTile to="#public" photo={PHOTOS.dusk} kicker="Public" title="Find a round" sub="Join an open tournament" />
        )}
        {playing ? (
          <ModeTile to={'/t/' + live.id + '/card'} photo={PHOTOS.flag} kicker="Your card" title="Keep score" sub="One hole at a time" />
        ) : (
          <ModeTile to="/new" photo={PHOTOS.flag} kicker="Host" title="Set up a round" sub="Course, format, field" />
        )}
        <ModeTile to="/tv" photo={PHOTOS.green} kicker="Clubhouse" title="Show on a TV" sub="Enter a 5-letter code" />
        <ModeTile to="/help" photo={PHOTOS.links} kicker="How it works" title="Formats" sub="Skins, scramble, Ryder Cup" />
      </nav>
      {err && <Alert severity="error" variant="outlined" sx={{ mb: 3 }}>{err}</Alert>}

      <div className="card mb-5">
        <div className="card-hd"><h2>Yours</h2></div>
        {mine === null ? (
          <p className="px-4 py-6 text-gray-l">Loading…</p>
        ) : mine.length ? (
          <ul className="divide-y divide-line">{sorted.map((e) => <EventRow key={e.id} e={e} action={e.hostUid === uid && <Chip size="small" label="Host" variant="outlined" />} />)}</ul>
        ) : (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <GolfCourseRounded className="text-gold" fontSize="large" />
            <p className="font-semibold">No tournaments yet</p>
            <p className="max-w-sm text-sm text-gray-l">Host one at your course, join a public one below, or enter the code a host sent you.</p>
          </div>
        )}
      </div>

      <div className="grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="card scroll-mt-6" id="public">
          <div className="card-hd"><h2>Public tournaments</h2></div>
          {pub === null ? (
            <p className="px-4 py-6 text-gray-l">Loading…</p>
          ) : open.length ? (
            <ul className="divide-y divide-line">
              {open.map((e) => (
                <EventRow
                  key={e.id}
                  e={e}
                  action={
                    <Button size="small" variant="outlined" color="secondary" disabled={!!busy || e.memberUids.length >= e.maxPlayers} onClick={() => join(async () => (await joinPublic(e.id, uid), e.id), e.id)}>
                      {e.memberUids.length >= e.maxPlayers ? 'Full' : busy === e.id ? 'Joining…' : 'Join'}
                    </Button>
                  }
                />
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-sm text-gray-l">No public tournaments are taking golfers right now.</p>
          )}
        </div>
        <form
          className="card self-start"
          onSubmit={(ev) => {
            ev.preventDefault();
            join(() => joinWithCode(code, uid), 'code');
          }}
        >
          <div className="card-hd"><h2>Join with a code</h2></div>
          <div className="flex flex-col gap-3 p-4">
            <TextField label="Access code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABCD2345" inputRef={codeRef} slotProps={{ htmlInput: { maxLength: 9, autoCapitalize: 'characters', spellCheck: false } }} />
            <Button type="submit" variant="contained" disabled={code.trim().length < 8 || !!busy}>{busy === 'code' ? 'Joining…' : 'Join'}</Button>
          </div>
        </form>
      </div>
    </section>
  );
}
