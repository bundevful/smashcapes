import { useGame } from './game';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { Period, Player, Profile, SetResult, Venue } from './api';
import { buildDirectory, deviceProfile, mergeEvents } from '../shared/device-index.mjs';
import { playerLookup, readPlayerHistory } from '../shared/player-history.mjs';
import type { ImportedEvent } from '../shared/startgg.mjs';
import { usePageRefresh } from './page-refresh';
import { emptyHistoryLabel, hasPlayedSets, periods, venues } from './profile-filters';
import type { CachedRequest } from './query-cache';
import { useSavedPlayers } from './saved';
import { FighterLink } from './fighter-screens';
import { Avatar, Button, Dropdown, FighterArt, Message, Panel, PlayerName, count, percent, record, showDate, styles, theme } from './ui';

export function SetRow({ set, openSet }: { set: SetResult; openSet: (id: string) => void }) {
  return <Pressable accessibilityRole="link" accessibilityLabel={`Open set against ${set.opponent} at ${set.event}`}
    onPress={() => openSet(set.id)} style={({ pressed }) => [styles.dataRow, pressed && styles.pressed]}>
    <Text style={[styles.outcome, set.won ? styles.win : styles.loss]}>{set.won ? 'W' : 'L'}</Text>
    <View style={styles.flex}>
      <PlayerName tag={set.opponent} prefix={set.opponentPrefix} />
      <Text style={styles.small}>{[set.event, set.round, showDate(set.at)].filter(Boolean).join(' · ')}</Text>
    </View>
    {!!set.score && <Text style={styles.number}>{set.score}</Text>}
  </Pressable>;
}

export function Scout({ profile, viewerId, viewerMain, openSet, openFighter }: {
  profile: Profile; viewerId?: string; viewerMain?: string; openSet: (id: string) => void; openFighter: (id: string) => void;
}) {
  const ownProfile = viewerId === profile.player.id;
  const versusYou = ownProfile ? undefined : profile.opponents.find(row => row.id === viewerId);
  const versusMain = ownProfile || !viewerMain ? undefined : profile.against.find(row => row.id === viewerMain);
  const recent = profile.sets.slice(0, 10);
  const wins = recent.filter(set => set.won).length;
  const picks = profile.recentCharacters.reduce((total, fighter) => total + fighter.picks, 0);

  return <View style={styles.sections}>
    {(!!versusYou || !!versusMain) && <Panel title="Against you">
      {!!versusYou && <View style={styles.spaceBetween}>
        <Text style={[styles.text, styles.flex]}>{profile.player.tag} vs. you · {count(versusYou.wins + versusYou.losses, 'set')}</Text>
        <Text style={styles.number}>{record(versusYou)}</Text>
      </View>}
      {!!versusMain && <View style={styles.spaceBetween}>
        <FighterLink name={versusMain.name} openFighter={openFighter} />
        <Text style={[styles.text, styles.flex]}>vs. {versusMain.name} · {count(versusMain.wins + versusMain.losses, 'recorded game')}</Text>
        <Text style={styles.number}>{record(versusMain)}</Text>
      </View>}
    </Panel>}
    {!!picks && <Panel title="Recent characters" detail={`${count(picks, 'pick')} in the last ${count(recent.length, 'set')}`}>
      {profile.recentCharacters.map(fighter => <View key={fighter.name} style={styles.spaceBetween}>
        <FighterLink name={fighter.name} openFighter={openFighter} />
        <Text style={[styles.text, styles.flex]}>{fighter.name}</Text>
        <Text style={styles.small}>{count(fighter.picks, 'pick')}</Text>
        <Text style={styles.rate}>{percent(fighter.picks, picks)}</Text>
      </View>)}
    </Panel>}
    <Panel title="Recent form" detail={`${wins} W · ${recent.length - wins} L`}>
      {recent.map(set => <SetRow key={set.id} set={set} openSet={openSet} />)}
      {!recent.length && <Text style={styles.muted}>No sets match these filters.</Text>}
    </Panel>
  </View>;
}

const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' });

export function Trends({ profile, openEvent }: { profile: Profile; openEvent: (id: string) => void }) {
  const chronological = [...profile.sets].reverse();
  const windows = chronological.flatMap((set, index) => {
    if (index !== chronological.length - 1 && (index + 1) % 5 !== 0) return [];
    const sample = chronological.slice(Math.max(0, index - 9), index + 1);
    return [{ set, size: sample.length, wins: sample.filter(row => row.won).length }];
  }).slice(-12);
  const placements = profile.events.filter(event => event.placement && event.placement > 0).slice(0, 10);

  return <View style={styles.sections}>
    {!!windows.length && <Panel title="Rolling set win rate" detail="Up to 10 sets per point">
      <View style={{ height: 119, flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
        {windows.map(({ set, size, wins }) => <View key={set.id} accessible
          accessibilityLabel={`${showDate(set.at)}, ${percent(wins, size)} over ${count(size, 'set')}`}
          style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
          <View style={{ height: `${Math.max(2, 100 * wins / size)}%`, borderRadius: 4, backgroundColor: theme.accent }} />
        </View>)}
      </View>
      <View style={styles.spaceBetween}>
        <Text style={styles.small}>{showDate(windows[0].set.at)}</Text>
        <Text style={styles.number}>{percent(windows.at(-1)!.wins, windows.at(-1)!.size)}</Text>
        <Text style={styles.small}>{showDate(windows.at(-1)!.set.at)}</Text>
      </View>
    </Panel>}
    {!!profile.characterMonths.length && <Panel title="Character usage by month">
      {profile.characterMonths.map(month => <View key={month.month} style={styles.fighter}>
        <Text style={styles.rowTitle}>{monthFormat.format(new Date(`${month.month}-01T00:00:00Z`))}</Text>
        <View style={styles.wrap}>
          {month.picks.slice(0, 3).map(pick => <View key={pick.name} style={styles.wrap}>
            <FighterArt name={pick.name} size={24} framed={false} />
            <Text style={styles.small}>{pick.name} · {count(pick.count, 'pick')}</Text>
          </View>)}
        </View>
      </View>)}
    </Panel>}
    {!!placements.length && <Panel title="Recent placements">
      {placements.map(event => <Pressable key={event.id} accessibilityRole="link" onPress={() => openEvent(event.id)} style={styles.dataRow}>
        <View style={styles.flex}>
          <Text style={styles.rowTitle}>{event.tournament}</Text>
          <Text style={styles.small}>{[showDate(event.at), event.seed ? `Seed #${event.seed}` : ''].filter(Boolean).join(' · ')}</Text>
        </View>
        <Text style={styles.number}>#{event.placement}</Text>
      </Pressable>)}
    </Panel>}
    {!windows.length && <Text style={styles.muted}>No sets match these filters.</Text>}
  </View>;
}

type History = { player: Player; events: ImportedEvent[]; nextPage: number | null };
export function CompareScreen({ id, viewer, active, request, openEvent, openSet }: {
  id: string; viewer: Player | null; active: boolean; request: CachedRequest;
  openEvent: (id: string) => void; openSet: (id: string) => void;
}) {
  const game = useGame();
  const [left, setLeft] = useState<History | null>(null);
  const [right, setRight] = useState<History | null>(null);
  const [query, setQuery] = useState('');
  const [candidate, setCandidate] = useState<ReturnType<typeof playerLookup>>(viewer && id !== viewer.id ? { id: viewer.id } : null);
  const [period, setPeriod] = useState<Period>('all');
  const [venue, setVenue] = useState<Venue>('all');
  const [issue, setIssue] = useState(0);
  const [leftError, setLeftError] = useState('');
  const [rightError, setRightError] = useState('');
  const [searchError, setSearchError] = useState('');
  const [olderError, setOlderError] = useState('');
  const [readingOlder, setReadingOlder] = useState(false);
  const saved = useSavedPlayers();
  useEffect(() => {
    let current = true;
    setLeftError('');
    void readPlayerHistory(request, { id }, 1, game).then(data => { if (current) setLeft(data); })
      .catch(err => { if (current) setLeftError(err.message); });
    return () => { current = false; };
  }, [id, request, issue, game]);
  useEffect(() => {
    if (!candidate) return;
    let current = true;
    setRight(null);
    setRightError('');
    void readPlayerHistory(request, candidate, 1, game).then(data => {
      if (!current) return;
      if (data.player.id === id) setRightError('Choose a different player to compare.');
      else setRight(data);
    }).catch(err => { if (current) setRightError(err.message); });
    return () => { current = false; };
  }, [candidate, id, request, issue, game]);
  usePageRefresh(active, () => {
    void request.invalidate({ SmashcapesHistory: { id }, SmashcapesUltimateHistory: { id }, SmashcapesGameHistory: { id } })
      .then(() => right ? request.invalidate({
        SmashcapesHistory: { id: right.player.id }, SmashcapesUltimateHistory: { id: right.player.id }, SmashcapesGameHistory: { id: right.player.id },
      }) : undefined).then(() => setIssue(value => value + 1));
  });

  async function loadOlder() {
    if (readingOlder) return;
    setReadingOlder(true);
    setOlderError('');
    const samples = [
      { history: left, update: setLeft },
      { history: right, update: setRight },
    ];
    const results = await Promise.allSettled(samples.map(async ({ history, update }) => {
      if (!history?.nextPage) return;
      const older = await readPlayerHistory(request, { id: history.player.id }, history.nextPage, game);
      update(current => current === history ? {
        ...history, nextPage: older.nextPage, events: mergeEvents(history.events, older.events),
      } : current);
    }));
    if (results.some(result => result.status === 'rejected')) setOlderError('Some older sets could not be loaded. Try again.');
    setReadingOlder(false);
  }

  function lookup() {
    const player = playerLookup(query);
    setSearchError(player ? '' : 'Enter a start.gg player ID or profile link.');
    if (player) setCandidate(player);
  }

  const all = mergeEvents(left?.events ?? [], right?.events ?? []);
  const directory = buildDirectory(all);
  const a = deviceProfile(all, directory, id, period, venue);
  const b = right ? deviceProfile(all, directory, right.player.id, period, venue) : null;
  const historyLabel = (person: History, profile: Profile | null) => {
    if (hasPlayedSets(profile)) return `${record(profile)} · ${percent(profile.wins, profile.wins + profile.losses)}`;
    const hasOtherSets = (period !== 'all' || venue !== 'all') &&
      hasPlayedSets(deviceProfile(all, directory, person.player.id, 'all', 'all'));
    return emptyHistoryLabel(game, hasOtherSets, person.nextPage !== null);
  };
  const opponentChoices = [...new Map([
    ...(viewer ? [{ id: viewer.id, title: viewer.tag, prefix: viewer.prefix }] : []),
    ...saved.map(item => ({ id: item.id, title: item.title, prefix: item.detail })),
    ...(a?.opponents.slice(0, 12).map(opponent => ({ id: opponent.id, title: opponent.name, prefix: opponent.prefix })) ?? []),
  ].filter(item => item.id !== id).map(item => [item.id, item])).values()];
  const head = a?.opponents.find(opponent => opponent.id === right?.player.id);
  const rightOpponents = new Map(b?.opponents.map(opponent => [opponent.id, opponent]));
  const common = a?.opponents.filter(opponent => opponent.id !== right?.player.id && rightOpponents.has(opponent.id)) ?? [];
  const rightEvents = new Map(b?.events.map(event => [event.id, event]));
  const shared = a?.events.filter(event => rightEvents.has(event.id)) ?? [];

  return <ScrollView style={styles.flex} contentContainerStyle={styles.profileScroll} keyboardShouldPersistTaps="handled">
    <Text accessibilityRole="header" style={styles.profileTitle}>Compare</Text>
    {!!leftError && <Message title="Could not load player" detail={leftError} action={() => setIssue(value => value + 1)} />}
    {!left && !leftError && <Message title="Loading player history" loading />}
    <Panel title="Choose a player">
      {!!opponentChoices.length && <Dropdown
        options={opponentChoices.map(item => ({ value: item.id, label: item.title, prefix: item.prefix }))}
        selected={candidate?.id ?? ''} onChange={value => { setSearchError(''); setCandidate({ id: value }); }}
        label="Saved players and opponents" />}
      <View style={styles.spaceBetween}>
        <TextInput style={[styles.modalInput, styles.flex]} value={query} onChangeText={setQuery} onSubmitEditing={lookup}
          accessibilityLabel="start.gg player ID or profile link" placeholder="start.gg ID or profile link"
          placeholderTextColor={theme.muted} autoCapitalize="none" autoCorrect={false} returnKeyType="search" />
        <Button label="Compare" disabled={!query.trim()} onPress={lookup} />
      </View>
      {!!searchError && <Text style={styles.lossText}>{searchError}</Text>}
    </Panel>
    {!!rightError && <Message title="Could not compare players" detail={rightError} />}
    {!!candidate && !right && !rightError && <Message title="Loading comparison history" loading />}
    {!!left && !!right && <>
      <View style={styles.filters}>
        <Dropdown options={periods} selected={period} onChange={setPeriod} label="Date range" />
        <Dropdown options={venues} selected={venue} onChange={setVenue} label="Event format" />
      </View>
      <View style={styles.metrics}>
        {([{ history: left, profile: a }, { history: right, profile: b }]).map(({ history, profile }) =>
          <View key={history.player.id} style={styles.metric}>
            <Avatar tag={history.player.tag} uri={history.player.avatar} fighter={profile?.characters[0]?.name} />
            <PlayerName tag={history.player.tag} prefix={history.player.prefix} />
            <Text style={styles.small}>{historyLabel(history, profile)}</Text>
          </View>)}
      </View>
      {(!!left.nextPage || !!right.nextPage) && <View style={styles.fighter}>
        <Text style={styles.small}>Comparison covers the history loaded so far.</Text>
        <Button label={readingOlder ? 'Loading history…' : 'Load older sets'} disabled={readingOlder} onPress={() => { void loadOlder(); }} />
        {!!olderError && <Text style={styles.lossText}>{olderError}</Text>}
      </View>}
      {hasPlayedSets(a) && hasPlayedSets(b) && <Panel title="Head-to-head" detail={head ? `${left.player.tag} ${record(head)} ${right.player.tag}` : undefined}>
        {head ? head.recent.map(set => <SetRow key={set.id} set={set} openSet={openSet} />)
          : <Text style={styles.muted}>No head-to-head sets in this sample.</Text>}
      </Panel>}
      {!!shared.length && <Panel title="Shared events">
        {shared.slice(0, 12).map(event => <Pressable key={event.id} accessibilityRole="link" onPress={() => openEvent(event.id)}
          style={styles.dataRow}>
          <View style={styles.flex}>
            <Text style={styles.rowTitle}>{event.tournament}</Text>
            <Text style={styles.small}>{[event.name, showDate(event.at)].filter(Boolean).join(' · ')}</Text>
          </View>
          <Text style={styles.number}>{event.placement ? `#${event.placement}` : record(event)} / {rightEvents.get(event.id)?.placement ?
            `#${rightEvents.get(event.id)!.placement}` : record(rightEvents.get(event.id)!)}</Text>
        </Pressable>)}
      </Panel>}
      {!!common.length && <Panel title="Common opponents" detail={`${left.player.tag} / ${right.player.tag}`}>
        {common.slice(0, 15).map(opponent => <View key={opponent.id} style={styles.dataRow}>
          <Avatar tag={opponent.name} uri={opponent.avatar} />
          <PlayerName tag={opponent.name} prefix={opponent.prefix} style={[styles.rowTitle, styles.flex]} />
          <Text style={styles.number}>{record(opponent)} / {record(rightOpponents.get(opponent.id)!)}</Text>
        </View>)}
      </Panel>}
    </>}
  </ScrollView>;
}
