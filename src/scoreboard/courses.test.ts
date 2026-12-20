import { describe, expect, it } from 'vitest';
import { teeCourse, validIndexes, type CourseDetail } from './courses';

const hole = (number: number, par: number | null, si: number | null, y?: number) => ({ number, par, handicap_index: si, yardages: y ? { blue: y } : null });
const detail = (holes: CourseDetail['holes']): CourseDetail => ({ id: 'x', name: 'Muni', city: 'Town, NY', tees: [], holes });
const blue = { key: 'blue-male', name: 'Blue', gender: 'Male', rating: 70.1, slope: 125, par: 36, yards: 3000 };

describe('teeCourse', () => {
  it('builds one tee’s scorecard', () => {
    const holes = Array.from({ length: 9 }, (_, i) => hole(i + 1, 4, 9 - i, 350));
    const c = teeCourse(detail(holes), blue);
    expect(c).toMatchObject({ name: 'Muni', tee: 'Blue', rating: 70.1, slope: 125, sourceId: 'x' });
    expect(c.par).toHaveLength(9);
    expect(c.hcp[0]).toBe(9);
    expect(c.yards?.[0]).toBe(350);
  });
  it('fills gaps for the host to fix: par 4, stroke index in hole order, no yards', () => {
    const holes = Array.from({ length: 18 }, (_, i) => hole(i + 1, i === 0 ? null : 4, 3));
    const c = teeCourse(detail(holes), null);
    expect(c.par[0]).toBe(4);
    expect(c.hcp.slice(0, 3)).toEqual([1, 2, 3]);
    expect(c.yards).toBeNull();
  });
  it('checks stroke indexes', () => {
    expect(validIndexes([2, 1, 3])).toBe(true);
    expect(validIndexes([1, 1, 3])).toBe(false);
  });
});
