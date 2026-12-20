// Course lookup from OpenGolfAPI (US courses, no key, ODbL: the page shows its attribution).
// Hole data is uneven on smaller courses, so the host can always edit the scorecard.
import type { Course } from './scoring';

const API = 'https://api.opengolfapi.org/api/v1';
export const COURSE_ATTRIBUTION = 'Course data © OpenStreetMap contributors (ODbL) via OpenGolfAPI';

export type CourseHit = { id: string; name: string; city: string; state: string; holes: number | null; par: number | null; distance: number | null };
export type Tee = { key: string; name: string; gender: string; rating: number | null; slope: number | null; par: number | null; yards: number | null };
type RawHole = { number: number; par: number | null; handicap_index: number | null; yardages: Record<string, number> | null };
export type CourseDetail = { id: string; name: string; city: string; tees: Tee[]; holes: RawHole[] };

async function get(path: string) {
  const res = await fetch(API + path);
  if (!res.ok) throw Object.assign(new Error('courses ' + res.status), { code: 'app/course-lookup' });
  return res.json();
}

const hit = (c: any): CourseHit => ({
  id: c.id,
  name: c.course_name || c.name,
  city: c.city ?? '',
  state: c.state ?? '',
  holes: c.holes ?? null,
  par: c.par ?? null,
  distance: c.distance_mi ?? null,
});

export async function coursesNear(lat: number, lng: number): Promise<CourseHit[]> {
  return ((await get('/courses/search?lat=' + lat + '&lng=' + lng + '&radius_mi=25&limit=20')).courses ?? []).map(hit);
}

export async function coursesNamed(q: string): Promise<CourseHit[]> {
  return ((await get('/courses/search?q=' + encodeURIComponent(q) + '&limit=20')).courses ?? []).map(hit);
}

export async function courseDetail(id: string): Promise<CourseDetail> {
  const [info, tees, holes] = await Promise.all([get('/courses/' + id), get('/courses/' + id + '/tees'), get('/courses/' + id + '/holes')]);
  return {
    id,
    name: info.course_name,
    city: [info.city, info.state].filter(Boolean).join(', '),
    tees: (tees.tees ?? []).map((t: any) => ({
      key: t.tee_key, name: t.tee_name, gender: t.gender ?? '', rating: t.course_rating ?? null, slope: t.slope ?? null, par: t.par ?? null, yards: t.yardage ?? null,
    })),
    holes: (holes.holes ?? []).sort((a: RawHole, b: RawHole) => a.number - b.number),
  };
}

/** One tee's scorecard. Missing pars default to 4 and stroke indexes to the hole order, for the host to fix. */
export function teeCourse(d: CourseDetail, tee: Tee | null): Course {
  const n = d.holes.length === 9 ? 9 : 18;
  const holes = Array.from({ length: n }, (_, i) => d.holes[i]);
  const yardKey = tee?.name.toLowerCase() ?? '';
  const yards = holes.map((h) => h?.yardages?.[yardKey] ?? 0);
  const hcp = holes.map((h, i) => h?.handicap_index ?? i + 1);
  return {
    name: d.name,
    city: d.city,
    tee: tee?.name ?? '',
    rating: tee?.rating ?? null,
    slope: tee?.slope ?? null,
    par: holes.map((h) => h?.par ?? 4),
    hcp: validIndexes(hcp) ? hcp : holes.map((_, i) => i + 1),
    yards: yards.every((y) => y > 0) ? yards : null,
    sourceId: d.id,
  };
}

/** Stroke indexes must be 1..n, each once. */
export const validIndexes = (hcp: number[]) => [...hcp].sort((a, b) => a - b).every((v, i) => v === i + 1);

export const blankCourse = (holes: 9 | 18 = 18): Course => ({
  name: '', city: '', tee: '', rating: null, slope: null,
  par: Array(holes).fill(4), hcp: Array.from({ length: holes }, (_, i) => i + 1), yards: null, sourceId: null,
});
