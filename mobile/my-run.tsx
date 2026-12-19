import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { readMyRun } from '../shared/account-data.mjs';
import type { MyEntry, RunSet } from '../shared/account-data.mjs';
import type { CachedRequest } from './query-cache';
import { Button, Message, Panel, PlayerName, count, styles } from './ui';

function opponentOf(set: RunSet, myId: string) {
  const rival = set.slots.find(slot => slot.entrant && slot.entrant.id !== myId)?.entrant;
  const player = rival?.players.length === 1 ? rival.players[0] : undefined;
  return { name: player?.tag || rival?.name || 'Awaiting entrant', prefix: player?.prefix, playerId: player?.id ?? '' };
}

export function MyRun({ entry, id, revision, request, openScout, openSet, openPool }: {
  entry: MyEntry; id: string; revision: number; request: CachedRequest;
  openScout: (id: string) => void; openSet: (id: string) => void; openPool: (pool: string) => void;
}) {
  const [run, setRun] = useState<Awaited<ReturnType<typeof readMyRun>> | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setError('');
    void readMyRun(request, id, entry.id, () => !current).then(data => { if (current) setRun(data); })
      .catch(err => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [request, id, entry.id, revision, retry]);

  const next = run?.next;
  const opponent = next ? opponentOf(next, entry.id) : null;
  return <View style={styles.sections}>
    <Panel title="My run" detail={entry.placement ? `Placed #${entry.placement}` : undefined}>
      {!!entry.seed && <Text style={styles.rowTitle}>Seed #{entry.seed}</Text>}
      {entry.pools.map((pool, index) => <Pressable key={`${pool.id}-${index}`} accessibilityRole="link"
        style={styles.dataRow} onPress={() => openPool(pool.id)}>
        <Text style={[styles.text, styles.flex]}>{[pool.phase, `Pool ${pool.identifier}`, pool.seed ? `Seed #${pool.seed}` : '']
          .filter(Boolean).join(' · ')}</Text><Text style={styles.accent}>›</Text>
      </Pressable>)}
      {!entry.seed && !entry.pools.length && <Text style={styles.muted}>Registered</Text>}
    </Panel>
    {!!error && <Message title="Could not load your sets" detail={error} action={() => setRetry(value => value + 1)} />}
    {!run && !error && <Message title="Loading your run" loading />}
    {!!next && !!opponent && <Panel title={next.state === 2 ? 'Set in progress' : 'Next scheduled set'}>
      <PlayerName tag={opponent.name} prefix={opponent.prefix} />
      <Text style={styles.small}>{[next.label, next.pool ? `Pool ${next.pool.identifier}` : '',
        next.station ? `Station ${next.station}` : ''].filter(Boolean).join(' · ')}</Text>
      <View style={styles.wrap}>
        {!!opponent.playerId && <Button label="Scout opponent" onPress={() => openScout(opponent.playerId)} />}
        {/^[0-9]+$/.test(next.id) && <Button label="Open set" onPress={() => openSet(next.id)} />}
      </View>
    </Panel>}
    {!!run && <Panel title="Completed sets" detail={count(run.played.length, 'set')}>
      {!run.played.length && <Text style={styles.muted}>No completed sets yet.</Text>}
      {run.played.map(set => {
        const opponent = opponentOf(set, entry.id);
        return <Pressable key={set.id} accessibilityRole="link"
        accessibilityLabel={`Open set against ${[opponent.prefix, opponent.name].filter(Boolean).join(' ')}`} onPress={() => openSet(set.id)} style={styles.dataRow}>
        <Text style={[styles.outcome, set.winner === entry.id ? styles.win : styles.loss]}>{set.winner === entry.id ? 'W' : 'L'}</Text>
        <View style={styles.flex}>
          <PlayerName tag={opponent.name} prefix={opponent.prefix} />
          {!!set.label && <Text style={styles.small}>{set.label}</Text>}
        </View>
        {!!set.score && <Text style={styles.number}>{set.score}</Text>}
      </Pressable>;
      })}
    </Panel>}
  </View>;
}
