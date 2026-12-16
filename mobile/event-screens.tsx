import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { readAttendees, readCompleteBracket, readEventDetails, readEventResults, readMyEntry, readLiveBracket, readResultCharacters, readMyEvents, readPhaseSeeds, readPools, readUpcomingEvents } from '../shared/account-data.mjs';
import type { Account, AccountEvent, Attendee, BracketMatch, EventDetails, LiveSet, MyEntry, MatchSlot, Page, Phase } from '../shared/account-data.mjs';
import { bracketMetrics, layoutBracket, publishedBracketMatches } from '../shared/bracket-layout.mjs';
import type { CachedRequest } from './query-cache';
import { usePageRefresh } from './page-refresh';
import { Avatar, Button, Dropdown, FighterArt, Message, Panel, CategoryTabs, RemoteArt, count, showDate, startgg, styles, theme } from './ui';

import { BracketViewport } from './bracket-viewport';
import type { BracketCamera } from './bracket-viewport';
import { MyRun } from './my-run';
import { SaveButton } from './saved';

export function usePages<T extends { id: string }>(read: (page: number) => Promise<Page<T>>) {
  const [items, setItems] = useState<T[]>([]);
  const [nextPage, setNextPage] = useState<number | null>(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [issue, setIssue] = useState(0);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    setNextPage(1);
    read(1).then(result => {
      if (!current) return;
      setItems(result.items);
      setNextPage(result.nextPage);
    }).catch(err => {
      if (current) setError(err.message);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [read, issue]);

  async function more() {
    if (!nextPage || loading) return;
    setLoading(true);
    setError('');
    try {
      const result = await read(nextPage);
      setItems(previous => [...new Map([...previous, ...result.items].map(row => [row.id, row])).values()]);
      setNextPage(result.nextPage);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This page is unavailable.');
    } finally {
      setLoading(false);
    }
  }

  return { items, nextPage, loading, error, more, reload: () => setIssue(previous => previous + 1) };
}

const eventStatus: Record<string, string> = {
  COMPLETED: 'Completed', ACTIVE: 'In progress', CREATED: 'Upcoming', READY: 'Upcoming',
};

export function EventCard({ item, open }: { item: AccountEvent; open: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={open}
      style={({ pressed }) => [local.eventCard, pressed && styles.pressed]}>
      <RemoteArt uri={item.thumbnail} width={62} height={62}
        placeholder={<View style={local.eventPlaceholder}><Text style={styles.accent}>◆</Text></View>} />
      <View style={styles.flex}>
        <Text style={styles.panelTitle}>{item.tournament || item.name}</Text>
        <Text style={styles.muted}>{[item.name, showDate(item.at), item.online ? 'Online' : item.location].filter(Boolean).join(' · ')}</Text>
        <Text style={styles.small}>{[eventStatus[item.state], count(item.entrants, 'entrant')].filter(Boolean).join(' · ')}</Text>
      </View>
      <Text style={styles.accent}>›</Text>
    </Pressable>
  );
}

export function MyEvents({ account, request, openEvent, active }: { active: boolean; account: Account; request: CachedRequest; openEvent: (id: string) => void }) {
  const read = useCallback((page: number) => readMyEvents(request, account.slug, page), [request, account.slug]);
  const readUpcoming = useCallback((page: number) => readUpcomingEvents(request, account, page), [request, account]);
  const history = usePages(read);
  const upcoming = usePages(readUpcoming);
  const now = Date.now() / 1000;
  const isUpcoming = (item: AccountEvent) => item.state !== 'COMPLETED' && (item.at >= now || item.state === 'ACTIVE');
  const upcomingEvents = [...new Map([...history.items.filter(isUpcoming), ...upcoming.items].map(item => [item.id, item])).values()]
    .sort((a, b) => a.at - b.at);
  const upcomingIds = new Set(upcomingEvents.map(item => item.id));
  const recent = history.items.filter(item => !upcomingIds.has(item.id)).sort((a, b) => b.at - a.at);
  async function refresh() {
    if (history.loading || upcoming.loading) return;
    await request.invalidate({ SmashcapesMyEvents: { slug: account.slug }, SmashcapesUpcoming: { slug: account.slug } });
    history.reload();
    upcoming.reload();
  }
  usePageRefresh(active, () => { void refresh(); });

  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.profileScroll}>
      <View style={styles.spaceBetween}>
        <View style={styles.flex}>
          <Text accessibilityRole="header" style={styles.profileTitle}>My events</Text>
          <Text style={styles.muted}>Super Smash Bros. Ultimate</Text>
        </View>
      </View>
      <Panel title="Upcoming" detail="Your registered events">
        {upcomingEvents.map(item => <EventCard key={item.id} item={item} open={() => openEvent(item.id)} />)}
        {upcoming.loading && !upcomingEvents.length && <Text style={styles.muted}>Loading upcoming events…</Text>}
        {!!upcoming.error && <Text style={styles.lossText}>{upcoming.error}</Text>}
        {!upcoming.loading && !upcoming.error && !upcomingEvents.length && <Text style={styles.muted}>No upcoming Ultimate registrations found.</Text>}
        {upcoming.nextPage && !upcoming.loading && <Button label="More upcoming events" onPress={() => { void upcoming.more(); }} />}
      </Panel>
      <Panel title="Past events">
        {history.loading && !recent.length && <Text style={styles.muted}>Loading past events…</Text>}
        {!!history.error && <Message title="Could not load event history" detail={history.error} action={history.reload} />}
        {!history.loading && !history.error && !recent.length && <Text style={styles.muted}>No past Ultimate events found.</Text>}
        {recent.map(item => <EventCard key={item.id} item={item} open={() => openEvent(item.id)} />)}
        {history.nextPage && recent.length > 0 && <Button label={history.loading ? 'Loading…' : 'More past events'}
          disabled={history.loading} onPress={() => { void history.more(); }} />}
      </Panel>
    </ScrollView>
  );
}

function AttendeeRow({ entry, openPlayer }: { entry: Attendee; openPlayer: (id: string) => void }) {
  const extras = [entry.seed ? `Seed #${entry.seed}` : '', entry.placement ? `Placed #${entry.placement}` : ''].filter(Boolean).join(' · ');
  return <View style={local.attendee}>
    <Avatar tag={entry.name} uri={entry.avatar || entry.players[0]?.avatar} />
    <View style={[styles.flex, local.playerNames]}>
      {entry.players.length ? entry.players.map((player, index) => (
        player.id ? <Pressable key={`${player.id}-${index}`} accessibilityRole="button" onPress={() => openPlayer(player.id)}>
          <Text style={[styles.rowTitle, styles.accent]}>{player.tag} ›</Text>
        </Pressable> : <Text key={index} style={styles.rowTitle}>{player.tag}</Text>
      )) : <Text style={styles.rowTitle}>{entry.name}</Text>}
      {!!extras && <Text style={styles.small}>{extras}</Text>}
    </View>
  </View>;
}

function Attendees({ request, eventId, openPlayer, revision }: {
  revision: number; request: CachedRequest; eventId: string; openPlayer: (id: string) => void;
}) {
  const read = useCallback((page: number) => readAttendees(request, eventId, page), [request, eventId, revision]);
  const { items, nextPage, loading, error, more, reload } = usePages(read);
  return <Panel title="Attendees">
    {items.map(entry => <AttendeeRow key={entry.id} entry={entry} openPlayer={openPlayer} />)}
    {loading && !items.length && <Message title="Loading attendees" loading />}
    {error && <Message title="Could not load attendees" detail={error} action={items.length ? () => { void more(); } : reload} />}
    {!loading && !items.length && !error && <Text style={styles.muted}>There are no published entrants yet.</Text>}
    {nextPage && items.length > 0 && <Button label={loading ? 'Loading…' : 'Load more attendees'} disabled={loading} onPress={() => { void more(); }} />}
  </Panel>;
}

function Slot({ slot, winner, related, openPlayer }: {
  slot: MatchSlot; winner: string; related: Map<string, BracketMatch>; openPlayer: (id: string) => void;
}) {
  const won = slot.entrant?.id === winner && !!winner;
  const source = related.get(slot.source);
  const sourceName = source?.identifier || source?.label;
  const prior = slot.sourceType.toLowerCase() === 'set' && sourceName
    ? `${slot.sourcePlace === 2 ? 'Loser' : 'Winner'} of ${sourceName}` : '';
  const player = slot.entrant?.players[0];
  const title = (slot.entrant?.players.length === 1 && player?.tag) || slot.entrant?.name || prior || slot.placeholder ||
    (slot.bye ? 'Bye' : 'Awaiting entrant');
  const score = slot.score != null ? slot.score < 0 ? 'DQ' : String(slot.score) : won ? '✓' : '';
  return <Pressable disabled={!player?.id} accessibilityRole={player?.id ? 'button' : undefined}
    onPress={() => { if (player?.id) openPlayer(player.id); }}
    style={({ pressed }) => [local.slot, won && local.winSlot, pressed && styles.pressed]}>
    {slot.seed != null && <Text accessibilityLabel={`Seed ${slot.seed}`} style={local.seed}>{slot.seed}</Text>}
    <Text style={[styles.flex, local.slotName, !slot.entrant && local.placeholderName, won && local.winnerName]}
      numberOfLines={1}>{title}</Text>
    {!!slot.character && <FighterArt name={slot.character} size={18} framed={false} />}
    {!!score && <Text style={[local.slotScore, won && local.winnerScore]}>{score}</Text>}
  </Pressable>;
}

function LiveElapsed({ start }: { start: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const elapsed = Math.max(0, Math.floor(now / 1000 - start));
  const seconds = String(elapsed % 60).padStart(2, '0');
  const minutes = String(Math.floor(elapsed / 60) % 60).padStart(2, '0');
  const hours = Math.floor(elapsed / 3600);
  return <Text style={local.liveText}>● {hours ? `${hours}:` : ''}{minutes}:{seconds}</Text>;
}

function Board({ groupId, request, openPlayer, openSet, type, active, live, controls }: {
  controls: React.ReactNode;
  openSet: (id: string) => void;
  active: boolean; live: boolean; groupId: string; request: CachedRequest; openPlayer: (id: string) => void; type: string;
}) {
  const [items, setItems] = useState<BracketMatch[]>([]);
  const [search, setSearch] = useState('');
  const [showControls, setShowControls] = useState(false);
  const camera = useRef<BracketCamera>(null);
  const [liveSets, setLiveSets] = useState<LiveSet[] | null>(null);
  const [side, setSide] = useState<'all' | 'winners' | 'losers'>('all');
  const [loading, setLoading] = useState(true);
  const [countLoaded, setCount] = useState(0);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const split = type === 'DOUBLE_ELIMINATION';
  const layout = React.useMemo(() => {
    const updates = new Map(liveSets?.map(item => [item.id, item]));
    const published = publishedBracketMatches(items).map(match => {
      const latest = updates.get(match.id);
      const state = latest?.state ?? (liveSets && match.state === 2 ? 1 : match.state);
      return { ...match, state, station: latest?.station || match.station, startedAt: latest?.startedAt || match.startedAt };
    });
    return layoutBracket(published, side, split);
  }, [items, side, split, liveSets]);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    setCount(0);
    readCompleteBracket(request, groupId, value => { if (current) setCount(value); }, () => !current)
      .then(matches => { if (current) setItems(matches); })
      .catch(err => { if (current) setError(err.message); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [groupId, request, revision]);

  useEffect(() => {
    if (!active || !live) return;
    let current = true;
    let timer: ReturnType<typeof setTimeout>;
    async function update() {
      try {
        const latest = await readLiveBracket(request.uncached, groupId, () => !current);
        if (current) setLiveSets(latest);
      } catch {
        if (current) setLiveSets(null);
      } finally {
        if (current) timer = setTimeout(update, 30_000);
      }
    }
    void update();
    return () => { current = false; clearTimeout(timer); };
  }, [active, groupId, live, request]);

  usePageRefresh(active, () => {
    if (!loading) void request.invalidate({ SmashcapesBracket: { id: groupId } }).then(() => setRevision(value => value + 1));
  });

  const byId = new Map(items.map(item => [item.id, item]));
  const term = search.trim().toLocaleLowerCase();
  const matching = new Set(term ? layout.cards.filter(({ match }) => match.slots.some(({ entrant, seed }) =>
    [entrant?.name, ...(entrant?.players.map(player => player.tag) ?? [])].some(name => name?.toLocaleLowerCase().includes(term)) ||
      (seed != null && String(seed) === term.replace(/^#/, '')))).map(({ match }) => match.id) : []);
  const firstMatch = layout.cards.find(({ match }) => matching.has(match.id));
  return <View style={styles.flex}>
    <Modal visible={showControls} transparent animationType="fade" onRequestClose={() => setShowControls(false)}>
      <View style={styles.dropdownOverlay}>
        <Pressable accessibilityLabel="Close bracket options" onPress={() => setShowControls(false)} style={StyleSheet.absoluteFill} />
        <View style={styles.dropdown}>
          <Text accessibilityRole="header" style={styles.panelTitle}>Bracket options</Text>
          <View style={styles.wrap}>{controls}
            {split && <Dropdown options={[{ value: 'all', label: 'All sides' }, { value: 'winners', label: 'Winners' }, { value: 'losers', label: 'Losers' }]}
              selected={side} onChange={setSide} label="Bracket side" />}
          </View>
          <TextInput accessibilityLabel="Highlight entrant by tag or seed" value={search} onChangeText={setSearch}
            placeholder="Highlight entrant by tag or seed" placeholderTextColor={theme.muted}
            style={styles.modalInput} autoCapitalize="none" autoCorrect={false} />
          {!!term && <Text style={styles.small}>{count(matching.size, 'matching set')}</Text>}
          <View style={styles.wrap}>
            <Button label="Fit width" onPress={() => { camera.current?.fit(); setShowControls(false); }} />
            <Button label="Reset view" onPress={() => { camera.current?.reset(); setShowControls(false); }} />
            {!!firstMatch && <Button label="Go to match" onPress={() => {
              camera.current?.reveal(firstMatch.x, firstMatch.y);
              setShowControls(false);
            }} />}
            <Button label="Done" onPress={() => setShowControls(false)} />
          </View>
        </View>
      </View>
    </Modal>
    {loading && <Message title={countLoaded ? `Loading bracket · ${countLoaded} sets` : 'Loading complete bracket'} loading />}
    {error && <Message title="Could not load bracket" detail={error} action={() => setRevision(value => value + 1)} />}
    {!loading && !error && !layout.cards.length && <Text style={styles.muted}>{items.length ? 'No published matches on this side.' : 'The bracket has no published matches yet.'}</Text>}
    {!!layout.cards.length && <>
      <BracketViewport width={layout.width} height={layout.height} camera={camera}>
          {layout.bands.map(band => <Text key={band.lane} style={[local.band, { top: band.y }]}>
            {band.lane === 'winners' ? 'Winners bracket' : 'Losers bracket'}
          </Text>)}
          {layout.rounds.map(round => <Text accessibilityRole="header" key={round.key}
            numberOfLines={1} style={[local.roundTitle, { left: round.x, top: round.y }]}>{round.title}</Text>)}
          {layout.connections.map(line => {
            const mid = Math.floor((line.x1 + line.x2) / 2);
            const color = line.alternative ? '#856779' : '#638ba4';
            return <View key={line.id} pointerEvents="none" style={StyleSheet.absoluteFill}>
              <View style={[local.line, { backgroundColor: color, left: line.x1, top: line.y1, width: mid - line.x1, height: 1 }]} />
              <View style={[local.line, { backgroundColor: color, left: mid, top: Math.min(line.y1, line.y2), width: 1, height: Math.abs(line.y1 - line.y2) + 1 }]} />
              <View style={[local.line, { backgroundColor: color, left: mid, top: line.y2, width: line.x2 - mid, height: 1 }]} />
            </View>;
          })}
          {layout.cards.map(({ match, x, y, height }) => {
            const startedAt = active && live && match.state === 2 ? match.startedAt : null;
            return <View key={match.id} style={{ position: 'absolute', left: x - 22, top: y, height, width: bracketMetrics.card + 22 }}>
              <View style={[local.match, matching.has(match.id) && local.highlightMatch]}>
                {match.slots.map((item, index) => <Slot key={index} slot={item} winner={match.winner} related={byId} openPlayer={openPlayer} />)}
                {(!!match.station || !!startedAt) && <View style={local.matchMeta}>
                  {!!match.station && <Text numberOfLines={1} style={[local.matchLabel, styles.flex]}>
                    {/^(station|stream)\b/i.test(match.station) ? match.station : `Station ${match.station}`}
                  </Text>}
                  {!!startedAt && <LiveElapsed start={startedAt} />}
                </View>}
              </View>
              <Pressable accessibilityRole="link" onPress={() => openSet(match.id)} disabled={!/^\d+$/.test(match.id)}
                accessibilityLabel={`Open set ${match.identifier || match.label}`} hitSlop={3}
                style={local.setBadge}>
                <Text style={local.badgeLabel} numberOfLines={1}>{match.identifier || '›'}</Text>
              </Pressable>
            </View>;
          })}
      </BracketViewport>
    </>}
    <View style={local.bracketOptions}><Button label={term ? `Options · ${matching.size}` : 'Bracket options'} onPress={() => setShowControls(true)} /></View>
  </View>;
}

function BracketPhase({ phase, request, openPlayer, openSet, active, live, initialPool, phaseControl }: {
  phaseControl: React.ReactNode;
  openSet: (id: string) => void; initialPool?: string; active: boolean; live: boolean; phase: Phase; request: CachedRequest; openPlayer: (id: string) => void }) {
  const [pools, setPools] = useState(phase.pools.items);
  const [pool, setPool] = useState(initialPool || phase.pools.items[0]?.id || '');
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    (async () => {
      let page = phase.pools.nextPage;
      const all = new Map(phase.pools.items.map(item => [item.id, item]));
      while (page && current) {
        const result = await readPools(request, phase.id, page);
        for (const item of result.items) all.set(item.id, item);
        page = result.nextPage;
      }
      if (current) {
        setPools([...all.values()]);
        setPool(previous => all.has(previous) ? previous : all.values().next().value?.id || '');
      }
    })().catch(err => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [phase, request]);

  const poolControl = pools.length > 1 && <Dropdown options={pools.map(item => ({ value: item.id, label: `Pool ${item.identifier}` }))}
    selected={pool} onChange={setPool} label="Bracket pool" />;
  return <View style={styles.flex}>
    {!!error && <Text style={styles.lossText}>{error}</Text>}
    {pool ? <Board key={pool} active={active} live={live} groupId={pool} request={request} openPlayer={openPlayer} openSet={openSet}
      type={phase.type} controls={<>{phaseControl}{poolControl}</>} /> : <>
      {phaseControl}
      <Text style={styles.muted}>No bracket pools are available for this phase yet.</Text>
    </>}
  </View>;
}

function Seeding({ phaseId, request, openPlayer, revision }: { revision: number; phaseId: string; request: CachedRequest; openPlayer: (id: string) => void }) {
  const read = useCallback((page: number) => readPhaseSeeds(request, phaseId, page), [request, phaseId, revision]);
  const { items, nextPage, loading, error, more, reload } = usePages(read);
  const seeds = [...items].sort((a, b) => (a.seed ?? Infinity) - (b.seed ?? Infinity));
  return <View style={styles.sections}>
    {loading && !seeds.length && <Text style={styles.muted}>Loading published seeding…</Text>}
    {error && <Message title="Could not load seeding" detail={error} action={reload} />}
    {!loading && !error && !seeds.length && <Text style={styles.muted}>Seeding is unavailable for this phase.</Text>}
    {seeds.map(row => row.entrant && <View key={row.id} style={local.seedRow}>
      <Text style={local.seedNumber}>{row.seed != null ? `#${row.seed}` : '—'}</Text>
      <View style={styles.flex}>
        <AttendeeRow entry={{ ...row.entrant, seed: null }} openPlayer={openPlayer} />
      </View>
      {!!row.pool && <Text style={styles.small}>Pool {row.pool}</Text>}
    </View>)}
    {nextPage && seeds.length > 0 && <Button label={loading ? 'Loading…' : 'More seeds'} disabled={loading} onPress={() => { void more(); }} />}
  </View>;
}

const tabs = [{ value: 'details', label: 'Details' }, { value: 'attendees', label: 'Attendees' },
  { value: 'seeding', label: 'Seeding' }, { value: 'run', label: 'My run' }] as const;

function useEvent(id: string, request: CachedRequest) {
  const [event, setEvent] = useState<EventDetails | null>(null);
  const [phase, setPhase] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let current = true;
    setError('');
    readEventDetails(request, id).then(result => {
      if (!current) return;
      setEvent(result);
      setPhase(previous => result.phases.some(item => item.id === previous) ? previous : result.phases[0]?.id ?? '');
    }).catch(err => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [request, id, retry]);

  return { event, phase, setPhase, error, retry, reload: () => setRetry(n => n + 1) };
}

const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZoneName: undefined });

function Results({ request, id, revision, openPlayer }: {
  request: CachedRequest; id: string; revision: number; openPlayer: (id: string) => void;
}) {
  const read = useCallback((page: number) => readEventResults(request, id, page), [request, id, revision]);
  const { items, nextPage, loading, error, more, reload } = usePages(read);
  const [characters, setCharacters] = useState<Record<string, string>>({});
  const entrants = items.map(item => item.id).join(',');
  useEffect(() => {
    if (!entrants) return;
    let current = true;
    void readResultCharacters(request, id, entrants.split(','), () => !current)
      .then(result => { if (current) setCharacters(result); }).catch(() => {});
    return () => { current = false; };
  }, [request, id, entrants, revision]);

  if (!items.length && !loading && !error) return null;
  return <Panel title="Results">
    {loading && !items.length && <Message title="Loading placements" loading />}
    {error && <Message title="Could not load placements" detail={error} action={items.length ? () => { void more(); } : reload} />}
    <View style={local.podium}>
      {items.filter(item => item.placement <= 3).map(item => {
        const player = item.players[0];
        const fighter = characters[item.id];
        return <Pressable key={item.id} disabled={!player?.id} accessibilityRole="button"
          onPress={() => openPlayer(player.id)} style={local.podiumCard}>
          <Text style={styles.accent}>#{item.placement}</Text>
          {fighter ? <FighterArt name={fighter} size={72} variant="portrait" /> :
            <RemoteArt uri={item.avatar || player?.avatar} width={72} height={72} />}
          <Text style={styles.rowTitle} numberOfLines={2}>{player?.tag || item.name}</Text>
        </Pressable>;
      })}
    </View>
    {items.filter(item => item.placement > 3).map(item => {
      const player = item.players[0];
      const fighter = characters[item.id];
      return <Pressable key={item.id} disabled={!player?.id} accessibilityRole="button"
        onPress={() => openPlayer(player.id)} style={styles.dataRow}>
        <Text style={local.seedNumber}>#{item.placement}</Text>
        {fighter ? <FighterArt name={fighter} size={30} variant="stock" framed={false} /> :
          <RemoteArt uri={item.avatar || player?.avatar} width={30} height={30} round />}
        <Text style={styles.rowTitle}>{player?.tag || item.name}</Text>
      </Pressable>;
    })}
    {nextPage && !!items.length && <Button label={loading ? 'Loading…' : 'More results'} disabled={loading} onPress={() => { void more(); }} />}
  </Panel>;
}

type EventRoute = { id: string; active: boolean; request: CachedRequest; openPlayer: (id: string) => void };

export function BracketViewer({ id, active, request, openPlayer, openSet, initialPool }: EventRoute & {
  openSet: (id: string) => void; initialPool?: string;
}) {
  const { event, phase, setPhase, error, reload } = useEvent(id, request);
  const [focusedPhase, setFocusedPhase] = useState('');
  useEffect(() => {
    if (!event || !initialPool) return;
    let current = true;
    void (async () => {
      for (const item of event.phases) {
        let pools = item.pools;
        for (;;) {
          if (!current) return;
          if (pools.items.some(pool => pool.id === initialPool)) { setFocusedPhase(item.id); return; }
          if (!pools.nextPage) break;
          pools = await readPools(request, item.id, pools.nextPage);
        }
      }
    })().catch(() => {});
    return () => { current = false; };
  }, [event, request, initialPool]);
  const selected = event?.phases.find(item => item.id === (focusedPhase || phase));
  usePageRefresh(active && !selected, () => {
    void request.invalidate({ SmashcapesEventDetails: { id } }).then(reload);
  });
  const age = Date.now() / 1000 - (event?.eventStarts || event?.tournamentStarts || 0);
  const live = event?.state === 'ACTIVE' || (event?.state !== 'COMPLETED' && age >= 0 && age < 12 * 3600);
  const phaseControl = !!event && event.phases.length > 1 && <Dropdown options={event.phases.map(item => ({ value: item.id, label: item.name }))}
    selected={selected?.id ?? phase} onChange={value => { setFocusedPhase(value); setPhase(value); }} label="Bracket phase" />;
  return <View style={styles.flex}>
    {error && <Message title="Could not load bracket phases" detail={error} action={reload} />}
    {!event && !error && <Message title="Loading bracket phases" loading />}
    {selected && <BracketPhase key={`${selected.id}-${selected.id === focusedPhase ? initialPool ?? '' : ''}`} phase={selected}
      request={request} openPlayer={openPlayer} openSet={openSet} phaseControl={phaseControl}
      initialPool={initialPool && selected.id === focusedPhase ? initialPool : undefined} active={active} live={live} />}
    {!!event && !selected && <Text style={styles.muted}>No published bracket yet.</Text>}
  </View>;
}

export function EventScreen({ id, request, openPlayer, openBracket, openSet, openScout, active, account }: EventRoute & {
  account: Account; openBracket: (id: string, pool?: string) => void;
  openSet: (id: string) => void; openScout: (id: string) => void;
}) {
  const { event, phase, setPhase, error, retry, reload } = useEvent(id, request);
  const [tab, setTab] = useState<typeof tabs[number]['value']>('details');
  const [entry, setEntry] = useState<MyEntry | null>(null);
  useEffect(() => {
    let current = true;
    void readMyEntry(request, id, account.id).then(result => {
      if (!current) return;
      setEntry(result);
      if (!result) setTab(previous => previous === 'run' ? 'details' : previous);
    }).catch(() => {});
    return () => { current = false; };
  }, [id, account.id, request, retry]);
  usePageRefresh(active, () => {
    void request.invalidate({
      SmashcapesEventDetails: { id }, SmashcapesAttendees: { id },
      SmashcapesResults: { id }, SmashcapesResultPicks: { id }, SmashcapesPhaseSeeds: { id: phase },
      SmashcapesMyEntry: { id, user: account.id }, SmashcapesMyRun: { id },
    }).then(reload);
  });
  if (!event) return <View style={styles.profileScroll}>{error
    ? <Message title="Could not open this event" detail={error} action={reload} />
    : <Message title="Loading event" loading />}</View>;

  const place = event.venue || event.location;
  const address = event.coordinates?.join(',') || event.address || [event.venue, event.location].filter(Boolean).join(', ');
  const opensMaps = !event.online && address;
  const openMaps = () => { void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`).catch(console.warn); };
  const selected = event.phases.find(item => item.id === phase);
  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.profileScroll}>
      <View style={styles.hero}>
        <RemoteArt uri={event.banner} width="100%" height={116} />
        <View style={styles.profileIdentity}>
          <RemoteArt uri={event.thumbnail} width={48} height={48} />
          <View style={styles.flex}>
            <Text accessibilityRole="header" style={local.eventTitle}>{event.tournament || event.name}</Text>
            <Text style={styles.muted}>{event.name}</Text>
          </View>
        </View>
        <Text style={styles.small}>{[eventStatus[event.state], showDate(event.at), count(event.entrants, 'entrant')].filter(Boolean).join(' · ')}</Text>
        {opensMaps ? <Pressable accessibilityRole="link" accessibilityLabel={`Open ${event.address || place || 'event location'} in Google Maps`} onPress={openMaps}>
          {!!place && place !== event.address && <Text style={styles.small}>{place}</Text>}
          <Text style={styles.accent}>{event.address || place || 'Google Maps'} ↗</Text>
        </Pressable> : event.online && <Text style={styles.small}>Online event</Text>}
        <View style={styles.wrap}>
          <SaveButton item={{ id, title: event.tournament || event.name, detail: event.name, image: event.thumbnail, kind: 'event' }} />
          {!!event.phases.length && <Button label="Open bracket" onPress={() => openBracket(id)} />}
          {!!event.slug && <Button label="start.gg ↗" onPress={() => startgg(event.slug)} />}
          {/^tournament\/[\w/-]+$/i.test(event.slug) && <Button label="Share" onPress={() => {
            void Share.share({ message: `https://www.start.gg/${event.slug}` }).catch(console.warn);
          }} />}
        </View>
        {!!error && <Text style={styles.lossText}>{error}</Text>}
      </View>
      <CategoryTabs options={entry ? tabs : tabs.filter(item => item.value !== 'run')} selected={tab} onChange={setTab} label="Event categories" />
      {tab === 'run' && !!entry && <MyRun entry={entry} id={id} revision={retry} request={request}
        openScout={openScout} openSet={openSet} openPool={poolId => openBracket(id, poolId)} />}
      {tab === 'details' && event.state === 'COMPLETED' && <Results request={request} id={id} revision={retry} openPlayer={openPlayer} />}
      {tab === 'details' && <Panel title="Event details">
        <Text style={styles.muted}>Super Smash Bros. Ultimate</Text>
        {!!event.eventStarts && <Text style={styles.text}>Event starts {fullDate.format(event.eventStarts * 1000)}</Text>}
        {!!event.tournamentStarts && event.tournamentStarts !== event.eventStarts &&
          <Text style={styles.small}>Tournament starts {fullDate.format(event.tournamentStarts * 1000)}</Text>}
        {event.phases.map(item => <Text key={item.id} style={styles.small}>{item.name}{item.type ? ` · ${item.type.toLowerCase().replace(/_/g, ' ')}` : ''}</Text>)}
        <View style={styles.wrap}>
          <Button label="View attendees" onPress={() => setTab('attendees')} />
        </View>
      </Panel>}
      {tab === 'attendees' && <Attendees request={request} eventId={id} revision={retry} openPlayer={openPlayer} />}
      {tab === 'seeding' && <Panel title="Published seeding">
        {event.phases.length > 1 && <Dropdown options={event.phases.map(item => ({ value: item.id, label: item.name }))}
          selected={phase} onChange={setPhase} label="Seeding phase" />}
        {selected && <Seeding key={selected.id} phaseId={selected.id} revision={retry} request={request} openPlayer={openPlayer} />}
      </Panel>}
    </ScrollView>
  );
}

const local = StyleSheet.create({
  eventTitle: { color: theme.text, fontSize: 26, lineHeight: 30, letterSpacing: -.45, fontWeight: '800' },
  eventCard: { backgroundColor: theme.window, borderColor: theme.border, borderWidth: 1, borderRadius: 8,
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  attendee: { minHeight: 50, paddingVertical: 6, borderBottomWidth: 1, borderColor: theme.border,
    flexDirection: 'row', alignItems: 'center', gap: 11 },
  playerNames: { gap: 4 },
  eventPlaceholder: { width: 62, height: 62, borderRadius: 8, borderWidth: 1, borderColor: theme.border,
    backgroundColor: theme.selection, alignItems: 'center', justifyContent: 'center' },
  band: { position: 'absolute', left: 24, color: theme.accent, fontSize: 14, fontWeight: '700' },
  roundTitle: { position: 'absolute', width: bracketMetrics.card, color: theme.muted, fontSize: 13, fontWeight: '700' },
  bracketOptions: { position: 'absolute', right: 10, bottom: 10 },
  match: { flex: 1, marginLeft: 22, borderWidth: 1, borderRadius: 4, borderColor: theme.border, backgroundColor: theme.window },
  setBadge: { position: 'absolute', left: 0, top: bracketMetrics.slot - 9, width: 24, height: 18,
    backgroundColor: '#46536b', borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  badgeLabel: { fontSize: 9, fontWeight: '700', color: theme.text },
  matchLabel: { color: theme.muted, fontSize: 10 },
  matchMeta: { height: 16, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 5, backgroundColor: theme.base },
  liveText: { color: theme.accent, fontSize: 11, fontVariant: ['tabular-nums'] },
  highlightMatch: { borderColor: theme.accent, borderWidth: 2 },
  podium: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  podiumCard: { flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: 9, gap: 5,
    borderRadius: 6, backgroundColor: theme.inset },
  slot: { flexDirection: 'row', alignItems: 'center', height: bracketMetrics.slot, gap: 4, paddingLeft: 5,
    borderTopWidth: 1, borderColor: theme.border },
  line: { position: 'absolute' },
  seed: { color: theme.muted, fontSize: 10, fontVariant: ['tabular-nums'] },
  slotName: { color: theme.text, fontSize: 11 },
  placeholderName: { color: theme.muted, fontStyle: 'italic' },
  winnerName: { fontWeight: '700' },
  slotScore: { minWidth: 20, textAlign: 'center', alignSelf: 'stretch', textAlignVertical: 'center', lineHeight: 24,
    color: theme.text, backgroundColor: '#424a60', fontWeight: '700', fontSize: 10, fontVariant: ['tabular-nums'] },
  winnerScore: { color: '#d8faed', backgroundColor: '#22634f' },
  seedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  seedNumber: { color: theme.accent, minWidth: 42, fontWeight: '700', fontVariant: ['tabular-nums'] },
  winSlot: { backgroundColor: theme.selection },
});
