import type { GameKey } from './games.mjs';

export type TierPostCategory = 'rankings' | 'matchups' | 'match-play';
export type TierPostEntry = { label: string; fighterId?: string };
export type TierPost = {
  game: GameKey; category: TierPostCategory; title: string; description: string; caption: string; fighterId: string;
  tiers: { label: string; entries: TierPostEntry[] }[];
};
export const tierPostCategories: { value: TierPostCategory; label: string }[];
export const tierPostLimits: { title: number; description: number; caption: number; tiers: number; entries: number; label: number };
export function readTierPost(input: unknown): TierPost;
