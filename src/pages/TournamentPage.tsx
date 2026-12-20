import { useState } from 'react';
import { NavLink, useNavigate, useParams } from 'react-router';
import { Alert, Button } from '@mui/material';
import TvRounded from '@mui/icons-material/TvRounded';
import { PageHeader } from '../components/AppShell';
import { Loading } from '../components/guards';
import { authMessage, useAuth } from '../hooks/useAuth';
import { joinPublic, leaveEvent } from '../scoreboard/events';
import { useEvent, useProfiles } from '../scoreboard/hooks';
import { Leaderboard } from '../scoreboard/Leaderboard';
import { Manage } from '../scoreboard/Manage';
import { ScoreEntry, scorableUids } from '../scoreboard/ScoreEntry';
import { FORMATS } from '../scoreboard/scoring';
import { TvCode } from '../scoreboard/TvCode';
import { StatusChip, when } from './TournamentsPage';

export default function TournamentPage() {
  const { id, tab } = useParams();
  const navigate = useNavigate();
  const { session } = useAuth();
  const me = session!.uid;
  const { event: e, cards } = useEvent(id);
  const names = useProfiles(e ? [...e.memberUids, e.hostUid] : []);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  if (e === undefined) return <Loading label="Loading the tournament…" />;
  if (!e)
    return (
      <section className="mx-auto max-w-lg py-16 text-center">
        <h1 className="font-display text-4xl text-gold">Tournament not found</h1>
        <p className="mt-2 text-gray-l">It may have been deleted, or it's private: ask the host for its access code and enter it on the Tournaments page.</p>
        <Button component={NavLink} to="/" variant="contained" sx={{ mt: 3 }}>Tournaments</Button>
      </section>
    );

  const isHost = me === e.hostUid;
  const member = e.memberUids.includes(me);
  const canScore = scorableUids(e, me).length > 0;
  const view = tab === 'manage' && isHost ? 'manage' : tab === 'card' && canScore ? 'card' : 'board';
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
    } catch (x) {
      setErr(authMessage(x));
    }
    setBusy(false);
  };

  const tabs = [
    { to: '/t/' + e.id, label: 'Leaderboard', show: true },
    { to: '/t/' + e.id + '/card', label: isHost && !member ? 'Scorecards' : 'Scorecard', show: canScore },
    { to: '/t/' + e.id + '/manage', label: 'Manage', show: isHost },
  ].filter((t) => t.show);

  const join =
    !member && e.status !== 'done' ? (
      <Button variant="contained" disabled={busy || e.memberUids.length >= e.maxPlayers} onClick={() => act(() => joinPublic(e.id, me))}>
        {e.memberUids.length >= e.maxPlayers ? 'Full' : 'Join as a golfer'}
      </Button>
    ) : member && !isHost && e.status === 'open' ? (
      <Button color="inherit" disabled={busy} onClick={() => act(() => leaveEvent(e.id, me))}>Leave</Button>
    ) : null;

  const myGroup = e.groups.find((g) => g.uids.includes(me));

  return (
    <section>
      <PageHeader
        eyebrow={e.course.name + (e.course.tee ? ' · ' + e.course.tee + ' tees' : '')}
        title={e.name}
        sub={[when(e.startsAt), FORMATS[e.format].label + (e.handicaps ? ', net' : ', gross'), e.memberUids.length + ' of ' + e.maxPlayers + ' golfers', 'hosted by ' + names.name(e.hostUid)].join(' · ')}
        action={
          <span className="flex flex-wrap items-center gap-3">
            <StatusChip e={e} />
            <Button
              color="inherit" startIcon={<TvRounded />}
              onClick={() => {
                // Full screen needs the click itself; the board then takes over this tab until Esc.
                document.documentElement.requestFullscreen?.().catch(() => {});
                navigate('/t/' + e.id + '/tv', { state: { exitTo: '/t/' + e.id } });
              }}
            >
              Scoreboard mode
            </Button>
            <TvCode e={e} isHost={isHost} />
            {join}
          </span>
        }
      />
      {err && <Alert severity="error" variant="outlined" sx={{ mb: 3 }}>{err}</Alert>}
      {myGroup && (
        <p className="mb-4 text-sm text-gray-l">
          You're in {myGroup.name}{myGroup.teeTime && ', teeing off ' + myGroup.teeTime} with {myGroup.uids.filter((u) => u !== me).map(names.name).join(', ') || 'nobody else yet'}.
          {myGroup.scorerUid === me && myGroup.uids.length > 1 && e.format !== 'scramble' && ' You keep the group’s card.'}
        </p>
      )}

      {tabs.length > 1 && (
        <nav aria-label="Tournament" className="mb-5 flex gap-1 border-b border-line">
          {tabs.map((t) => (
            <NavLink key={t.to} to={t.to} end className={({ isActive }) => '-mb-px border-b-2 px-4 py-2 text-sm font-semibold transition-colors ' + (isActive ? 'border-gold text-cream' : 'border-transparent text-gray-l hover:text-cream')}>
              {t.label}
            </NavLink>
          ))}
        </nav>
      )}

      {view === 'board' && <Leaderboard e={e} cards={cards} names={names} me={me} />}
      {view === 'card' && <ScoreEntry e={e} cards={cards} me={me} name={names.name} />}
      {view === 'manage' && <Manage key={e.id} e={e} cards={cards} name={names.name} me={me} />}
    </section>
  );
}
