import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { readCacheFile, writeCacheFile } from './cache-storage';
import { Avatar, Button, Panel, RemoteArt, styles } from './ui';

type Bookmark = { id: string; title: string; image?: string; detail?: string; kind: 'player' | 'event' };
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
        const entries = data.filter((item): item is Bookmark => item && typeof item.id === 'string' &&
          /^\d{1,18}$/.test(item.id) && typeof item.title === 'string' && (item.kind === 'player' || item.kind === 'event') &&
          (item.detail == null || typeof item.detail === 'string') && (item.image == null || typeof item.image === 'string'));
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

export function SaveButton({ item }: { item: Bookmark }) {
  const { items, ready, toggle } = useContext(SavedContext);
  const saved = items.some(row => row.id === item.id && row.kind === item.kind);
  return <Button label={saved ? '★ Saved' : '☆ Save'} disabled={!ready} onPress={() => toggle(item)} />;
}

export function SavedScreen({ openPlayer, openEvent }: { openPlayer: (id: string) => void; openEvent: (id: string) => void }) {
  const { items, ready, toggle, error } = useContext(SavedContext);
  return <ScrollView style={styles.flex} contentContainerStyle={styles.profileScroll}>
    <Text accessibilityRole="header" style={styles.profileTitle}>Saved</Text>
    {!!error && <Text style={styles.lossText}>{error}</Text>}
    {ready && !items.length && <Text style={styles.muted}>Save players and events to find them here.</Text>}
    {(['player', 'event'] as const).map(kind => {
      const entries = items.filter(item => item.kind === kind);
      return entries.length > 0 && <Panel key={kind} title={kind === 'player' ? 'Players' : 'Events'}>
        {entries.map(item => <View key={item.id} style={styles.dataRow}>
          <Pressable accessibilityRole="link" onPress={() => (kind === 'player' ? openPlayer : openEvent)(item.id)}
            style={[styles.profileIdentity, styles.flex]}>
            {kind === 'player' ? <Avatar tag={item.title} uri={item.image} /> : <RemoteArt uri={item.image} width={36} height={36} />}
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
