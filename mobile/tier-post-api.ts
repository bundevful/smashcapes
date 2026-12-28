import type { GameKey } from '../shared/games.mjs';
import { readTierPost } from '../shared/tier-post.mjs';
import type { TierPost, TierPostCategory } from '../shared/tier-post.mjs';
import type { LibraryEntry } from './fighter-catalog';

const configuredUrl = process.env.EXPO_PUBLIC_TIER_POSTS_URL?.trim().replace(/\/+$/, '') ||
  'https://smashcapes-tier-posts.4leaf-clover-bun.workers.dev';
export const tierPostingAvailable = /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(configuredUrl) ||
  /^http:\/\/(localhost|127\.0\.0\.1)(?::\d+)?$/i.test(configuredUrl);

export type TierPostSummary = {
  id: string; game: GameKey; title: string; author: string; category: TierPostCategory; fighter_id: string | null;
  created_at: number; updated_at: number; likes: number;
};
export type TierPostPage = { items: TierPostSummary[]; next: string | null };
export const tierSorts = [
  { value: 'recent', label: 'Most recent' }, { value: 'likes', label: 'Most liked' }, { value: 'oldest', label: 'Oldest' },
] as const;
export type TierSort = typeof tierSorts[number]['value'];

async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!tierPostingAvailable) throw new Error('Community publishing is not connected. You can still save a draft.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(configuredUrl + path, { cache: 'no-store', ...options, signal: controller.signal });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not reach community tier lists.');
    return result as T;
  } finally {
    clearTimeout(timer);
  }
}

export function feedTierPosts(game: GameKey, before?: string, token?: string, sort: TierSort = 'recent') {
  const path = token ? '/posts/mine' : '/posts';
  const search = new URLSearchParams({ game });
  if (sort !== 'recent') search.set('sort', sort);
  if (before) search.set('before', before);
  return api<TierPostPage>(path + '?' + search, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
}

export async function fetchTierPost(id: string, token?: string) {
  const response = await api<TierPostSummary & { post: unknown; liked: boolean }>('/posts/' + encodeURIComponent(id),
    token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
  return { ...response, post: readTierPost(response.post) };
}

export function likeTierPost(id: string, liked: boolean, token: string) {
  return api<{ likes: number; liked: boolean }>('/posts/' + encodeURIComponent(id) + '/like', {
    method: liked ? 'PUT' : 'DELETE', headers: { Authorization: `Bearer ${token}` },
  });
}

export function publishTierPost(id: string, post: TierPost, token: string) {
  return api<TierPostSummary>('/posts/' + encodeURIComponent(id), {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(readTierPost(post)),
  });
}

export function deleteTierPost(id: string, token: string) {
  return api<{ deleted: true }>('/posts/' + encodeURIComponent(id), { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
}

export function tierPostEntry(summary: TierPostSummary): LibraryEntry {
  return {
    id: summary.id, title: summary.title, author: summary.author,
    publishedAt: new Date(summary.created_at).toISOString().slice(0, 10), postedAt: summary.created_at, game: summary.game,
    type: 'tier-board', path: 'community/' + summary.id,
    categoryIds: [summary.category], fighterIds: summary.fighter_id ? [summary.fighter_id] : [], community: true, likes: summary.likes,
  };
}
