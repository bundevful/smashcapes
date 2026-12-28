import type { GameKey } from './games.mjs';
export type Vod = [id: string, channel: string, title: string];
export type VodSet = { id: string; players: string[][]; event: string; round: string; at: number };
export type VodPolicy = { game: GameKey; channels: Record<string, string>; requireGameTag: string[]; sharedGames?: Record<string, GameKey[]> };
export function readVodPolicies(value: unknown): Partial<Record<GameKey, VodPolicy>>;
export function fallbackVodPolicy(game?: GameKey): VodPolicy;
export function mergeChannelVods(policy: VodPolicy, ...lists: Vod[][]): Vod[];
export const vodChannels: Record<string, string>;
export function approvedVods(rows: unknown, policy?: VodPolicy): Vod[];
export function mergeVods(...lists: Vod[][]): Vod[];
export function parseYoutubeSearchPage(html: string, policy?: VodPolicy): Vod[];
export function parseYoutubeApiResults(data: unknown, policy?: VodPolicy): Vod[];
export function findProfileVods(videos: Vod[], sets: VodSet[]): { video: Vod; event: string; at: number; match?: VodSet }[];
export function findPlayerVods(videos: Vod[], sets: VodSet[], aliases: string[],
  options?: { event?: string; allowUnknownEvents?: boolean }): ReturnType<typeof findProfileVods>;
export function findSetVod(videos: Vod[], set: VodSet): Vod | undefined;
