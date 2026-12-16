export type Vod = [id: string, channel: string, title: string];
export type VodSet = { id: string; players: string[][]; event: string; round: string; at: number };
export const vodChannels: Record<string, string>;
export function approvedVods(rows: unknown): Vod[];
export function mergeVods(...lists: Vod[][]): Vod[];
export function parseYoutubeSearchPage(html: string): Vod[];
export function parseYoutubeApiResults(data: unknown): Vod[];
export function findProfileVods(videos: Vod[], sets: VodSet[]): { video: Vod; event: string; at: number; match?: VodSet }[];
export function findPlayerVods(videos: Vod[], sets: VodSet[], aliases: string[],
  options?: { event?: string; allowUnknownEvents?: boolean }): ReturnType<typeof findProfileVods>;
export function findSetVod(videos: Vod[], set: VodSet): Vod | undefined;
