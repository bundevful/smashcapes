import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { defaultGame, games, isGame } from '../shared/games.mjs';
import type { GameKey } from '../shared/games.mjs';
import { useGame } from './game';
import { readCacheFile, writeCacheFile } from './cache-storage';
import { Avatar, Button, CategoryTabs, Panel, PlayerName, RemoteArt, styles } from './ui';

const savedTabs = [
  { value: 'player', label: 'Players' },
  { value: 'event', label: 'Events' },
  { value: 'tier-list', label: 'Tier Lists' },
] as const;
type SavedTab = (typeof savedTabs)[number]['value'];
type BookmarkKind = SavedTab | 'matchup-chart' | 'publication';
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
    case 'publication': return /^[a-z0-9][a-z0-9_-]{0,99}$/.test(id);
    default: return false;
  }
}

const gameOf = (item: Bookmark) => item.game ?? defaultGame;
const sameBookmark = (a: Bookmark, b: Bookmark) => a.kind === b.kind && a.id === b.id && gameOf(a) === gameOf(b);

const SavedContext = createContext<{ items: Bookmark[]; ready: boolean; toggle: (item: Bookmark) => void; error: string }>(
  { items: [], ready: false, toggle: () => {}, error: '' },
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
        const entries = data.filter(isBookmark);
        // Keep existing ranking favorites on disk while the feature is hidden.
        legacyRankings.current = data.filter(item => item && typeof item === 'object' && item.kind === 'ranking');
        latest.current = entries;
        setItems(entries);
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
    latest.current = next;
    setItems(next);
    setError('');
    writes.current = writes.current.then(() => writeCacheFile(scope, JSON.stringify([...next, ...legacyRankings.current]))).catch(() => {
      setError('Could not write saved items to this device.');
    });
  }

  return <SavedContext.Provider value={{ items, ready, toggle, error }}>{children}</SavedContext.Provider>;
}

export function SaveButton({ item, label = 'Save' }: { item: Bookmark; label?: string }) {
  const game = useGame();
  const bookmark = { ...item, game: item.game ?? game };
  const { items, ready, toggle } = useContext(SavedContext);
  const saved = items.some(row => sameBookmark(row, bookmark));
  return <Button label={saved ? '★ Saved' : `☆ ${label}`} disabled={!ready} onPress={() => toggle(bookmark)} />;
}

export function SavedScreen({ open }: { open: (kind: BookmarkKind, id: string, game: GameKey) => void }) {
  const { items, ready, toggle, error } = useContext(SavedContext);
  const [tab, setTab] = useState<SavedTab>('player');
  const title = savedTabs.find(option => option.value === tab)!.label;
  const entries = items.filter(item => (item.kind === 'matchup-chart' || item.kind === 'publication' ? 'tier-list' : item.kind) === tab);
  return <ScrollView style={styles.flex} contentContainerStyle={styles.profileScroll}>
    <Text accessibilityRole="header" style={styles.profileTitle}>Saved</Text>
    <CategoryTabs options={savedTabs} selected={tab} onChange={setTab} label="Saved categories" />
    {!!error && <Text style={styles.lossText}>{error}</Text>}
    {!!entries.length && <Panel title={title}>
      {entries.map(item => <View key={`${item.kind}-${gameOf(item)}-${item.id}`} style={styles.dataRow}>
        <Pressable accessibilityRole="link" onPress={() => open(item.kind, item.id, gameOf(item))}
          style={[styles.profileIdentity, styles.flex]}>
          {item.kind === 'player' && <Avatar tag={item.title} uri={item.image} />}
          {item.kind === 'event' && <RemoteArt uri={item.image} width={36} height={36} />}
          <View style={styles.flex}>
            {item.kind === 'player' ? <PlayerName tag={item.title} prefix={item.detail} /> : <Text style={styles.rowTitle}>{item.title}</Text>}
            <Text style={styles.small}>{[games[gameOf(item)].label, item.kind === 'player' ? '' : item.detail].filter(Boolean).join(' · ')}</Text>
          </View>
        </Pressable>
        <Button label="Remove" onPress={() => toggle(item)} />
      </View>)}
    </Panel>}
    {ready && !entries.length && <Text style={styles.muted}>No saved {title.toLowerCase()} yet.</Text>}
  </ScrollView>;
}

export function useSavedPlayers() {
  const game = useGame();
  return useContext(SavedContext).items.filter(item => item.kind === 'player' && gameOf(item) === game);
}
