// Ported from legacy _buildSnake.
export type Slot = { team: string; pick: number; round: number };

export function buildSnake(order: string[], rounds: number, snake = true): Slot[] {
  const res: Slot[] = [];
  for (let r = 0; r < rounds; r++) {
    const row = snake && r % 2 === 1 ? [...order].reverse() : [...order];
    row.forEach((team, i) => res.push({ team, pick: r * order.length + i + 1, round: r + 1 }));
  }
  return res;
}
