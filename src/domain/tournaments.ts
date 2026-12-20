// A PGA TOUR event, as stored in Firestore tournaments/{id} (admins edit them in the console).

export type EventKind = 'major' | 'players' | 'signature' | 'playoff' | 'regular' | 'opposite' | 'team';
export type TourEvent = {
  id: string;
  name: string;
  /** Round 1, YYYY-MM-DD (local to the course). */
  start: string;
  /** State, or country outside the US. */
  where: string;
  kind: EventKind;
  note?: string;
  /** Official tournament logo (hotlinked). */
  logo?: string;
  /** ESPN's event id, for its live leaderboard. */
  espnId?: string;
};

export const KIND_LABEL: Record<EventKind, string> = {
  major: 'Major',
  players: 'Flagship',
  signature: 'Signature event',
  playoff: 'FedExCup Playoffs',
  regular: '',
  opposite: 'Opposite-field event',
  team: 'Team event',
};

/** Events whose round 1 hasn't started yet, soonest first. */
export function upcomingEvents(events: TourEvent[], now = new Date()): TourEvent[] {
  const today = now.toISOString().slice(0, 10);
  return events.filter((e) => e.start > today).sort((a, b) => a.start.localeCompare(b.start));
}
