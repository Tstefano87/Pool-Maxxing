import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Alert, Button, FormControlLabel, Switch, TextField } from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import { ChoiceCards } from '../components/ChoiceCards';
import { PHOTOS, PhotoBanner, unsplash } from '../components/HomeBanner';
import { authMessage, useAuth } from '../hooks/useAuth';
import { CourseEditor, courseProblem } from '../scoreboard/CourseEditor';
import { createEvent, MAX_PLAYERS, type Visibility } from '../scoreboard/events';
import { FormatOptions } from '../scoreboard/FormatSetup';
import { newRyder } from '../scoreboard/formats';
import { DEFAULT_OPTS, FORMATS, type Course, type Format, type Opts } from '../scoreboard/scoring';

/** One numbered step of the form. */
function Step({ n, title, sub, children }: { n: number; title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="card mb-5" aria-labelledby={'step-' + n}>
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full bg-green font-game text-xl text-white">{n}</span>
        <h2 id={'step-' + n} className="font-game text-2xl text-cream">{title}</h2>
        {sub && <span className="text-sm text-gray-l">{sub}</span>}
      </div>
      <div className="flex flex-col gap-4 p-4">{children}</div>
    </section>
  );
}

// A picture for each format's card.
const FORMAT_PHOTOS: Record<Format, string> = {
  stroke: PHOTOS.swing, stableford: PHOTOS.lush, match: PHOTOS.woman, bestball: PHOTOS.sunrise,
  scramble: PHOTOS.trees, skins: PHOTOS.flag, ryder: PHOTOS.links,
};

/** Tomorrow at 8:00, in the datetime-local format. */
function defaultStart() {
  const d = new Date(Date.now() + 86400000);
  d.setHours(8, 0, 0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export default function CreateTournamentPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [start, setStart] = useState(defaultStart);
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [maxPlayers, setMaxPlayers] = useState('16');
  const [format, setFormat] = useState<Format>('stroke');
  const [handicaps, setHandicaps] = useState(true);
  const [opts, setOpts] = useState<Opts>(DEFAULT_OPTS);
  const [teams, setTeams] = useState<[string, string]>(['USA', 'Europe']);
  const [playing, setPlaying] = useState(true);
  const [course, setCourse] = useState<Course | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [tried, setTried] = useState(false);

  const max = Number(maxPlayers);
  const problems = {
    name: name.trim() ? '' : 'Name the tournament.',
    start: start && !isNaN(new Date(start).getTime()) ? '' : 'Pick a start time.',
    max: !(Number.isInteger(max) && max >= 2 && max <= MAX_PLAYERS) ? 'Between 2 and ' + MAX_PLAYERS + ' golfers.' : format === 'skins' && max > 4 ? 'Skins is for 2 to 4 golfers.' : '',
    teams: format === 'ryder' && !teams.every((t) => t.trim()) ? 'Name both teams.' : '',
    course: courseProblem(course),
  };
  const firstProblem = Object.values(problems).find(Boolean);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (firstProblem) return;
    setBusy(true);
    setErr('');
    try {
      const ryder = format === 'ryder' ? { ...newRyder(), teams: [teams[0].trim(), teams[1].trim()] as [string, string] } : null;
      const id = await createEvent({ name, visibility, maxPlayers: max, startsAt: new Date(start), format, handicaps, opts, ryder, course: course!, playing }, session!.uid);
      navigate('/t/' + id + '/manage');
    } catch (e) {
      setErr(authMessage(e));
      setBusy(false);
    }
  }

  return (
    <form className="max-w-4xl" onSubmit={submit} noValidate>
      <PhotoBanner small photo={PHOTOS.shadows} eyebrow="Host a round" title="New tournament" sub="Set the course and format. You can arrange groups and tee times once golfers join." />

      <Step n={1} title="Tournament">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Saturday skins" error={tried && !!problems.name} helperText={tried && problems.name} slotProps={{ htmlInput: { maxLength: 80 } }} />
          <TextField label="Tee off" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required error={tried && !!problems.start} helperText={(tried && problems.start) || 'Your local time.'} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField label="Golfers" type="number" value={maxPlayers} onChange={(e) => setMaxPlayers(e.target.value)} error={!!problems.max} helperText={problems.max || 'The most golfers who can join.'} slotProps={{ htmlInput: { min: 2, max: MAX_PLAYERS } }} />
          <FormControlLabel control={<Switch checked={playing} onChange={(e) => setPlaying(e.target.checked)} color="secondary" />} label="I'm playing too" />
        </div>
        <ChoiceCards<Visibility>
          label="Who can see it"
          value={visibility}
          onChange={setVisibility}
          options={[
            { value: 'private', title: 'Private', body: 'Golfers join with an access code you share. Only they see the leaderboard.' },
            { value: 'public', title: 'Public', body: 'Listed for every signed-in golfer to join and follow live.' },
          ]}
        />
      </Step>

      <Step n={2} title="Format">
        <ChoiceCards<Format>
          label="Format" columns={3} value={format}
          onChange={(f) => {
            setFormat(f);
            if (f === 'skins' && max > 4) setMaxPlayers('4');
          }}
          options={(Object.keys(FORMATS) as Format[]).map((k) => ({ value: k, title: FORMATS[k].label, body: FORMATS[k].how, photo: unsplash(FORMAT_PHOTOS[k], 500) }))}
        />
        <FormatOptions format={format} opts={opts} onChange={setOpts} />
        {format === 'ryder' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {([0, 1] as const).map((k) => (
              <TextField
                key={k} label={'Team ' + (k + 1)} value={teams[k]} error={tried && !teams[k].trim()}
                onChange={(x) => setTeams(k ? [teams[0], x.target.value.slice(0, 30)] : [x.target.value.slice(0, 30), teams[1]])}
                helperText={k ? 'You pick the teams and set the matches once golfers join.' : ' '}
              />
            ))}
          </div>
        )}
        <FormControlLabel
          control={<Switch checked={handicaps} onChange={(e) => setHandicaps(e.target.checked)} color="secondary" />}
          label={handicaps ? 'Handicaps on: golfers get strokes from their handicap index' : 'Handicaps off: gross scores only'}
        />
      </Step>

      <Step n={3} title="Course" sub="Par and stroke index for each hole">
        <CourseEditor value={course} onChange={setCourse} />
        {tried && !course && <p className="text-sm text-red-l">{problems.course}</p>}
      </Step>

      {err && <Alert severity="error" variant="outlined" sx={{ mb: 3 }}>{err}</Alert>}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {tried && firstProblem && <span className="mr-auto text-sm text-red-l">{firstProblem}</span>}
        <Button color="inherit" onClick={() => navigate(-1)}>Cancel</Button>
        <button type="submit" disabled={busy} className="game-btn bg-gold text-[#0b1a12] hover:bg-gold-l disabled:cursor-default disabled:opacity-60">
          <AddRounded /> {busy ? 'Creating…' : 'Create tournament'}
        </button>
      </div>
    </form>
  );
}
