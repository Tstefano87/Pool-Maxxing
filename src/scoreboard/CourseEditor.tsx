import { useState } from 'react';
import { Alert, Button, CircularProgress, InputAdornment, MenuItem, TextField, ToggleButton, ToggleButtonGroup } from '@mui/material';
import EditNoteRounded from '@mui/icons-material/EditNoteRounded';
import MyLocationRounded from '@mui/icons-material/MyLocationRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { authMessage } from '../hooks/useAuth';
import { blankCourse, COURSE_ATTRIBUTION, courseDetail, coursesNamed, coursesNear, teeCourse, validIndexes, type CourseDetail, type CourseHit } from './courses';
import type { Course } from './scoring';

const here = () =>
  new Promise<GeolocationPosition>((ok, fail) => navigator.geolocation.getCurrentPosition(ok, fail, { timeout: 15000, maximumAge: 600000 }));

/** Why this scorecard can't be saved, or '' if it can. */
export function courseProblem(c: Course | null) {
  if (!c) return 'Choose a course.';
  if (!c.name.trim()) return 'Name the course.';
  if (c.par.some((p) => !(p >= 3 && p <= 6))) return 'Every hole needs a par from 3 to 6.';
  if (!validIndexes(c.hcp)) return 'Stroke indexes must use 1 to ' + c.par.length + ', each once.';
  return '';
}

/** Find a course (near you or by name) and pick a tee; the scorecard stays editable. */
export function CourseEditor({ value, onChange }: { value: Course | null; onChange: (c: Course | null) => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<CourseHit[] | null>(null);
  const [detail, setDetail] = useState<CourseDetail | null>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setErr('');
    try {
      await fn();
    } catch (e: any) {
      setErr(e?.code === 1 ? 'Location is blocked for this site. Allow it in your browser, or search by name.' : authMessage(e));
    }
    setBusy('');
  }
  const near = () => run('near', async () => {
    const { coords } = await here();
    setHits(await coursesNear(coords.latitude, coords.longitude));
  });
  const search = () => run('search', async () => setHits(await coursesNamed(q.trim())));
  const choose = (h: CourseHit) => run(h.id, async () => {
    const d = await courseDetail(h.id);
    setDetail(d);
    onChange(teeCourse(d, d.tees[0] ?? null));
    setHits(null);
  });

  if (!value)
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <Button variant="outlined" color="secondary" startIcon={busy === 'near' ? <CircularProgress size={16} /> : <MyLocationRounded />} disabled={!!busy} onClick={near}>
            Courses near me
          </Button>
          <form className="flex min-w-[16rem] flex-1 gap-2" onSubmit={(e) => (e.preventDefault(), q.trim().length >= 3 && search())}>
            <TextField
              size="small" fullWidth placeholder="Search US courses by name" value={q} onChange={(e) => setQ(e.target.value)}
              slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> } }}
            />
            <Button type="submit" variant="outlined" color="secondary" disabled={q.trim().length < 3 || !!busy}>Search</Button>
          </form>
        </div>
        {err && <Alert severity="warning" variant="outlined">{err}</Alert>}
        {hits && (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
            {hits.map((h) => (
              <li key={h.id}>
                <button type="button" disabled={!!busy} onClick={() => choose(h)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-tint-hi disabled:opacity-60">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{h.name}</span>
                    <span className="block truncate text-sm text-gray-l">{[[h.city, h.state].filter(Boolean).join(', '), h.holes && h.holes + ' holes', h.par && 'par ' + h.par].filter(Boolean).join(' · ')}</span>
                  </span>
                  {busy === h.id ? <CircularProgress size={18} /> : h.distance != null && <span className="text-sm text-gray-l tabular-nums">{h.distance.toFixed(1)} mi</span>}
                </button>
              </li>
            ))}
            {!hits.length && <li className="px-3 py-4 text-sm text-gray-l">No courses found. Try another name, or enter the scorecard yourself.</li>}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-l">
          <span>Not listed, or outside the US?</span>
          <Button size="small" color="secondary" startIcon={<EditNoteRounded />} onClick={() => onChange(blankCourse(18))}>Enter the scorecard yourself</Button>
        </div>
      </div>
    );

  const set = (patch: Partial<Course>) => onChange({ ...value, ...patch });
  const setHole = (field: 'par' | 'hcp', i: number, v: string) => set({ [field]: value[field].map((x, j) => (j === i ? Number(v) || 0 : x)) });
  const problem = courseProblem(value);
  const num = (v: string) => (v.trim() === '' ? null : Number(v));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Course" value={value.name} onChange={(e) => set({ name: e.target.value })} required slotProps={{ htmlInput: { maxLength: 100 } }} />
        <TextField label="Town" value={value.city} onChange={(e) => set({ city: e.target.value })} slotProps={{ htmlInput: { maxLength: 100 } }} />
        {detail && detail.tees.length > 0 ? (
          <TextField
            select label="Tee" value={detail.tees.find((t) => t.name === value.tee)?.key ?? ''}
            onChange={(e) => {
              const t = detail.tees.find((x) => x.key === e.target.value)!;
              onChange({ ...teeCourse(detail, t), name: value.name, city: value.city });
            }}
          >
            {detail.tees.map((t) => (
              <MenuItem key={t.key} value={t.key}>
                {t.name}{t.gender && ' (' + t.gender.toLowerCase() + ')'}{t.yards ? ' · ' + t.yards.toLocaleString() + ' yds' : ''}
              </MenuItem>
            ))}
          </TextField>
        ) : (
          <TextField label="Tee" value={value.tee} onChange={(e) => set({ tee: e.target.value })} placeholder="White" slotProps={{ htmlInput: { maxLength: 40 } }} />
        )}
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Rating" type="number" value={value.rating ?? ''} onChange={(e) => set({ rating: num(e.target.value) })} slotProps={{ htmlInput: { step: 0.1, min: 20, max: 90 } }} />
          <TextField label="Slope" type="number" value={value.slope ?? ''} onChange={(e) => set({ slope: num(e.target.value) == null ? null : Math.round(num(e.target.value)!) })} slotProps={{ htmlInput: { min: 55, max: 155 } }} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-l">
          Par {value.par.reduce((a, b) => a + b, 0)} over {value.par.length} holes. Stroke index 1 is the hardest hole; handicap strokes go there first.
        </p>
        {!value.sourceId && (
          <ToggleButtonGroup size="small" exclusive value={value.par.length} onChange={(_, n) => n && onChange({ ...blankCourse(n), name: value.name, city: value.city, tee: value.tee, rating: value.rating, slope: value.slope })}>
            <ToggleButton value={9}>9 holes</ToggleButton>
            <ToggleButton value={18}>18 holes</ToggleButton>
          </ToggleButtonGroup>
        )}
      </div>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full text-center text-sm tabular-nums">
          <tbody>
            <tr className="bg-bg3 text-gray-l">
              <th className="px-2 py-1.5 text-left font-medium">Hole</th>
              {value.par.map((_, i) => <th key={i} className="min-w-10 px-1 py-1.5 font-medium">{i + 1}</th>)}
            </tr>
            {(['par', 'hcp'] as const).map((f) => (
              <tr key={f} className="border-t border-line">
                <th className="px-2 py-1 text-left font-medium text-gray-l">{f === 'par' ? 'Par' : 'Index'}</th>
                {value[f].map((v, i) => (
                  <td key={i} className="p-0.5">
                    <input
                      aria-label={(f === 'par' ? 'Par' : 'Stroke index') + ' for hole ' + (i + 1)}
                      inputMode="numeric"
                      value={v || ''}
                      onChange={(e) => setHole(f, i, e.target.value.replace(/\D/g, '').slice(0, 2))}
                      className="w-10 rounded border border-transparent bg-transparent py-1 text-center hover:border-line focus:border-gold focus:outline-none"
                    />
                  </td>
                ))}
              </tr>
            ))}
            {value.yards && (
              <tr className="border-t border-line text-gray-l">
                <th className="px-2 py-1.5 text-left font-medium">Yards</th>
                {value.yards.map((y, i) => <td key={i} className="px-1 py-1.5">{y}</td>)}
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {problem && <p className="text-sm text-red-l">{problem}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-l">
        <span>{value.sourceId ? COURSE_ATTRIBUTION + '. Check the scorecard; smaller courses can have gaps.' : 'Scorecard entered by hand.'}</span>
        <Button size="small" color="inherit" onClick={() => (setDetail(null), onChange(null))}>Choose a different course</Button>
      </div>
    </div>
  );
}
