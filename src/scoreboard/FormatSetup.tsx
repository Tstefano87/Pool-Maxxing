// Format settings (Create and Manage) and the Ryder Cup setup (Manage).
import { useState } from 'react';
import { Button, FormControlLabel, MenuItem, Switch, TextField } from '@mui/material';
import { updateEvent, type EventDoc } from './events';
import { SESSION_KINDS, type Ryder, type RyderMatch, type SessionKind } from './formats';
import type { Format, Opts } from './scoring';

/** Settings that only some formats have. */
export function FormatOptions({ format, opts, onChange }: { format: Format; opts: Opts; onChange: (o: Opts) => void }) {
  const h2h = (
    <FormControlLabel
      control={<Switch checked={opts.h2h} onChange={(x) => onChange({ ...opts, h2h: x.target.checked })} color="secondary" />}
      label="Teams also play head to head: the 1st team against the 2nd, the 3rd against the 4th"
    />
  );
  if (format === 'bestball')
    return (
      <div className="flex flex-col gap-2">
        <TextField select size="small" label="Scores that count on each hole" value={opts.best} onChange={(x) => onChange({ ...opts, best: Number(x.target.value) as 1 | 2 })} sx={{ maxWidth: 320 }}>
          <MenuItem value={1}>The team's best score</MenuItem>
          <MenuItem value={2}>The team's best 2 scores</MenuItem>
        </TextField>
        {h2h}
      </div>
    );
  if (format === 'scramble') return h2h;
  if (format === 'skins')
    return (
      <FormControlLabel
        control={<Switch checked={opts.carry} onChange={(x) => onChange({ ...opts, carry: x.target.checked })} color="secondary" />}
        label={opts.carry ? 'Tied holes carry their skin to the next hole' : 'Tied holes: nobody wins the skin'}
      />
    );
  return null;
}

/** Pairs the teams in order for one session: 1st v 1st, 2nd v 2nd (or two at a time for pairs). */
function autoMatches(session: string, per: number, a: string[], b: string[]): RyderMatch[] {
  const out: RyderMatch[] = [];
  for (let i = 0; i * per < Math.max(a.length, b.length); i++)
    out.push({ id: session + '-' + Date.now().toString(36) + i, session, a: a.slice(i * per, i * per + per), b: b.slice(i * per, i * per + per) });
  return out;
}

export function RyderSetup({ e, name, run }: { e: EventDoc; name: (u: string) => string; run: (fn: () => Promise<unknown>, msg: string) => void }) {
  const [r, setR] = useState<Ryder>(e.ryder!);
  const dirty = JSON.stringify(r) !== JSON.stringify(e.ryder);
  const team = (k: 0 | 1) => e.memberUids.filter((u) => r.side[u] === k);
  const setSide = (u: string, v: string) => {
    const side = { ...r.side };
    if (v === '') delete side[u];
    else side[u] = Number(v) as 0 | 1;
    setR({ ...r, side });
  };
  const patchMatch = (id: string, p: Partial<RyderMatch>) => setR({ ...r, matches: r.matches.map((m) => (m.id === id ? { ...m, ...p } : m)) });
  const sel = 'min-w-0 flex-1';

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 sm:grid-cols-2">
        {([0, 1] as const).map((k) => (
          <TextField key={k} size="small" label={'Team ' + (k + 1)} value={r.teams[k]} onChange={(x) => setR({ ...r, teams: (k ? [r.teams[0], x.target.value.slice(0, 30)] : [x.target.value.slice(0, 30), r.teams[1]]) as [string, string] })} />
        ))}
      </div>

      <div>
        <p className="mb-2 text-sm text-gray-l">Who plays for which team · {team(0).length} v {team(1).length}</p>
        <ul className="divide-y divide-line rounded-lg border border-line">
          {e.memberUids.map((u) => (
            <li key={u} className="flex items-center gap-3 px-3 py-1.5 text-sm">
              <span className="min-w-0 flex-1 truncate">{name(u)}</span>
              <TextField select size="small" value={r.side[u] ?? ''} onChange={(x) => setSide(u, String(x.target.value))} fullWidth={false} sx={{ width: 150 }} slotProps={{ htmlInput: { 'aria-label': 'Team for ' + name(u) } }}>
                <MenuItem value={0}>{r.teams[0]}</MenuItem>
                <MenuItem value={1}>{r.teams[1]}</MenuItem>
                <MenuItem value="">Not playing</MenuItem>
              </TextField>
            </li>
          ))}
          {!e.memberUids.length && <li className="px-3 py-2 text-sm text-gray-l">Nobody has joined yet.</li>}
        </ul>
      </div>

      {r.sessions.map((s) => {
        const per = SESSION_KINDS[s.kind].per;
        const ms = r.matches.filter((m) => m.session === s.id);
        const pick = (m: RyderMatch, k: 0 | 1, slot: number) => (
          <TextField
            select size="small" className={sel} value={(k ? m.b : m.a)[slot] ?? ''}
            onChange={(x) => {
              const list = [...(k ? m.b : m.a)];
              list[slot] = String(x.target.value);
              patchMatch(m.id, { [k ? 'b' : 'a']: list.filter(Boolean) });
            }}
            slotProps={{ htmlInput: { 'aria-label': r.teams[k] + ' golfer ' + (slot + 1) } }}
          >
            {team(k).map((u) => <MenuItem key={u} value={u}>{name(u)}</MenuItem>)}
            <MenuItem value="">—</MenuItem>
          </TextField>
        );
        return (
          <div key={s.id} className="rounded-lg border border-line">
            <div className="grid gap-3 border-b border-line bg-bg3 p-3 sm:grid-cols-[1fr_14rem_auto]">
              <TextField size="small" label="Session" value={s.name} onChange={(x) => setR({ ...r, sessions: r.sessions.map((y) => (y.id === s.id ? { ...y, name: x.target.value.slice(0, 40) } : y)) })} />
              <TextField select size="small" label="Format" value={s.kind} onChange={(x) => setR({ ...r, sessions: r.sessions.map((y) => (y.id === s.id ? { ...y, kind: x.target.value as SessionKind } : y)) })}>
                {(Object.keys(SESSION_KINDS) as SessionKind[]).map((k) => <MenuItem key={k} value={k}>{SESSION_KINDS[k].label}</MenuItem>)}
              </TextField>
              <Button size="small" color="inherit" onClick={() => setR({ ...r, sessions: r.sessions.filter((y) => y.id !== s.id), matches: r.matches.filter((m) => m.session !== s.id) })}>Remove</Button>
            </div>
            <div className="flex flex-col gap-2 p-3">
              <p className="text-xs text-gray-l">{SESSION_KINDS[s.kind].how}</p>
              {ms.map((m, i) => (
                <div key={m.id} className="flex flex-wrap items-center gap-2">
                  <span className="w-6 text-right text-sm text-gray-l tabular-nums">{i + 1}</span>
                  <span className="flex min-w-[12rem] flex-1 gap-2">{Array.from({ length: per }, (_, slot) => <span key={slot} className="contents">{pick(m, 0, slot)}</span>)}</span>
                  <span className="text-sm text-gray-l">v</span>
                  <span className="flex min-w-[12rem] flex-1 gap-2">{Array.from({ length: per }, (_, slot) => <span key={slot} className="contents">{pick(m, 1, slot)}</span>)}</span>
                  <Button size="small" color="inherit" onClick={() => setR({ ...r, matches: r.matches.filter((x) => x.id !== m.id) })}>Remove</Button>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <Button size="small" color="inherit" onClick={() => setR({ ...r, matches: [...r.matches, { id: s.id + '-' + Date.now().toString(36), session: s.id, a: [], b: [] }] })}>Add a match</Button>
                <Button
                  size="small" color="secondary" disabled={!team(0).length || !team(1).length}
                  onClick={() => setR({ ...r, matches: [...r.matches.filter((m) => m.session !== s.id), ...autoMatches(s.id, per, team(0), team(1))] })}
                >
                  Pair the teams in order
                </Button>
              </div>
            </div>
          </div>
        );
      })}
      <Button color="inherit" sx={{ alignSelf: 'start' }} onClick={() => setR({ ...r, sessions: [...r.sessions, { id: 's' + Date.now().toString(36), name: 'Session ' + (r.sessions.length + 1), kind: 'fourball' }] })}>
        Add a session
      </Button>
      <div className="flex justify-end gap-2">
        {dirty && <Button color="inherit" onClick={() => setR(e.ryder!)}>Undo changes</Button>}
        <Button variant="contained" disabled={!dirty || !r.teams.every((t) => t.trim())} onClick={() => run(() => updateEvent(e, { ryder: { ...r, teams: [r.teams[0].trim(), r.teams[1].trim()] } }), 'Teams and matches saved.')}>
          Save teams and matches
        </Button>
      </div>
    </div>
  );
}
