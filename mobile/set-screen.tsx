import { games } from '../shared/games.mjs';
import type { GameKey } from '../shared/games.mjs';
import { GameLogo, useGame } from './game';
import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { readSetDetails } from '../shared/account-data.mjs';
import type { DetailedSet } from '../shared/account-data.mjs';
import { usePageRefresh, useReload } from './page-refresh';
import type { CachedRequest } from './query-cache';
import { findSetVod } from '../shared/vods.mjs';
import { ReplayPreview, vodUrl } from './vods';
import { useVodChannels } from './vod-channels';
import { useVodSearch } from './youtube-search';
import { Button, FighterArt, Message, Panel, PlayerName, showDate, styles } from './ui';

function safeVod(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function SetScreen({ id, active, request, openPlayer, openEvent }: {
  id: string; active: boolean; request: CachedRequest; openPlayer: (id: string) => void; openEvent: (id: string, game?: GameKey) => void;
}) {
  const game = useGame();
  const [details, setDetails] = useState<DetailedSet | null>(null);
  const [error, setError] = useState('');
  const { revision, reload, track } = useReload();
  const [vodRefresh, setVodRefresh] = useState(0);
  useEffect(() => {
    let current = true;
    setError('');
    void track(readSetDetails(request, id)).then(result => { if (current) setDetails(result); })
      .catch(err => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [id, request, revision]);
  usePageRefresh(active, () => {
    return request.invalidate({ SmashcapesSetDetails: { id } }).then(() => {
      setVodRefresh(Date.now());
      return reload();
    });
  });
  const reportedVod = safeVod(details?.vod ?? '');
  const candidate = details?.state === 3 && !reportedVod ? {
    id, event: details.tournament || details.eventName, round: details.label,
    at: details.completedAt ?? 0,
    players: details.slots.map(slot => [
      ...(slot.entrant?.players.map(player => player.tag) ?? []), slot.entrant?.name ?? '',
    ].filter(Boolean)),
  } : null;
  const query = candidate?.players.length === 2 && candidate.players.every(names => names.length) ?
    [candidate.event, ...candidate.players.map(names => names[0]), games[details?.game ?? game].vodSearchName].filter(Boolean).join(' ') : '';
  const { policy, loading } = useVodChannels(details?.game ?? game, active && !!query, vodRefresh);
  const { videos } = useVodSearch(query ? [query] : [], active && !loading, policy, vodRefresh, track);
  const replay = candidate ? findSetVod(videos, candidate) : undefined;
  const vod = reportedVod || (replay ? vodUrl(replay[0]) : '');
  const video = /^(?:https:\/\/(?:www\.|m\.)?youtube\.com\/watch\?(?:[^#]*&)?v=|https:\/\/youtu\.be\/)([\w-]{11})(?:[?&#]|$)/i.exec(vod)?.[1];

  return <ScrollView style={styles.flex} contentContainerStyle={styles.profileScroll}>
    {!!error && <Message title="Could not load this set" detail={error} />}
    {!details && !error && <Message title="Loading set" loading />}
    {!!details && <>
      <View style={styles.hero}>
        <GameLogo game={details.game} />
        <Text accessibilityRole="header" style={styles.profileTitle}>{details.label || 'Set details'}</Text>
        <Text style={styles.muted}>{[details.tournament, details.eventName, showDate(details.completedAt || details.startedAt || 0)]
          .filter(Boolean).join(' · ')}</Text>
        <Text style={styles.small}>{[
          details.bestOf ? `Best of ${details.bestOf}` : '',
          details.station ? `Station ${details.station}` : '',
          details.state === 2 ? 'In progress' : details.state === 3 ? 'Completed' : '',
        ].filter(Boolean).join(' · ')}</Text>
        <View style={styles.wrap}>
          <Button label="Open event" onPress={() => openEvent(details.eventId, details.game)} />
        </View>
      </View>
      {!!vod && <View style={styles.panel}>
        <ReplayPreview url={vod} videoId={video} title={replay?.[2] || details.label || 'Set replay'} label="Open set replay" />
      </View>}
      <Panel title="Set score" detail={details.score}>
        {details.slots.map((slot, index) => {
          const entrant = slot.entrant;
          const player = entrant?.players.length === 1 ? entrant.players[0] : undefined;
          return <View key={index} style={styles.dataRow}>
            <View style={styles.flex}>
              <PlayerName tag={player?.tag || entrant?.name || 'Awaiting entrant'} prefix={player?.prefix}
                style={entrant?.id === details.winner ? styles.accent : styles.rowTitle} />
              {entrant?.id === details.winner && <Text style={styles.small}>Winner</Text>}
            </View>
            {!!player?.id && <Button label="Profile" onPress={() => openPlayer(player.id)} />}
            {slot.score != null && <Text style={styles.number}>{slot.score < 0 ? 'DQ' : slot.score}</Text>}
          </View>;
        })}
      </Panel>
      {details.games.length > 0 && <Panel title="Game by game">
        {details.games.map(game => <View key={game.id || game.order} style={styles.fighter}>
          <Text style={styles.rowTitle}>Game {game.order}{game.stage ? ` · ${game.stage}` : ''}</Text>
          {details.slots.map((slot, index) => {
            const entrant = slot.entrant;
            if (!entrant) return null;
            const player = entrant.players.length === 1 ? entrant.players[0] : undefined;
            const picks = game.picks.filter(pick => pick.entrant === entrant.id);
            const stocks = game.stocks[index];
            return <View key={entrant.id} style={styles.dataRow}>
              {picks.map((pick, pickIndex) => <FighterArt key={pickIndex} name={pick.name} size={28} framed={false} />)}
              <View style={styles.flex}>
                <PlayerName tag={player?.tag || entrant.name} prefix={player?.prefix}
                  style={entrant.id === game.winner ? styles.accent : styles.text} suffix={entrant.id === game.winner ? ' · Won' : ''} />
                {!!picks.length && <Text style={styles.small}>{picks.map(pick => pick.name).join(' / ')}</Text>}
              </View>
              {stocks != null && stocks >= 0 && <Text style={styles.small}>{stocks} {stocks === 1 ? 'stock' : 'stocks'}</Text>}
            </View>;
          })}
        </View>)}
      </Panel>}
    </>}
  </ScrollView>;
}
