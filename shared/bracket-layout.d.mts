import type { BracketMatch } from './account-data.mjs';

export const bracketMetrics: { card: number; gutter: number; header: number; cardHeader: number; slot: number; gap: number };
export function publishedBracketMatches(matches: BracketMatch[]): BracketMatch[];
export function layoutBracket(matches: BracketMatch[], side?: 'all' | 'winners' | 'losers', elimination?: boolean): {
  width: number; height: number;
  rounds: { key: string; title: string; x: number; y: number }[];
  bands: { lane: string; y: number }[];
  connections: { id: string; x1: number; y1: number; x2: number; y2: number; alternative: boolean }[];
  cards: { match: BracketMatch; x: number; y: number; height: number; lane: string }[];
};
