export type GameKey = 'ssbu' | 'melee' | 'pplus' | 'roa2';
export const defaultGame: 'ssbu';
export const games: Readonly<Record<GameKey, Readonly<{ id: number; label: string; minimumPickSample: number; name: string; vodSearchName: string }>>>;
export function isGame(value: unknown): value is GameKey;
export function gameForVideogame(id: unknown): GameKey | undefined;
