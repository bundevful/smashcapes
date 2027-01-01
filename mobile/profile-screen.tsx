import type { TrackRequest } from './page-refresh';
import { games } from '../shared/games.mjs';
import { GameLogo, useGame } from './game';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Image, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import type { EventResult, FighterRecord, Period, Player, Profile, ProfileLink, Rival, Venue } from './api';
import { Avatar, Button, Dropdown, Message, Panel, CategoryTabs, PlayerName, RemoteArt, count, percent, record, showDate, startgg, styles, theme } from './ui';
import { FighterLink } from './fighter-screens';
import { buildDirectory, deviceProfile, mergeEvents } from '../shared/device-index.mjs';
import { readPlayerHistory, readPlayerRankings, readProfileLinks } from '../shared/player-history.mjs';
import type { PlayerRanking } from '../shared/player-history.mjs';
import type { ImportedEvent } from '../shared/startgg.mjs';
import type { CachedRequest } from './query-cache';
import { characterRoles } from '../shared/character-roles.mjs';
import { usePageRefresh, useReload } from './page-refresh';

import { emptyHistoryLabel, hasPlayedSets, periods, venues } from './profile-filters';
import { Scout, SetRow, Trends } from './profile-insights';
import { usePageActions } from './context-actions';
import { SaveButton, useSyncSavedPlayer } from './saved';
import { ProfileVods } from './vods';
import { EventCard, usePages } from './event-screens';
import { readUpcomingEvents } from '../shared/account-data.mjs';
import { describeLocation } from '../shared/profile-location.mjs';

const tabs = ['Overview', 'Rankings', 'Scout', 'Matchups', 'Head-to-Head', 'Trends', 'Events', 'Sets', 'VODs'] as const;
type Tab = typeof tabs[number];
const categories = tabs.map(value => ({ value, label: value }));
const iconStyle = { width: 31, height: 31, alignItems: 'center', justifyContent: 'center',
  backgroundColor: '#edf0f8', borderRadius: 7 } as const;
const iconArt = { width: 19, height: 19 } as const;
const startggIcon = require('./assets/connections/startgg.png');
const connectionIcons: Record<string, number> = {
  twitter: require('./assets/connections/twitter.png'),
  twitch: require('./assets/connections/twitch.png'),
  discord: require('./assets/connections/discord.png'),
  steam: require('./assets/connections/steam.png'),
  xbox: require('./assets/connections/xbox.png'),
  epic: require('./assets/connections/epic.png'),
  battlenet: require('./assets/connections/battlenet.png'),
  riot: require('./assets/connections/riot.png'),
};

function Metric({ value, label, detail }: { value: string | number; label: string; detail?: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.small}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      {detail && <Text style={styles.small}>{detail}</Text>}
    </View>
  );
}

function EventRow({ item, openEvent }: {
  item: EventResult; openEvent: (id: string) => void;
}) {
  const upsetWins = item.upsets.filter(set => set.won).length;
  const upsetLosses = item.upsets.length - upsetWins;
  return (
    <Pressable accessibilityRole="link" onPress={() => openEvent(item.id)}
      style={({ pressed }) => [styles.dataRow, pressed && styles.pressed]}>
      <RemoteArt uri={item.thumbnail} width={46} height={46} />
      <View style={styles.placement}><Text style={styles.number}>{item.placement ? `#${item.placement}` : '—'}</Text></View>
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>{item.tournament}</Text>
        <Text style={styles.small}>{[item.name, showDate(item.at), item.online ? 'Online' : item.location].filter(Boolean).join(' · ')}</Text>
        <Text style={styles.small}>{[item.seed ? `Seed #${item.seed}` : '', count(item.size, 'entrant')].filter(Boolean).join(' · ')}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={styles.accent}>{record(item)}</Text>
        {upsetWins + upsetLosses > 0 && <View style={{ flexDirection: 'row', gap: 6 }}>
          {upsetWins > 0 && <Text accessibilityLabel={count(upsetWins, 'upset win')}
            style={[styles.small, { color: theme.positive }]}>↑{upsetWins}</Text>}
          {upsetLosses > 0 && <Text accessibilityLabel={`${upsetLosses} upset ${upsetLosses === 1 ? 'loss' : 'losses'}`}
            style={[styles.small, { color: theme.loss }]}>↓{upsetLosses}</Text>}
        </View>}
      </View>
    </Pressable>
  );
}

function EventWithUpsets({ item, openEvent, openSet }: {
  item: EventResult; openEvent: (id: string) => void; openSet: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const wins = item.upsets.filter(set => set.won);
  const losses = item.upsets.filter(set => !set.won);
  const preview = item.upsets.filter(set => set === wins[0] || set === losses[0]);
  const highlights = expanded ? item.upsets : preview;

  return <View style={styles.fighter}>
    <EventRow item={item} openEvent={openEvent} />
    {highlights.map(set => <Pressable key={set.id} accessibilityRole="link" onPress={() => openSet(set.id)}
      accessibilityLabel={`${set.won ? 'Upset win over' : 'Upset loss to'} ${set.opponent}, view set`}
      style={({ pressed }) => [styles.dataRow, { paddingHorizontal: 8, marginLeft: 12 }, pressed && styles.pressed]}>
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>
          <Text style={{ color: set.won ? theme.positive : theme.loss }}>{set.won ? '↑' : '↓'}</Text>{' '}
          <PlayerName tag={set.opponent} prefix={set.opponentPrefix} />
        </Text>
        <Text style={styles.small}>
          {[`Seed #${set.playerSeed} vs. #${set.opponentSeed}`, set.round].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {!!set.score && <Text style={styles.number}>{set.score}</Text>}
    </Pressable>)}
    {item.upsets.length > preview.length && <Button
      label={expanded ? 'Show fewer upsets' : `Show all ${item.upsets.length} upsets`}
      onPress={() => setExpanded(previous => !previous)} />}
  </View>;
}

function FighterRow({ row, title, openFighter }: { row: FighterRecord; title?: string; openFighter: (id: string) => void }) {
  const total = row.wins + row.losses;
  return (
    <View style={styles.dataRow}>
      <FighterLink name={row.name} size={34} openFighter={openFighter} />
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>{title ?? row.name}</Text>
        <Text style={styles.small}>{count(total, 'game')}</Text>
      </View>
      <Text style={styles.number}>{record(row)}</Text>
      <Text style={styles.rate}>{percent(row.wins, total)}</Text>
    </View>
  );
}

function RivalRow({ rival, expanded, toggle, open, openSet }: {
  rival: Rival; expanded: boolean; toggle: () => void; open: () => void; openSet: (id: string) => void;
}) {
  return (
    <View style={styles.rival}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={toggle}
        style={({ pressed }) => [styles.dataRow, pressed && styles.pressed]}>
        <Avatar tag={rival.name} uri={rival.avatar} />
        <View style={styles.flex}>
          <PlayerName tag={rival.name} prefix={rival.prefix} />
          <Text style={styles.small}>{count(rival.wins + rival.losses, 'set')}</Text>
        </View>
        <Text style={styles.number}>{record(rival)}</Text>
        <Text style={styles.accent}>{expanded ? '−' : '+'}</Text>
      </Pressable>
      {expanded && <View style={styles.rivalBody}>
        <Button label={`Open ${rival.name}’s profile`} onPress={open} />
        {rival.recent.map(set => <SetRow key={set.id} set={set} openSet={openSet} />)}
      </View>}
    </View>
  );
}

function Overview({ profile, threshold, pocketThreshold, switchTab, openEvent, openSet, openFighter }: {
  profile: Profile; threshold: number; pocketThreshold: number; switchTab: (tab: Tab) => void;
  openEvent: (id: string) => void; openSet: (id: string) => void; openFighter: (id: string) => void;
}) {
  const game = useGame();
  const recent = profile.sets.slice(0, 10);
  const formWins = recent.filter(set => set.won).length;
  const hasSets = profile.wins + profile.losses > 0;
  const { main, secondary, pocket } = characterRoles(profile.characters, profile.pickGames, threshold, games[game].minimumPickSample, pocketThreshold);
  return (
    <View style={styles.sections}>
      <View style={styles.metrics}>
        <Metric label="Set win rate" value={percent(profile.wins, profile.wins + profile.losses)} detail={`${profile.wins} W · ${profile.losses} L`} />
        <Metric label="Game win rate" value={percent(profile.gameWins, profile.gameWins + profile.gameLosses)}
          detail={count(profile.gameWins + profile.gameLosses, 'known game')} />
        <Metric label="Played events" value={profile.eventCount} detail={`${profile.topEights} top 8`} />
      </View>
      {profile.characters.length > 0 && <Panel title="Character usage"
        detail={`${count(profile.pickGames, 'recorded pick')} · ${profile.setsWithPicks}/${profile.wins + profile.losses} sets with picks`}>
        {profile.characters.map(fighter => (
          <View key={fighter.id} style={styles.fighter}>
            <View style={styles.spaceBetween}>
              <FighterLink name={fighter.name} size={36} openFighter={openFighter} />
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{fighter.name}</Text>
                <Text style={styles.small}>{fighter === main ? 'Main · ' : fighter === secondary ? 'Secondary · ' : fighter === pocket ? 'Pocket · ' : ''}{count(fighter.picks, 'pick')}</Text>
              </View>
              <Text style={styles.number}>{percent(fighter.picks, profile.pickGames)}</Text>
            </View>
            <View style={styles.track}><View style={[styles.fill, { width: `${100 * fighter.picks / profile.pickGames}%` }]} /></View>
          </View>
        ))}
      </Panel>}
      {hasSets && <Panel title="Recent form" detail={`Last ${count(recent.length, 'set')}`}>
        <View style={styles.wrap} accessibilityLabel={`${formWins} recent wins, ${recent.length - formWins} recent losses`}>
          {[...recent].reverse().map(set => (
            <Pressable key={set.id} accessibilityRole="link" onPress={() => openSet(set.id)}
              accessibilityLabel={`Open set against ${set.opponent}, ${set.won ? 'win' : 'loss'}`}>
              <Text style={[styles.outcome, set.won ? styles.win : styles.loss]}>{set.won ? 'W' : 'L'}</Text>
            </Pressable>
          ))}
        </View>
        <Button label="View set history" onPress={() => switchTab('Sets')} />
      </Panel>}
      {profile.events.length > 0 && <Panel title="Latest events">
        {profile.events.slice(0, 3).map(item => <EventRow key={item.id} item={item} openEvent={openEvent} />)}
        <Button label="View event history" onPress={() => switchTab('Events')} />
      </Panel>}
    </View>
  );
}

function ProfileContent({ profile, threshold, pocketThreshold, tab, switchTab, openPlayer, openEvent, openSet, openFighter, viewerId, viewerMain }: {
  openSet: (id: string) => void; viewerId?: string; viewerMain?: string;
  profile: Profile; threshold: number; pocketThreshold: number; tab: Tab; switchTab: (tab: Tab) => void; openPlayer: (id: string) => void;
  openEvent: (id: string) => void; openFighter: (id: string) => void;
}) {
  const [rival, setRival] = useState('');
  const [matchupMode, setMatchupMode] = useState<'all' | 'pair'>('all');
  const [limit, setLimit] = useState(12);

  useEffect(() => {
    setLimit(12);
    setRival('');
  }, [tab, profile]);

  if (tab === 'Overview') return <Overview profile={profile} threshold={threshold} pocketThreshold={pocketThreshold} switchTab={switchTab} openEvent={openEvent} openSet={openSet} openFighter={openFighter} />;

  if (tab === 'Scout') return <Scout profile={profile} viewerId={viewerId} viewerMain={viewerMain} openSet={openSet} openFighter={openFighter} />;
  if (tab === 'Trends') return <Trends profile={profile} openEvent={openEvent} />;

  if (tab === 'Matchups') {
    const rows = matchupMode === 'all' ? profile.against : profile.matchups;
    return (
      <Panel title="Character matchups" detail={`${count(profile.gamesWithBothPicks, 'game')} with both picks recorded`}>
        <CategoryTabs options={[{ value: 'all', label: 'Against character' }, { value: 'pair', label: 'Character vs. character' }]}
          selected={matchupMode} onChange={value => { setMatchupMode(value); setLimit(12); }} label="Matchup view" />
        {rows.length ? rows.slice(0, limit).map(row => <FighterRow key={row.id} row={row} openFighter={openFighter}
          title={'character' in row ? `${row.character} vs. ${row.name}` : row.name} />) :
          <Text style={styles.muted}>No character picks for this view in the selected events.</Text>}
        {rows.length > limit && <Button label="Show more matchups" onPress={() => setLimit(limit + 12)} />}
      </Panel>
    );
  }

  if (tab === 'Head-to-Head') {
    return (
      <Panel title="Head-to-Head" detail="Most-played opponents · two or more sets">
        {profile.rivals.length ? profile.rivals.slice(0, limit).map(item => <RivalRow key={item.id}
          rival={item} expanded={rival === item.id} toggle={() => setRival(rival === item.id ? '' : item.id)}
          open={() => openPlayer(item.id)} openSet={openSet} />) :
          <Text style={styles.muted}>No repeat opponents with indexed profiles in this sample.</Text>}
        {profile.rivals.length > limit && <Button label="Show more opponents" onPress={() => setLimit(limit + 12)} />}
      </Panel>
    );
  }

  if (tab === 'Events') {
    return (
      <Panel title="Played events" detail={profile.eventCount > profile.events.length ?
        `Latest ${profile.events.length} of ${count(profile.eventCount, 'event')}` : count(profile.eventCount, 'event')}>
        {profile.events.length ? profile.events.slice(0, limit).map(item => <EventWithUpsets key={item.id} item={item} openEvent={openEvent} openSet={openSet} />) :
          <Text style={styles.muted}>No events match these filters.</Text>}
        {profile.events.length > limit && <Button label="Show more events" onPress={() => setLimit(limit + 12)} />}
      </Panel>
    );
  }

  const total = profile.wins + profile.losses;
  return (
    <Panel title="Set history" detail={total > profile.sets.length ? `Latest ${profile.sets.length} of ${count(total, 'set')}` : count(total, 'set')}>
      {profile.sets.length ? profile.sets.slice(0, limit).map(set => <SetRow key={set.id} set={set} openSet={openSet} />) :
        <Text style={styles.muted}>No played sets match these filters.</Text>}
      {profile.sets.length > limit && <Button label="Show more sets" onPress={() => setLimit(limit + 12)} />}
    </Panel>
  );
}

function UpcomingProfileEvents({ player, request, venue, revision, openEvent, track }: {
  player: Player; request: CachedRequest; venue: Venue; revision: number; track: TrackRequest; openEvent: (id: string) => void;
}) {
  const game = useGame();
  const read = useCallback((page: number) => player.accountId && player.slug
    ? readUpcomingEvents(request, { id: player.accountId, slug: player.slug }, page, game)
    : Promise.resolve({ items: [], nextPage: null }), [player.accountId, player.slug, request, revision, game]);
  const upcoming = usePages(read, track);
  const now = Date.now() / 1000;
  const rows = upcoming.items.filter(event => event.at >= now && (venue === 'all' || event.online === (venue === 'online')))
    .sort((a, b) => a.at - b.at);
  if (!rows.length && !upcoming.nextPage && !upcoming.error) return null;
  return <Panel title="Upcoming events">
    {rows.map(item => <EventCard key={item.id} item={item} open={() => openEvent(item.id)} />)}
    {upcoming.loading && !rows.length && <Text style={styles.small}>Loading upcoming events…</Text>}
    {!!upcoming.error && <Message title="Could not load upcoming events" detail={upcoming.error} />}
    {!!upcoming.nextPage && !upcoming.loading && <Button label="More upcoming events" onPress={() => { void upcoming.more(); }} />}
  </Panel>;
}

export function ProfileScreen({ id, request, openPlayer, openEvent, openSet, openCompare, openFighter, active, threshold, pocketThreshold, viewerId, initialTab = 'Overview' }: {
  openSet: (id: string) => void; openCompare: (id: string) => void; viewerId?: string; initialTab?: Tab;
  active: boolean; threshold: number; pocketThreshold: number; id: string; request: CachedRequest; openPlayer: (id: string) => void; openEvent: (id: string) => void;
  openFighter: (id: string) => void;
}) {
  const game = useGame();
  const [events, setEvents] = useState<ImportedEvent[]>([]);
  const [links, setLinks] = useState<ProfileLink[]>([]);
  const [rankings, setRankings] = useState<PlayerRanking[]>();
  const [rankingsError, setRankingsError] = useState(false);
  const [player, setPlayer] = useState<Profile['player'] | null>(null);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [period, setPeriod] = useState<Period>('all');
  const [venue, setVenue] = useState<Venue>('all');
  const [tab, setTab] = useState<Tab>(initialTab);
  const [viewerMain, setViewerMain] = useState<string>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const { revision: retry, reload, track } = useReload();
  const [vodRefresh, setVodRefresh] = useState(0);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    void track(readProfileLinks(request, id)).then(result => { if (current) setLinks(result); }).catch(() => {});
    track(readPlayerHistory(request, { id }, 1, game)).then(data => {
      if (!current) return;
      setPlayer(data.player);
      setEvents(data.events);
      setNextPage(data.nextPage);
    }).catch(err => {
      if (current) setError(err.message);
    }).finally(() => {
      if (current) { setLoading(false); }
    });
    return () => { current = false; };
  }, [id, request, retry, game]);

  useEffect(() => {
    let current = true;
    setRankingsError(false);
    void track(readPlayerRankings(request, id, game)).then(rows => {
      if (current) setRankings(rows);
    }).catch(() => { if (current) setRankingsError(true); });
    return () => { current = false; };
  }, [id, request, retry, game]);

  async function loadOlder() {
    if (!nextPage || loading) return;
    setLoading(true);
    setError('');
    try {
      const data = await readPlayerHistory(request, { id }, nextPage, game);
      setEvents(current => mergeEvents(current, data.events));
      setNextPage(data.nextPage);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read earlier sets.');
    } finally {
      setLoading(false);
    }
  }

  async function refresh() {
    await request.invalidate({ SmashcapesHistory: { id }, SmashcapesUltimateHistory: { id }, SmashcapesGameHistory: { id }, SmashcapesProfileLinks: { id },
      SmashcapesPlayerRankings: { id, game: games[game].id },
      ...(player?.slug ? { SmashcapesUpcoming: { slug: player.slug } } : {}) });
    setVodRefresh(Date.now());
    await reload();
  }

  usePageRefresh(active, refresh);
  usePageActions(active, player ? [
    ...(nextPage ? [{ label: 'Load older sets', disabled: loading, run: () => { void loadOlder(); } }] : []),
    { label: 'Compare', run: () => openCompare(id) },
  ] : []);
  useSyncSavedPlayer(player);

  useEffect(() => {
    if (!active || tab !== 'Scout' || !viewerId || viewerId === id) return;
    let current = true;
    void readPlayerHistory(request, { id: viewerId }, 1, game).then(data => {
      if (!current) return;
      const own = deviceProfile(data.events, buildDirectory(data.events), viewerId, 'all', 'all');
      setViewerMain(characterRoles(own?.characters ?? [], own?.pickGames ?? 0, threshold, games[game].minimumPickSample).main?.id);
    }).catch(() => {});
    return () => { current = false; };
  }, [active, tab, viewerId, id, request, retry, game, threshold]);

  const directory = useMemo(() => buildDirectory(events), [events]);
  const unfiltered = useMemo(() => deviceProfile(events, directory, id, 'all', 'all'), [events, directory, id]);
  const profile = useMemo(() => period === 'all' && venue === 'all' ? unfiltered : deviceProfile(events, directory, id, period, venue),
    [events, directory, id, period, venue, unfiltered]);
  const { main, secondary, pocket } = characterRoles(profile?.characters ?? [], profile?.pickGames ?? 0, threshold, games[game].minimumPickSample, pocketThreshold);
  const hasHistory = hasPlayedSets(unfiltered);
  const hasFilteredHistory = hasPlayedSets(profile);
  const avatarFighter = characterRoles(unfiltered?.characters ?? [], unfiltered?.pickGames ?? 0, threshold, games[game].minimumPickSample).main;
  const location = describeLocation(player?.location);
  const fighters = [main, secondary, pocket].flatMap(fighter => fighter ? [fighter] : []);
  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.profileScroll}>
      {!player ? error ? <Message title="Could not load player" detail={error} /> :
        <Message title={`Loading ${games[game].label} singles history`} loading /> : <>
        <View style={styles.hero}>
          <View style={{ marginHorizontal: -16, marginTop: -16, minHeight: 48, backgroundColor: theme.inset,
            borderTopLeftRadius: 7, borderTopRightRadius: 7, overflow: 'hidden' }}>
            {!!player.banner && <RemoteArt uri={player.banner} width="100%" height={116} />}
            <View style={{ position: 'absolute', top: 4, left: 8, right: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ backgroundColor: theme.window, borderRadius: 6, padding: 6 }}>
                <GameLogo game={game} width={62} height={22} />
              </View>
              <View style={{ backgroundColor: theme.window, borderRadius: 20 }}>
                <SaveButton item={{ id, title: player.tag, detail: player.prefix, image: player.avatar, kind: 'player' }} />
              </View>
            </View>
          </View>
          <View style={styles.profileIdentity}>
            <Avatar tag={player.tag} uri={player.avatar} fighter={avatarFighter?.name} large />
            <View style={styles.flex}>
              {!!player.prefix && <Text style={styles.small}>{player.prefix}</Text>}
              <Text accessibilityRole="header" style={styles.profileTitle}>{player.tag}</Text>
              {!!player.name && <Text style={styles.muted}>{player.name}</Text>}
              {!!location.label && <Text style={styles.small}>{[location.flag, location.label].filter(Boolean).join(' ')}</Text>}
              {!!fighters.length && <View style={styles.wrap}>
                {fighters.map(fighter => <FighterLink key={fighter.id} name={fighter.name} size={28}
                  label={`Open ${fighter === main ? 'main' : fighter === secondary ? 'secondary' : 'pocket'} fighter ${fighter.name}`} openFighter={openFighter} />)}
              </View>}
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <View style={[styles.flex, { gap: 8 }]}>
              {(hasHistory || tab === 'Events' || tab === 'VODs') && <View style={styles.wrap}>
                <Dropdown options={periods} selected={period} onChange={setPeriod} label="Date range" />
                <Dropdown options={venues} selected={venue} onChange={setVenue} label="Event format" />
              </View>}
            </View>
          {(!!player.slug || !!links.length) && <View style={{ width: 104, flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 4 }}>
            {links.map(link => <Pressable key={link.label} accessibilityRole={link.url ? "link" : "button"}
              accessibilityLabel={[link.label, link.handle].filter(Boolean).join(", ")} style={iconStyle}
              onPress={() => {
                if (link.url) void Linking.openURL(link.url).catch(console.warn);
                else if (Platform.OS === 'web') window.alert(link.handle);
                else Alert.alert(link.label, link.handle);
              }}>
              {connectionIcons[link.icon] ? <Image source={connectionIcons[link.icon]} accessible={false} resizeMode="contain" style={iconArt} /> :
                <Text style={{ color: '#141722', fontWeight: '800' }}>{link.label[0]}</Text>}
            </Pressable>)}
            {!!player.slug && <Pressable accessibilityRole="link" accessibilityLabel="Open start.gg profile"
              style={iconStyle} onPress={() => startgg(player.slug)}>
              <Image source={startggIcon} accessible={false} resizeMode="contain" style={iconArt} />
            </Pressable>}
          </View>}
          </View>
          {!!error && (hasFilteredHistory || tab === 'VODs') && <Text style={styles.lossText}>{error}</Text>}
        </View>
        <CategoryTabs options={rankings?.length || tab === 'Rankings' ? categories : categories.filter(item => item.value !== 'Rankings')}
          selected={tab} onChange={setTab} label="Profile categories" />
        {tab === 'Overview' && !!player.bio && <Panel title="About">
          <Text selectable style={styles.text}>{player.bio}</Text>
        </Panel>}
        {tab === 'Events' && !!player.accountId && <UpcomingProfileEvents player={player} request={request} venue={venue}
          revision={retry} track={track} openEvent={openEvent} />}
        {tab === 'VODs' ? <ProfileVods playerId={id} playerTag={player.tag} events={events} period={period} venue={venue} active={active} refreshSince={vodRefresh} track={track} openSet={openSet} />
          : tab === 'Rankings' ? <Panel title="Rankings" detail={games[game].name}>
            {rankings?.map(row => <View key={row.id} style={styles.dataRow}>
              {!!row.image && <RemoteArt uri={row.image} width={34} height={34} />}
              <Text style={[styles.rowTitle, styles.flex]}>{row.title}</Text>
              <Text style={styles.accent}>#{row.rank.toLocaleString()}</Text>
            </View>)}
            {rankingsError ? <Message title="Could not load rankings" /> :
              !rankings ? <Message title="Loading rankings" loading /> : !rankings.length && <Text style={styles.muted}>No rankings for this game.</Text>}
          </Panel>
          : hasFilteredHistory ? <ProfileContent profile={profile} threshold={threshold} pocketThreshold={pocketThreshold} tab={tab} switchTab={setTab} openPlayer={openPlayer}
          openEvent={openEvent} openSet={openSet} openFighter={openFighter} viewerId={viewerId} viewerMain={viewerMain} /> :
          loading ? <Message title={`Loading ${games[game].label} singles history`} loading /> :
          error ? <Message title="Could not load set history" detail={error} /> :
          <Panel title={emptyHistoryLabel(game, hasHistory, nextPage !== null)}>
            {hasHistory ? <Button label="Clear filters" onPress={() => { setPeriod('all'); setVenue('all'); }} /> :
              tab !== 'Events' ? <Button label="View events" onPress={() => setTab('Events')} /> : null}
          </Panel>}
      </>}
    </ScrollView>
  );
}
