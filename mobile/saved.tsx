import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { defaultGame, games, isGame } from '../shared/games.mjs';
import type { GameKey } from '../shared/games.mjs';
import { useGame } from './game';
import { readCacheFile, writeCacheFile } from './cache-storage';
import { Avatar, CategoryTabs, Panel, PlayerName, RemoteArt, styles } from './ui';
import { Path, Svg } from 'react-native-svg';
import type { Player } from './api';
import { theme } from './ui';

const savedTabs = [
  { value: 'player', label: 'Players' },
  { value: 'event', label: 'Events' },
  { value: 'tier-list', label: 'Tier Lists' },
] as const;
type SavedTab = (typeof savedTabs)[number]['value'];
type BookmarkKind = SavedTab | 'matchup-chart' | 'publication' | 'community-tier-post';
type Bookmark = { kind: BookmarkKind; id: string; title: string; image?: string; detail?: string; game?: GameKey };

function isBookmark(item: unknown): item is Bookmark {
  if (!item || typeof item !== 'object') return false;
  const { kind, id, title, detail, image, game } = item as Partial<Bookmark>;
  if ((game !== undefined && !isGame(game)) || typeof id !== 'string' || typeof title !== 'string' ||
    (detail != null && typeof detail !== 'string') || (image != null && typeof image !== 'string')) return false;
  switch (kind) {
    case 'player':
    case 'event': return /^\d{1,18}$/.test(id);
    case 'tier-list':
    case 'matchup-chart':
    case 'community-tier-post':
    case 'publication': return /^[a-z0-9][a-z0-9_-]{0,99}$/.test(id);
    default: return false;
  }
}

const gameOf = (item: Bookmark) => item.game ?? defaultGame;
const sameBookmark = (a: Bookmark, b: Bookmark) => a.kind === b.kind && a.id === b.id &&
  (a.kind === 'player' || gameOf(a) === gameOf(b));

function normalizeBookmarks(data: unknown[]) {
  const players = new Set<string>();
  return data.filter(isBookmark).filter(item => {
    if (item.kind !== 'player') return true;
    if (players.has(item.id)) return false;
    players.add(item.id);
    return true;
  }).map(item => item.kind === 'player' ? { ...item, game: undefined } : item);
}

const SavedContext = createContext<{ items: Bookmark[]; ready: boolean; toggle: (item: Bookmark) => void; syncPlayer: (player: Player) => void; error: string }>(
  { items: [], ready: false, toggle: () => {}, syncPlayer: () => {}, error: '' },
);

export function SavedProvider({ accountId, children }: { accountId: string; children: React.ReactNode }) {
  const scope = `saved-${accountId}`;
  const [items, setItems] = useState<Bookmark[]>([]);
  const latest = useRef<Bookmark[]>([]);
  const legacyRankings = useRef<unknown[]>([]);
  const writes = useRef(Promise.resolve());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void readCacheFile(scope).then(raw => {
      const data: unknown = raw ? JSON.parse(raw) : [];
      if (active && Array.isArray(data)) {
        const entries = normalizeBookmarks(data);
        // Keep existing ranking favorites on disk while the feature is hidden.
        legacyRankings.current = data.filter(item => item && typeof item === 'object' && item.kind === 'ranking');
        if (data.some(item => isBookmark(item) && item.kind === 'player' && item.game !== undefined)) {
          persist(entries);
        } else {
          latest.current = entries;
          setItems(entries);
        }
      }
    }).catch(() => {
      if (active) setError('Saved items could not be read.');
    }).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [scope]);

  function toggle(item: Bookmark) {
    if (!ready) return;
    const existing = latest.current.some(row => sameBookmark(row, item));
    const next = existing
      ? latest.current.filter(row => !sameBookmark(row, item))
      : [item, ...latest.current];
    persist(next);
  }

  function syncPlayer(player: Player) {
    if (!ready || !latest.current.some(item => item.kind === 'player' && item.id === player.id &&
      (item.title !== player.tag || item.detail !== player.prefix || item.image !== player.avatar))) return;
    persist(latest.current.map(item => item.kind === 'player' && item.id === player.id
      ? { ...item, title: player.tag, detail: player.prefix, image: player.avatar } : item));
  }

  function persist(next: Bookmark[]) {
    latest.current = next;
    setItems(next);
    setError('');
    writes.current = writes.current.then(() => writeCacheFile(scope, JSON.stringify([...next, ...legacyRankings.current]))).catch(() => {
      setError('Could not write saved items to this device.');
    });
  }

  return <SavedContext.Provider value={{ items, ready, toggle, syncPlayer, error }}>{children}</SavedContext.Provider>;
}

export function useBookmark(item: Bookmark) {
  const game = useGame();
  const bookmark = { ...item, game: item.kind === 'player' ? undefined : item.game ?? game };
  const { items, ready, toggle } = useContext(SavedContext);
  const saved = items.some(row => sameBookmark(row, bookmark));
  return { saved, ready, toggle: () => toggle(bookmark) };
}

export function useSyncSavedPlayer(player: Player | null) {
  const { ready, syncPlayer } = useContext(SavedContext);
  const sync = useRef(syncPlayer);
  sync.current = syncPlayer;
  useEffect(() => {
    if (ready && player) sync.current(player);
  }, [ready, player]);
}

export function StarIcon({ color, filled, size = 22 }: { color: string; filled: boolean; size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
    <Path d="M12 2 15 8.5 22 9.5 17 14.5 18.2 21.5 12 18 5.8 21.5 7 14.5 2 9.5 9 8.5Z"
      stroke={color} strokeWidth={1.8} strokeLinejoin="round" fill={filled ? color : 'none'} />
  </Svg>;
}

export function SaveButton({ item }: { item: Bookmark }) {
  const { saved, ready, toggle } = useBookmark(item);
  return <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Remove from saved' : 'Save ' + item.title}
    accessibilityState={{ selected: saved, disabled: !ready }} disabled={!ready} onPress={toggle}
    style={({ pressed }) => [{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
      pressed && styles.pressed, !ready && styles.disabled]}>
    <StarIcon color={saved ? theme.accent : theme.muted} filled={saved} />
  </Pressable>;
}

export function SavedScreen({ open }: { open: (kind: BookmarkKind, id: string, game: GameKey) => void }) {
  const game = useGame();
  const { items, ready, error } = useContext(SavedContext);
  const [tab, setTab] = useState<SavedTab>('player');
  const title = savedTabs.find(option => option.value === tab)!.label;
  const entries = items.filter(item => (item.kind === 'matchup-chart' || item.kind === 'publication' || item.kind === 'community-tier-post'
    ? 'tier-list' : item.kind) === tab);
  return <ScrollView style={styles.flex} contentContainerStyle={styles.profileScroll}>
    <Text accessibilityRole="header" style={styles.profileTitle}>Saved</Text>
    <CategoryTabs options={savedTabs} selected={tab} onChange={setTab} label="Saved categories" />
    {!!error && <Text style={styles.lossText}>{error}</Text>}
    {!!entries.length && <Panel title={title}>
      {entries.map(item => <View key={`${item.kind}-${gameOf(item)}-${item.id}`} style={styles.dataRow}>
        <Pressable accessibilityRole="link" onPress={() => open(item.kind, item.id, item.kind === 'player' ? game : gameOf(item))}
          style={[styles.profileIdentity, styles.flex]}>
          {item.kind === 'player' && <Avatar tag={item.title} uri={item.image} />}
          {item.kind === 'event' && <RemoteArt uri={item.image} width={36} height={36} />}
          <View style={styles.flex}>
            {item.kind === 'player' ? <PlayerName tag={item.title} prefix={item.detail} /> : <Text style={styles.rowTitle}>{item.title}</Text>}
            {item.kind !== 'player' && <Text style={styles.small}>{[games[gameOf(item)].label, item.detail].filter(Boolean).join(' · ')}</Text>}
          </View>
        </Pressable>
        <SaveButton item={item} />
      </View>)}
    </Panel>}
    {ready && !entries.length && <Text style={styles.muted}>No saved {title.toLowerCase()} yet.</Text>}
  </ScrollView>;
}

export function useSavedPlayers() {
  return useContext(SavedContext).items.filter(item => item.kind === 'player');
}
