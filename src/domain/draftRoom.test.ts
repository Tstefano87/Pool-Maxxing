import { describe, expect, it } from 'vitest';
import { autoPick, byRank, pickBlocker, rankLookup, wildCardsFor, withPick, type DraftState } from './draftRoom';

const rankOf = rankLookup(['Scottie Scheffler', 'Rory McIlroy', 'Ludvig Aberg', 'Alexander Noren']);
const base: DraftState = {
  order: ['a', 'b'], teamSize: 2,
  field: ['Amateur Al', 'Ludvig Åberg', 'Rory McIlroy', 'Scottie Scheffler', 'Joe Club'],
  picks: [], taken: [],
};

describe('draft room', () => {
  it('ranks by world ranking, accents and aliases ignored, unranked last', () => {
    expect(rankOf('Ludvig Åberg')).toBe(3);
    expect(rankOf('Alex Noren')).toBe(4);
    expect(rankOf('Joe Club')).toBeNull();
    expect(byRank(base.field, rankOf)).toEqual(['Scottie Scheffler', 'Rory McIlroy', 'Ludvig Åberg', 'Amateur Al', 'Joe Club']);
  });

  it('finds wild cards by country, amateur status or rank', () => {
    const players = { 'Rory McIlroy': { country: 'NIR' }, 'Scottie Scheffler': { country: 'USA' }, 'Amateur Al': { country: 'USA', amateur: true } };
    expect(wildCardsFor('international', base.field, players, rankOf)).toEqual(['Rory McIlroy']);
    expect(wildCardsFor('amateur', base.field, players, rankOf)).toEqual(['Amateur Al']);
    expect(wildCardsFor('longshot', base.field, players, rankOf)).toEqual(['Amateur Al', 'Joe Club']);
    expect(wildCardsFor('none', base.field, players, rankOf)).toEqual([]);
  });

  it('allows exactly one wild card per team and saves the last pick for it', () => {
    const d: DraftState = { ...base, wildCards: ['Amateur Al', 'Joe Club'] };
    expect(pickBlocker(d, 'a', 'Scottie Scheffler')).toBeNull();
    const after = { ...d, ...withPick(d, 'a', 'Scottie Scheffler') };
    expect(pickBlocker(after, 'a', 'Rory McIlroy')).toBe('Last pick must be a wild card');
    expect(pickBlocker(after, 'a', 'Joe Club')).toBeNull();
    expect(pickBlocker(after, 'b', 'Scottie Scheffler')).toBe('Already drafted');
    const withWc = { ...after, ...withPick(after, 'b', 'Amateur Al') };
    expect(withWc.wcTaken).toEqual({ b: true });
    expect(pickBlocker(withWc, 'b', 'Joe Club')).toBe('Already has a wild card');
    expect(pickBlocker(withWc, 'b', 'Rory McIlroy')).toBeNull();
  });

  it('auto draft takes the queue first, then the best available it is allowed', () => {
    const best = byRank(base.field, rankOf);
    const d: DraftState = { ...base, picks: [{ uid: 'a', golfer: 'Scottie Scheffler' }], taken: ['Scottie Scheffler'] };
    expect(autoPick(d, 'b', ['Scottie Scheffler', 'Ludvig Åberg'], best)).toBe('Ludvig Åberg');
    expect(autoPick(d, 'b', [], best)).toBe('Rory McIlroy');
    const wc: DraftState = { ...d, wildCards: ['Joe Club'] };
    expect(autoPick(wc, 'a', ['Rory McIlroy'], best)).toBe('Joe Club');
  });
});
