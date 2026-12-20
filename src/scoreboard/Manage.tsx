import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, Switch, TextField, Tooltip } from '@mui/material';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import PersonRemoveRounded from '@mui/icons-material/PersonRemoveRounded';
import { authMessage } from '../hooks/useAuth';
import { CourseEditor, courseProblem } from './CourseEditor';
import { deleteEvent, MAX_PLAYERS, removeGolfer, startRound, updateEvent, type EventDoc, type Status } from './events';
import { FormatOptions, RyderSetup } from './FormatSetup';
import { newRyder } from './formats';
import { FORMATS, TEAM_FORMATS, type Card, type Course, type Format, type Group } from './scoring';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="card">
      <div className="card-hd"><h2>{title}</h2></div>
      <div className="flex flex-col gap-4 p-4">{children}</div>
    </div>
  );
}

const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

/** Groups in join order: n golfers each, the first golfer keeping the card. */
export function autoGroups(uids: string[], size: number): Group[] {
  const out: Group[] = [];
  for (let i = 0; i < uids.length; i += size) {
    const g = uids.slice(i, i + size);
    out.push({ id: 'g' + (out.length + 1), name: 'Group ' + (out.length + 1), teeTime: '', uids: g, scorerUid: g[0] });
  }
  return out;
}

function Groups({ e, name, run }: { e: EventDoc; name: (u: string) => string; run: (fn: () => Promise<unknown>, msg: string) => void }) {
  const [groups, setGroups] = useState<Group[]>(e.groups);
  const [size, setSize] = useState(e.format === 'match' ? 2 : 4);
  const teams = TEAM_FORMATS.includes(e.format);
  const scorer = e.format !== 'scramble';
  const dirty = JSON.stringify(groups) !== JSON.stringify(e.groups);
  const groupOf = (u: string) => groups.find((g) => g.uids.includes(u))?.id ?? '';
  const move = (u: string, to: string) =>
    setGroups((gs) =>
      gs.map((g) => {
        const uids = g.id === to ? [...g.uids.filter((x) => x !== u), u] : g.uids.filter((x) => x !== u);
        return { ...g, uids, scorerUid: uids.includes(g.scorerUid) ? g.scorerUid : uids[0] ?? '' };
      }),
    );
  const patch = (id: string, p: Partial<Group>) => setGroups((gs) => gs.map((g) => (g.id === id ? { ...g, ...p } : g)));
  const unplaced = e.memberUids.filter((u) => !groupOf(u));

  return (
    <Section title={teams ? 'Teams' : 'Groups and scorers'}>
      <p className="text-sm text-gray-l">
        {teams && 'Each group is a team. '}
        {scorer ? "Each group's scorer can enter scores for everyone in the group; golfers can still keep their own." : 'Everyone in a team can enter the team’s scores.'}
        {e.format === 'match' && ' In match play the 1st golfer in a group plays the 2nd, and the 3rd plays the 4th.'}
        {teams && e.opts.h2h && ' Head to head, the 1st team plays the 2nd and the 3rd plays the 4th.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <TextField select size="small" label="Per group" value={size} onChange={(x) => setSize(Number(x.target.value))} sx={{ width: 120 }}>
          {[1, 2, 3, 4, 5].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
        </TextField>
        <Button variant="outlined" color="secondary" disabled={!e.memberUids.length} onClick={() => setGroups(autoGroups(e.memberUids, size))}>Make {teams ? 'teams' : 'groups'} in join order</Button>
        <Button color="inherit" onClick={() => setGroups((gs) => [...gs, { id: 'g' + Date.now().toString(36), name: (teams ? 'Team ' : 'Group ') + (gs.length + 1), teeTime: '', uids: [], scorerUid: '' }])}>Add a {teams ? 'team' : 'group'}</Button>
      </div>
      {groups.map((g) => (
        <div key={g.id} className="rounded-lg border border-line">
          <div className={'grid gap-3 border-b border-line bg-bg3 p-3 ' + (scorer ? 'sm:grid-cols-[1fr_8rem_1fr_auto]' : 'sm:grid-cols-[1fr_8rem_auto]')}>
            <TextField size="small" label="Name" value={g.name} onChange={(x) => patch(g.id, { name: x.target.value.slice(0, 40) })} />
            <TextField size="small" label="Tee time" value={g.teeTime} placeholder="8:10" onChange={(x) => patch(g.id, { teeTime: x.target.value.slice(0, 10) })} />
            {scorer && (
              <TextField select size="small" label="Scorer" value={g.uids.includes(g.scorerUid) ? g.scorerUid : ''} onChange={(x) => patch(g.id, { scorerUid: x.target.value })}>
                {g.uids.map((u) => <MenuItem key={u} value={u}>{name(u)}</MenuItem>)}
              </TextField>
            )}
            <Button size="small" color="inherit" onClick={() => setGroups((gs) => gs.filter((x) => x.id !== g.id))}>Remove</Button>
          </div>
          <ol className="divide-y divide-line">
            {g.uids.map((u, i) => (
              <li key={u} className="flex items-center gap-3 px-3 py-1.5 text-sm">
                <span className="w-5 text-right text-gray-l tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{name(u)}</span>
                <TextField select size="small" value={g.id} onChange={(x) => move(u, x.target.value)} fullWidth={false} sx={{ width: 140 }} slotProps={{ htmlInput: { 'aria-label': 'Group for ' + name(u) } }}>
                  {groups.map((o) => <MenuItem key={o.id} value={o.id}>{o.name}</MenuItem>)}
                  <MenuItem value="">No group</MenuItem>
                </TextField>
              </li>
            ))}
            {!g.uids.length && <li className="px-3 py-2 text-sm text-gray-l">Empty</li>}
          </ol>
        </div>
      ))}
      {unplaced.length > 0 && groups.length > 0 && (
        <div className="rounded-lg border border-dashed border-line p-3 text-sm">
          <p className="mb-2 text-gray-l">Not in a group</p>
          <ul className="flex flex-col gap-1.5">
            {unplaced.map((u) => (
              <li key={u} className="flex items-center gap-3">
                <span className="min-w-0 flex-1 truncate">{name(u)}</span>
                <TextField select size="small" value="" onChange={(x) => move(u, x.target.value)} fullWidth={false} sx={{ width: 140 }} slotProps={{ htmlInput: { 'aria-label': 'Group for ' + name(u) } }}>
                  {groups.map((o) => <MenuItem key={o.id} value={o.id}>{o.name}</MenuItem>)}
                </TextField>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex justify-end gap-2">
        {dirty && <Button color="inherit" onClick={() => setGroups(e.groups)}>Undo changes</Button>}
        <Button variant="contained" disabled={!dirty} onClick={() => run(() => updateEvent(e, { groups: groups.filter((g) => g.uids.length || g.name) }), teams ? 'Teams saved.' : 'Groups saved.')}>Save {teams ? 'teams' : 'groups'}</Button>
      </div>
    </Section>
  );
}

export function Manage({ e, cards, name, me }: { e: EventDoc; cards: Record<string, Card>; name: (u: string) => string; me: string }) {
  const navigate = useNavigate();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirm, setConfirm] = useState<null | 'delete' | Status>(null);
  const [s, setS] = useState({ name: e.name, start: localInput(e.startsAt), max: String(e.maxPlayers), format: e.format, handicaps: e.handicaps, opts: e.opts });
  const [course, setCourse] = useState<Course | null>(e.course);
  const scored = Object.values(cards).some((c) => c.strokes.some(Boolean));

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
    } catch (x) {
      setMsg({ ok: false, text: authMessage(x) });
    }
  };

  const max = Number(s.max);
  const holesChanged = !!course && course.par.length !== e.course.par.length;
  const problem =
    !s.name.trim() ? 'Name the tournament.'
      : !(Number.isInteger(max) && max >= Math.max(2, e.memberUids.length) && max <= MAX_PLAYERS) ? 'Golfers: between ' + Math.max(2, e.memberUids.length) + ' and ' + MAX_PLAYERS + '.'
        : s.format === 'skins' && max > 4 ? 'Skins is for up to 4 golfers.'
        : courseProblem(course) || (holesChanged && scored ? 'Scores are already in, so the course must keep ' + e.course.par.length + ' holes.' : '');
  const invite = window.location.origin + '/t/' + e.id;
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => setMsg({ ok: true, text: 'Copied.' }), () => setMsg({ ok: false, text: 'Copy failed; select the text instead.' }));

  const STATUS: Record<Status, { next: Status; label: string; body: string }[]> = {
    open: [{ next: 'live', label: 'Start the round', body: 'Golfers and scorers can enter scores, and the leaderboard goes live. Golfers can no longer leave. Each golfer’s handicap index comes from their profile, unless their card already has one.' }],
    live: [{ next: 'done', label: 'Make it final', body: 'Scores lock for everyone but you, and the leaderboard shows as final.' }],
    done: [{ next: 'live', label: 'Reopen scoring', body: 'Golfers and scorers can change scores again.' }],
  };
  const step = STATUS[e.status][0];

  return (
    <div className="flex flex-col gap-5">
      {msg && <Alert severity={msg.ok ? 'success' : 'error'} variant="outlined" onClose={() => setMsg(null)}>{msg.text}</Alert>}

      <Section title="Invite and run the round">
        {e.visibility === 'private' ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-gray-l">Access code</span>
            <span className="rounded-md bg-bg3 px-3 py-1.5 font-mono text-xl tracking-widest text-cream">{e.accessCode}</span>
            <Tooltip title="Copy an invite"><IconButton onClick={() => copy('Join ' + e.name + ' on Pool Maxxing: ' + invite + ' with code ' + e.accessCode)}><ContentCopyRounded fontSize="small" /></IconButton></Tooltip>
            <span className="w-full text-sm text-gray-l">Golfers enter the code on the Tournaments page. Only golfers in the tournament see its leaderboard.</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <span className="min-w-0 truncate text-gray-l">{invite}</span>
            <Button size="small" startIcon={<ContentCopyRounded />} onClick={() => copy(invite)}>Copy link</Button>
            <span className="w-full text-sm text-gray-l">Public: every signed-in golfer can find it, join and follow the leaderboard.</span>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <p className="min-w-0 flex-1 text-sm text-gray-l">{step.body}</p>
          <Button variant="contained" onClick={() => setConfirm(step.next)}>{step.label}</Button>
        </div>
      </Section>

      <Section title={'Golfers · ' + e.memberUids.length + ' of ' + e.maxPlayers}>
        {e.memberUids.length ? (
          <ul className="divide-y divide-line">
            {e.memberUids.map((u) => (
              <li key={u} className="flex items-center gap-3 py-1.5">
                <span className="min-w-0 flex-1 truncate">{name(u)}{u === e.hostUid && <span className="ml-2 text-xs text-gray-l">host</span>}</span>
                <Tooltip title="Remove from the tournament">
                  <IconButton size="small" aria-label={'Remove ' + name(u)} onClick={() => run(() => removeGolfer(e, u), 'Removed ' + name(u) + '.')}>
                    <PersonRemoveRounded fontSize="small" />
                  </IconButton>
                </Tooltip>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-l">Nobody has joined yet. Share the {e.visibility === 'private' ? 'code' : 'link'} above.</p>
        )}
      </Section>

      {e.format === 'ryder' && e.ryder ? (
        <Section title="Ryder Cup teams and matches">
          <RyderSetup key={JSON.stringify(e.ryder)} e={e} name={name} run={run} />
        </Section>
      ) : (
        <Groups key={JSON.stringify(e.groups)} e={e} name={name} run={run} />
      )}

      <Section title="Settings">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Name" value={s.name} onChange={(x) => setS({ ...s, name: x.target.value.slice(0, 80) })} />
          <TextField label="Tee off" type="datetime-local" value={s.start} onChange={(x) => setS({ ...s, start: x.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField label="Golfers" type="number" value={s.max} onChange={(x) => setS({ ...s, max: x.target.value })} />
          <TextField select label="Format" value={s.format} onChange={(x) => setS({ ...s, format: x.target.value as Format })}>
            {(Object.keys(FORMATS) as Format[]).map((k) => <MenuItem key={k} value={k}>{FORMATS[k].label}</MenuItem>)}
          </TextField>
        </div>
        <FormatOptions format={s.format} opts={s.opts} onChange={(opts) => setS({ ...s, opts })} />
        <FormControlLabel control={<Switch checked={s.handicaps} onChange={(x) => setS({ ...s, handicaps: x.target.checked })} color="secondary" />} label="Use handicaps (net scoring)" />
        <CourseEditor value={course} onChange={setCourse} />
        <div className="flex flex-wrap items-center justify-end gap-3">
          {problem && <span className="mr-auto text-sm text-red-l">{problem}</span>}
          <Button
            variant="contained" disabled={!!problem}
            onClick={() => run(() => updateEvent(e, { name: s.name.trim(), startsAt: new Date(s.start), maxPlayers: max, format: s.format, handicaps: s.handicaps, opts: s.opts, course: course!, ...(s.format === 'ryder' && !e.ryder && { ryder: newRyder() }) }), 'Settings saved.')}
          >
            Save settings
          </Button>
        </div>
      </Section>

      <div className="flex justify-end">
        <Button color="error" onClick={() => setConfirm('delete')}>Delete tournament</Button>
      </div>

      <Dialog open={!!confirm} onClose={() => setConfirm(null)}>
        <DialogTitle>{confirm === 'delete' ? 'Delete ' + e.name + '?' : step.label + '?'}</DialogTitle>
        <DialogContent>{confirm === 'delete' ? 'The tournament, its leaderboard and every scorecard are removed for everyone. This can’t be undone.' : step.body}</DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" onClick={() => setConfirm(null)}>Cancel</Button>
          <Button
            variant="contained" color={confirm === 'delete' ? 'error' : 'primary'}
            onClick={() => {
              const c = confirm;
              setConfirm(null);
              if (c === 'delete') run(() => deleteEvent(e).then(() => navigate('/')), 'Deleted.');
              else if (c === 'live' && e.status === 'open') run(() => startRound(e, cards, me), 'The round is live.');
              else if (c) run(() => updateEvent(e, { status: c }), c === 'live' ? 'The round is live.' : 'The leaderboard is final.');
            }}
          >
            {confirm === 'delete' ? 'Delete' : step.label}
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
