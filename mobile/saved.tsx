import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { readCacheFile, writeCacheFile } from './cache-storage';
import { Avatar, Button, Panel, RemoteArt, styles } from './ui';

const bookmarkSections = {
  player: 'Players',
  event: 'Events',
  'tier-list': 'Tier Lists',
  'matchup-chart': 'Matchup Charts',
  publication: 'Publications',
} as const;
type BookmarkKind = keyof typeof bookmarkSections;
type Bookmark = { id: string; title: string; image?: string; detail?: string; kind: BookmarkKind };

function isBookmark(item: unknown): item is Bookmark {
  if (!item || typeof item !== 'object') return false;
  const { kind, id, title, detail, image } = item as Partial<Bookmark>;
  if (typeof id !== 'string' || typeof title !== 'string' ||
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

const SavedContext = createContext<{ items: Bookmark[]; ready: boolean; toggle: (item: Bookmark) => void; error: string }>(
  { items: [], ready: false, toggle: () => {}, error: '' },
);

export function SavedProvider({ accountId, children }: { accountId: string; children: React.ReactNode }) {
  const scope = `saved-${accountId}`;
  const [items, setItems] = useState<Bookmark[]>([]);
  const latest = useRef<Bookmark[]>([]);
  const writes = useRef(Promise.resolve());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void readCacheFile(scope).then(raw => {
      const data = raw ? JSON.parse(raw) : [];
      if (active && Array.isArray(data)) {
        const entries = data.filter(isBookmark);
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
    const existing = latest.current.some(row => row.id === item.id && row.kind === item.kind);
    const next = existing
      ? latest.current.filter(row => row.id !== item.id || row.kind !== item.kind)
      : [item, ...latest.current];
    latest.current = next;
    setItems(next);
    setError('');
    writes.current = writes.current.then(() => writeCacheFile(scope, JSON.stringify(next))).catch(() => {
      setError('Could not write saved items to this device.');
    });
  }

  return <SavedContext.Provider value={{ items, ready, toggle, error }}>{children}</SavedContext.Provider>;
}

export function SaveButton({ item, label = 'Save' }: { item: Bookmark; label?: string }) {
  const { items, ready, toggle } = useContext(SavedContext);
  const saved = items.some(row => row.id === item.id && row.kind === item.kind);
  return <Button label={saved ? '★ Saved' : `☆ ${label}`} disabled={!ready} onPress={() => toggle(item)} />;
}

export function SavedScreen({ open }: { open: (kind: BookmarkKind, id: string) => void }) {
  const { items, ready, toggle, error } = useContext(SavedContext);
  return <ScrollView style={styles.flex} contentContainerStyle={styles.profileScroll}>
    <Text accessibilityRole="header" style={styles.profileTitle}>Saved</Text>
    {!!error && <Text style={styles.lossText}>{error}</Text>}
    {ready && !items.length && <Text style={styles.muted}>Save players, events, tier lists, and matchup charts to find them here.</Text>}
    {(Object.keys(bookmarkSections) as BookmarkKind[]).map(kind => {
      const entries = items.filter(item => item.kind === kind);
      return entries.length > 0 && <Panel key={kind} title={bookmarkSections[kind]}>
        {entries.map(item => <View key={item.id} style={styles.dataRow}>
          <Pressable accessibilityRole="link" onPress={() => open(kind, item.id)}
            style={[styles.profileIdentity, styles.flex]}>
            {kind === 'player' && <Avatar tag={item.title} uri={item.image} />}
            {kind === 'event' && <RemoteArt uri={item.image} width={36} height={36} />}
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>{item.title}</Text>
              {!!item.detail && <Text style={styles.small}>{item.detail}</Text>}
            </View>
          </Pressable>
          <Button label="Remove" onPress={() => toggle(item)} />
        </View>)}
      </Panel>;
    })}
  </ScrollView>;
}

export function useSavedPlayers() {
  return useContext(SavedContext).items.filter(item => item.kind === 'player');
}
