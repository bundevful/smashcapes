import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { pickImage } from '../shared/media.mjs';
import type { Request } from '../shared/startgg.mjs';
import { Avatar, styles } from './ui';

type Author = { playerId: string; avatar?: string };
type User = { player?: { id?: string | number }; images?: { url: string; type?: string }[] };

export function useTierAuthors(postIds: string[], request: Request) {
  const ids = [...new Set(postIds.map(id => id.split('-')[0]).filter(id => /^\d{1,18}$/.test(id)))].sort().join(',');
  const [authors, setAuthors] = useState<Record<string, Author>>({});
  const resolved = useRef<Record<string, Author>>({});
  useEffect(() => {
    let current = true;
    const missing = ids.split(',').filter(id => id && !resolved.current[id]);
    const batches = Array.from({ length: Math.ceil(missing.length / 20) }, (_, i) => missing.slice(i * 20, (i + 1) * 20));
    for (const batch of batches) {
      const inputs = batch.map((_, i) => `$id${i}: ID!`).join(', ');
      const fields = batch.map((_, i) => `u${i}: user(id: $id${i}) { player { id } images { url type } }`).join('\n');
      const variables = Object.fromEntries(batch.map((id, i) => [`id${i}`, id]));
      void request(`query SmashcapesTierAuthors(${inputs}) { ${fields} }`, variables).then(raw => {
        if (!current) return;
        const result = raw as Record<string, User | null>;
        const next = Object.fromEntries(batch.map((id, i) => {
          const user = result?.[`u${i}`];
          const player = String(user?.player?.id ?? '');
          return [id, { playerId: /^\d{1,18}$/.test(player) ? player : '', avatar: pickImage(user?.images, ['profile', 'avatar']) }];
        }));
        resolved.current = { ...resolved.current, ...next };
        setAuthors(resolved.current);
      }).catch(() => {});
    }
    return () => { current = false; };
  }, [ids, request]);
  return authors;
}

export function TierAuthor({ tag, author, openPlayer, compact = false }: {
  tag: string; author?: Author; openPlayer?: (id: string) => void; compact?: boolean;
}) {
  const authorId = author?.playerId;
  const identity = <><Avatar tag={tag} uri={author?.avatar} size={compact ? 22 : undefined} />
    <Text numberOfLines={1} style={[styles.small, local.name]}>{tag}</Text></>;
  return authorId && openPlayer ? <Pressable accessibilityRole="link" accessibilityLabel={`Open ${tag}'s profile`}
    onPress={() => openPlayer(authorId)} style={({ pressed }) => [local.byline, pressed && styles.pressed]}>{identity}</Pressable>
    : <View style={local.byline} pointerEvents="none">{identity}</View>;
}

const local = StyleSheet.create({
  byline: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'center', flexShrink: 1, maxWidth: '100%' },
  name: { flexShrink: 1 },
});
