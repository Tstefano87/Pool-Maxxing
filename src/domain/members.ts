import type { PoolState } from './types';

/**
 * Links a signed-in account to a pool player by email. Each player's email lives on
 * golfpool/state/users/{name}/email (the same field the legacy Settings tab edits).
 * Returns the player name, or null if no player has that email.
 */
export function teamForEmail(S: PoolState, email: string | null | undefined): string | null {
  const want = (email || '').trim().toLowerCase();
  if (!want) return null;
  for (const [name, u] of Object.entries(S.users || {})) {
    if ((u?.email || '').trim().toLowerCase() === want) return name;
  }
  return null;
}
