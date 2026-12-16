// Formatting and name helpers ported from legacy/index.html.

export const SORT_LAST = 9999;

export function sStr(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return String(v);
  if (typeof v === 'object') return String((v as any).displayValue || (v as any).value || '');
  return String(v);
}

export function espnStr(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return String(v);
  if (typeof v === 'object') {
    if ((v as any).displayValue !== undefined) return String((v as any).displayValue);
    if ((v as any).value !== undefined) return String((v as any).value);
    return '';
  }
  return String(v);
}

/** Parse a score like 'E', '-5', '+3' to a number. */
export function espnNum(v: unknown): number | null {
  const s = espnStr(v);
  if (!s || s === '--') return null;
  if (s === 'E' || s === 'e') return 0;
  const n = parseInt(s);
  return isNaN(n) ? null : n;
}

/** Format a to-par number as -5 / E / +3. */
export function fmtScore(v: unknown): string {
  const s = espnStr(v);
  if (!s) return '';
  const n = parseInt(s);
  if (isNaN(n)) return s;
  if (n === 0) return 'E';
  if (n > 0) return '+' + n;
  return String(n);
}

export function roundsToPar(rounds: (number | null | undefined)[], todayToPar: number | null, par: number) {
  const full = rounds.filter((r): r is number => r != null && r >= 60);
  if (full.length === 0) return null;
  return full.reduce((s, r) => s + (r - par), 0) + (todayToPar ?? 0);
}

const ISO = /^\d{4}-\d{2}-\d{2}T/;
export const isIsoDate = (s: string) => ISO.test(s);

export function fmtThru(thru: unknown): string {
  const s = sStr(thru) || '--';
  if (ISO.test(s)) {
    const d = new Date(s);
    return isNaN(d.getTime()) ? '--' : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  if (s === '18') return 'F';
  return s || '--';
}

export function posRank(pos: unknown): number {
  if (!pos || pos === '-' || pos === '?') return SORT_LAST;
  const n = parseInt(String(pos).replace(/[^0-9]/g, ''));
  return isNaN(n) ? SORT_LAST : n;
}

export const isWDPos = (pos: unknown) => pos === 'WD' || pos === 'DQ';
export const isPlayerWD = (p: { wd?: boolean; pos?: unknown; thru?: unknown }) =>
  !!p.wd || isWDPos(p.pos) || String(p.thru) === 'WD';

export function normName(n: string): string {
  return String(n)
    .replace(/[øØ]/g, (c) => (c === 'ø' ? 'o' : 'O'))
    .replace(/[æÆ]/g, (c) => (c === 'æ' ? 'ae' : 'AE'))
    .replace(/[ðÐ]/g, (c) => (c === 'ð' ? 'd' : 'D'))
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

export const BUILTIN_ALIASES: Record<string, string> = {
  'alex noren': 'Alexander Noren',
  'jordan smith': 'Jordan L. Smith',
  'angel ayora': 'Angel Ayora Fanegas',
  'matt mccarty': 'Matthew McCarty',
  'jayden schaper': 'Jayden Trey Schaper',
  'haotong li': 'Hao-Tong Li',
  'nico echavarria': 'Nicolas Echavarria',
  'johnny keefer': 'John Keefer',
  'matti schmid': 'Matthias Schmid',
};

export function chipAbbr(n: string) {
  const p = n.trim().split(/\s+/);
  return p.length < 2 ? n : p[0][0] + '. ' + p[p.length - 1];
}

export const money = (n: number) => '$' + n.toLocaleString();
