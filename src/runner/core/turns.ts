// Turn resolution at the commit line (spec §5).
export type Lane = 0 | 1 | 2;
export type TurnResult = 'left' | 'straight' | 'right' | 'crash';
export interface ExitSet { left: boolean; straight: boolean; right: boolean }

export function resolveTurn(e: ExitSet, lane: Lane): TurnResult {
  const n = Number(e.left) + Number(e.straight) + Number(e.right);
  if (n === 0) return 'crash';
  if (n === 1) return e.left ? 'left' : e.right ? 'right' : 'straight';
  if (e.left && e.right && !e.straight) return lane === 0 ? 'left' : lane === 2 ? 'right' : 'crash'; // T-stem wall
  if (n === 3) return (['left', 'straight', 'right'] as const)[lane];
  if (e.straight && e.left) return lane === 0 ? 'left' : 'straight';
  return lane === 2 ? 'right' : 'straight'; // S + R
}
