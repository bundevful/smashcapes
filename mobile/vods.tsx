import type { TrackRequest } from './page-refresh';
import { games } from '../shared/games.mjs';
import React, { useMemo, useState } from 'react';
import { Linking, Platform, Pressable, Text, TextInput, View } from 'react-native';
import type { Period, Venue } from './api';
import type { ImportedEvent } from '../shared/startgg.mjs';
import { findPlayerVods } from '../shared/vods.mjs';
import type { VodSet } from '../shared/vods.mjs';
import { Button, Dropdown, Panel, RemoteArt, showDate, styles, theme } from './ui';
import { useGame } from './game';
import { useVodChannels } from './vod-channels';
import { saveYouTubeKey, useVodSearch, useYouTubeKey } from './youtube-search';

export const vodUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export function ReplayPreview({ url, videoId, title, detail, label }: {
  url: string; videoId?: string; title: string; detail?: string; label?: string;
}) {
  return <Pressable accessibilityRole="link" accessibilityLabel={label ?? title}
    onPress={() => { void Linking.openURL(url).catch(console.warn); }}
    style={({ pressed }) => pressed && styles.pressed}>
    {!!videoId && <View style={{ aspectRatio: 16 / 9, width: '100%' }}>
      <RemoteArt uri={`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`} width="100%" height="100%" />
    </View>}
    <View style={{ padding: 10, gap: 4 }}>
      <Text style={styles.rowTitle}>{title}</Text>
      {!!detail && <Text style={styles.small}>{detail}</Text>}
    </View>
  </Pressable>;
}

export function ProfileVods({ playerId, playerTag, events, period, venue, active, refreshSince, openSet, track }: {
  playerId: string; playerTag: string; events: ImportedEvent[]; period: Period; venue: Venue;
  active: boolean; refreshSince: number; track: TrackRequest; openSet: (id: string) => void;
}) {
  const game = useGame();
  const { policy, loading: loadingChannels } = useVodChannels(game, active, refreshSince);
  const vodChannels = policy.channels;
  const [selected, setSelected] = useState('');
  const [draftKey, setDraftKey] = useState('');
  const [keyError, setKeyError] = useState('');
  const [editingKey, setEditingKey] = useState(false);
  const web = Platform.OS === 'web';
  const key = useYouTubeKey();
  const history = useMemo(() => {
    const since = Date.now() / 1000 - (period === 'quarter' ? 90 : 365) * 86400;
    return events.filter(event => (period === 'all' || event.at >= since) &&
      (venue === 'all' || event.online === (venue === 'online')));
  }, [events, period, venue]);
  const tournaments = [...new Set(history.map(event => event.tournament).filter(Boolean))];
  const eventFilter = tournaments.includes(selected) ? selected : '';
  const scope = eventFilter ? [eventFilter] : tournaments.slice(0, web ? 2 : 3);
  const queries = [...Object.keys(vodChannels).map(channel => ({
    channel,
    text: [eventFilter, playerTag, policy.sharedGames?.[channel] ? '' : games[game].vodSearchName].filter(Boolean).join(' '),
  })),
    ...scope.map(event => [event, playerTag, games[game].vodSearchName].filter(Boolean).join(' '))];
  const replaySearch = useVodSearch(queries, active && !loadingChannels, policy, refreshSince, track);
  const rows = useMemo(() => {
    const sets: VodSet[] = [];
    for (const event of history) {
      if (eventFilter && event.tournament !== eventFilter) continue;
      const entrants = new Map(event.entrants.map(entrant => [entrant.id, entrant]));
      for (const set of event.sets) {
        const first = entrants.get(set.a);
        const second = entrants.get(set.b);
        if (!first || !second || (first.playerId !== playerId && second.playerId !== playerId)) continue;
        sets.push({ id: set.id, at: set.at, event: event.tournament, round: set.round,
          players: [first, second].map(entrant => [entrant.tag, entrant.alias].filter(Boolean)) });
      }
    }
    const aliases = new Set([playerTag]);
    for (const event of history) {
      const player = event.entrants.find(entrant => entrant.playerId === playerId);
      if (player?.alias) aliases.add(player.alias);
    }
    return findPlayerVods(replaySearch.videos, sets, [...aliases], {
      event: eventFilter, allowUnknownEvents: period === 'all' && venue === 'all',
    });
  }, [eventFilter, history, period, playerId, playerTag, replaySearch.videos, venue]);

  async function saveKey() {
    setKeyError('');
    try {
      await saveYouTubeKey(draftKey);
      setDraftKey('');
      setEditingKey(false);
    } catch {
      setKeyError('Could not store the API key in this browser.');
    }
  }

  return <Panel title="VODs">
    {web && (!key || editingKey) && <View style={styles.fighter}>
      <Text style={styles.small}>Add a YouTube Data API key to search directly from this browser.</Text>
      <TextInput accessibilityLabel="YouTube Data API key" placeholder="YouTube Data API key"
        placeholderTextColor={theme.muted} secureTextEntry autoCapitalize="none" autoCorrect={false}
        value={draftKey} onChangeText={setDraftKey} style={styles.modalInput} />
      <View style={styles.wrap}>
        <Button label="Save key" disabled={!draftKey.trim()} onPress={() => { void saveKey(); }} />
        {!!key && <Button label="Cancel" onPress={() => setEditingKey(false)} />}
      </View>
      {!!keyError && <Text style={styles.lossText}>{keyError}</Text>}
    </View>}
    {(!web || !!key) && <>
      <View style={styles.wrap}>
        {!!tournaments.length && <Dropdown label="Search tournament" selected={eventFilter} onChange={setSelected}
          options={[{ value: '', label: 'All tournaments' }, ...tournaments.map(event => ({ value: event, label: event }))]} />}
        {web && !editingKey && <Button label="Change YouTube key" onPress={() => setEditingKey(true)} />}
      </View>
      {(loadingChannels || replaySearch.loading) && <Text accessibilityLiveRegion="polite" style={styles.muted}>Searching the approved channels…</Text>}
      {replaySearch.error && <Text style={styles.lossText}>YouTube search is unavailable. Try reopening VODs in a moment.</Text>}
      {!rows.length && !loadingChannels && !replaySearch.loading && !replaySearch.error &&
        <Text style={styles.muted}>{!Object.keys(vodChannels).length ? 'No approved channels available for this game.' :
          tournaments.length ? 'No matching replays found for these tournaments.' : 'No matching replays found on the approved channels.'}</Text>}
    </>}
    {rows.map(({ video, event, at, match }) => <View key={video[0]} style={styles.panel}>
      <ReplayPreview url={vodUrl(video[0])} videoId={video[0]} label={video[2]}
        title={match ? match.players.map(names => names[0]).join(' vs. ') : video[2]}
        detail={[event, match?.round, showDate(at), vodChannels[video[1]]].filter(Boolean).join(' · ')} />
      {!!match && <Pressable accessibilityRole="link" onPress={() => openSet(match.id)}
        style={{ paddingHorizontal: 10, paddingBottom: 10, alignSelf: 'flex-start' }}>
        <Text style={styles.accent}>View set ›</Text>
      </Pressable>}
    </View>)}
  </Panel>;
}
