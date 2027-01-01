import type { TrackRequest } from './page-refresh';
import React, { useEffect, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import type { FighterRecord } from './api';
import { useLibraryPublication } from './fighter-catalog-cache';
import type { FighterCatalogState } from './fighter-catalog-cache';
import { defaultCategories, libraryIndexUrl, placementFor } from './fighter-catalog';
import type { GuideBlock, LibraryEntry, MatchupChart, PublicationType, TierList } from './fighter-catalog';
import { fighterArtwork, fighterId, fighterMembers, fighterName, fighterNumber, fightersForGame, frameDataUrl, normalizeFighterName } from './fighters';
import { GameLogo, useGame } from './game';
import type { GameKey } from '../shared/games.mjs';
import { HorizontalScroll } from './use-navigation-drawer';
import { usePageRefresh, useReload } from './page-refresh';
import type { CachedRequest } from './query-cache';
import { tierSorts } from './tier-post-api';
import type { TierSort } from './tier-post-api';
import { TierHeart } from './tier-heart';
import { rosterRowArt } from './roster-row-art';
import { SaveButton } from './saved';
import { Button, CategoryTabs, Dropdown, FighterArt, Message, Panel, count, percent, record, styles, theme } from './ui';
import { buildDirectory, deviceProfile } from '../shared/device-index.mjs';
import { readPlayerHistory } from '../shared/player-history.mjs';

type OpenFighter = (id: string) => void;
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
export const publishedDate = (value: string) => dateFormat.format(new Date(value + 'T00:00:00Z'));

function StockGroup({ id, size = 30 }: { id: string; size?: number }) {
  const game = useGame();
  const stockIds = id === 'aegis' || id === 'pokemon_trainer' ? [id] : fighterMembers(id, game);
  return <View style={local.stockGroup}>
    {stockIds.map(stock => <FighterArt key={stock} name={stock} size={size} variant="stock" framed={false} />)}
  </View>;
}

export function FighterLink({ name, size = 30, label, openFighter }: {
  name: string; size?: number; label?: string; openFighter: OpenFighter;
}) {
  const game = useGame();
  const id = fighterId(name, game);
  if (!id) return <FighterArt name={name} size={size} variant="stock" framed={false} />;
  return <Pressable accessibilityRole="link" accessibilityLabel={label ?? `Open ${fighterName(id)} fighter page`}
    onPress={() => openFighter(id)} hitSlop={5} style={({ pressed }) => pressed && styles.pressed}>
    {game === 'ssbu' || id === 'sheik_zelda' ? <StockGroup id={id} size={size} /> :
      <FighterArt name={name} size={size} variant="stock" framed={false} />}
  </Pressable>;
}

function ExternalLink({ url, label }: { url: string; label: string }) {
  return <Button role="link" label={`${label} ↗`} onPress={() => { void Linking.openURL(url).catch(console.warn); }} />;
}

function FighterScroll({ active, catalog, children }: {
  active: boolean; catalog: Pick<FighterCatalogState, 'loading' | 'refresh'>; children: React.ReactNode;
}) {
  usePageRefresh(active, catalog.refresh);
  return <ScrollView style={styles.flex} contentContainerStyle={styles.profileScroll}
    keyboardShouldPersistTaps="handled">
    {children}
  </ScrollView>;
}

function CatalogStatus({ catalog }: { catalog: FighterCatalogState }) {
  const game = useGame();
  if (catalog.error) return <View style={styles.sections}>
    <Message title={catalog.data ? 'Showing the saved fighter catalog' : 'Could not load the fighter catalog'}
      detail={catalog.error} />
    {!catalog.data && <ExternalLink url={libraryIndexUrl(game)} label="Open data source" />}
  </View>;
  if (catalog.loading && !catalog.data) return <Message title="Loading fighter catalog" loading />;
  return null;
}

function FighterTile({ id, openFighter }: {
  id: string; openFighter: OpenFighter;
}) {
  const game = useGame();
  const resolved = fighterId(id, game);
  const name = fighterName(resolved ?? id);
  const content = <StockGroup id={resolved ?? id} size={29} />;
  const style = [local.stockTile, resolved && fighterMembers(resolved, game).length > 1 && local.groupTile];
  return resolved ? <Pressable accessibilityRole="link" accessibilityLabel={name} onPress={() => openFighter(resolved)}
    style={({ pressed }) => [style, pressed && styles.pressed]}>{content}</Pressable> : <View accessible accessibilityLabel={name} style={style}>{content}</View>;
}

const rosterGap = 7;

function Roster({ fighters, openFighter }: { fighters: string[]; openFighter: OpenFighter }) {
  const game = useGame();
  const [width, setWidth] = useState(0);
  const columns = width >= 900 ? 3 : width >= 580 ? 2 : 1;
  const cardWidth = columns === 1 ? '100%' : Math.floor((width - (columns - 1) * rosterGap) / columns);

  return <View style={local.roster} testID="fighter-roster" onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {fighters.map(id => {
      const name = fighterName(id);
      const number = fighterNumber(id, game);
      const { emblem, portrait } = rosterRowArt(id);
      const crop = game === 'ssbu' ? portrait : undefined;
      return <Pressable key={id} accessibilityRole="link" accessibilityLabel={number ? `${name}, No. ${number}` : name}
        onPress={() => openFighter(id)} style={({ pressed }) => [local.rosterRow, { width: cardWidth }, pressed && styles.pressed]}>
        <Image accessible={false} source={crop ?? fighterArtwork(id, 'portrait', game)}
          resizeMode={crop ? 'cover' : 'contain'}
          style={[local.rosterPortrait, !crop && local.rosterFullPortrait]} />
        <View pointerEvents="none" style={local.rosterFade} />
        {!!emblem && <Image accessible={false} source={emblem} resizeMode="contain" style={local.rosterEmblem} />}
        <View style={local.rosterIdentity}>
          {!!number && <Text style={local.rosterNumber}>{number}</Text>}
          <Text style={local.rosterName}>{name}</Text>
        </View>
      </Pressable>;
    })}
  </View>;
}

function RatingRows({ rows, openFighter }: {
  rows: { label: string; entries: string[] }[]; openFighter: OpenFighter;
}) {
  return <View>
    {rows.map(row => <View key={row.label} style={local.ratingRow}>
      <View style={local.ratingLabelCell}>
        <Text style={local.ratingLabel}>{row.label}</Text>
      </View>
      <View style={local.ratingEntries}>
        {row.entries.map(id => <FighterTile key={id} id={id} openFighter={openFighter} />)}
      </View>
    </View>)}
  </View>;
}

type PublicationNotes = { description?: string; caption?: string };

function Chart({ chart, openFighter, description, caption }: PublicationNotes & { chart: MatchupChart; openFighter: OpenFighter }) {
  const game = useGame();
  const detail = `${chart.author} · ${publishedDate(chart.publishedAt)}`;
  return <Panel title={chart.title} detail={detail}>
    <View style={styles.wrap}>
      <SaveButton item={{ id: chart.id, title: chart.title, detail, kind: 'matchup-chart' }} />
      {chart.sourceUrl && <ExternalLink url={chart.sourceUrl} label="Original chart" />}
    </View>
    {!!description && <Text style={styles.muted}>{description}</Text>}
    <Text style={styles.small}>Ratings from {fighterName(fighterId(chart.fighterId, game) ?? chart.fighterId)}’s perspective</Text>
    <RatingRows rows={chart.ratings.map(rating => ({ label: rating.label, entries: rating.opponentIds }))} openFighter={openFighter} />
    {!!caption && <Text style={styles.small}>{caption}</Text>}
  </Panel>;
}

function TierListView({ list, openFighter, description, caption }: PublicationNotes & { list: TierList; openFighter: OpenFighter }) {
  const detail = `${list.author} · ${publishedDate(list.publishedAt)}`;
  return <Panel title={list.title} detail={detail}>
    <View style={styles.wrap}>
      <SaveButton item={{ id: list.id, title: list.title, detail, kind: 'tier-list' }} />
      {list.sourceUrl && <ExternalLink url={list.sourceUrl} label="Original tier list" />}
    </View>
    {!!description && <Text style={styles.muted}>{description}</Text>}
    {list.orderedWithinTiers && <Text style={styles.small}>Fighters are ordered within each tier.</Text>}
    <RatingRows rows={list.tiers} openFighter={openFighter} />
    {!!caption && <Text style={styles.small}>{caption}</Text>}
  </Panel>;
}

export function FightersScreen({ openFighter }: { openFighter: OpenFighter }) {
  const game = useGame();
  const [search, setSearch] = useState('');
  const term = normalizeFighterName(search);
  const alias = term ? fighterId(search, game) : undefined;
  const fighters = fightersForGame(game).filter(id => id === alias || id.includes(term) || normalizeFighterName(fighterName(id)).includes(term));
  return <ScrollView style={styles.flex} contentContainerStyle={styles.profileScroll} keyboardShouldPersistTaps="handled">
    <View style={styles.spaceBetween}><Text accessibilityRole="header" style={styles.profileTitle}>Fighters</Text><GameLogo game={game} /></View>
    <TextInput accessibilityLabel="Search fighters" placeholder="Search fighters" placeholderTextColor={theme.muted}
      autoCorrect={false} value={search} onChangeText={setSearch} style={styles.modalInput} />
    {fighters.length ? <Roster fighters={fighters} openFighter={openFighter} /> :
      <Text style={styles.muted}>No fighters match this search.</Text>}
  </ScrollView>;
}

type OpenPublication = (type: PublicationType, id: string) => void;

function entryFighters(entry: LibraryEntry, game: GameKey) {
  return [...new Set(entry.fighterIds.flatMap(id => [id, ...fighterMembers(id, game)]))];
}

function PublicationRow({ entry, categories, open }: { entry: LibraryEntry; categories: string[]; open: () => void }) {
  return <Pressable accessibilityRole="link" onPress={open}
    style={({ pressed }) => [styles.dataRow, pressed && styles.pressed]}>
    {!!entry.fighterIds.length && <View style={local.publicationIcons}>
      {entry.fighterIds.slice(0, 2).map(id => <StockGroup key={id} id={id} size={26} />)}
    </View>}
    <View style={styles.flex}>
      <Text style={styles.rowTitle}>{entry.title}</Text>
      <Text style={styles.small}>{[entry.author, publishedDate(entry.publishedAt), ...categories,
        entry.likes === undefined ? '' : count(entry.likes, 'like')].filter(Boolean).join(' · ')}</Text>
      {!!entry.summary && <Text style={styles.muted}>{entry.summary}</Text>}
    </View>
    <Text style={styles.accent}>›</Text>
  </Pressable>;
}

export function TierListsScreen({ active, catalog, initialFighter, openPublication, community, openCommunity,
  renderAuthor, sort, setSort, header, footer }: {
  active: boolean; catalog: FighterCatalogState; initialFighter?: string; openPublication: OpenPublication;
  community?: LibraryEntry[]; openCommunity?: (id: string) => void; header?: React.ReactNode; footer?: React.ReactNode;
  renderAuthor: (entry: LibraryEntry) => React.ReactNode; sort: TierSort; setSort: (sort: TierSort) => void;
}) {
  const game = useGame();
  const [category, setCategory] = useState('all');
  const [fighter, setFighter] = useState(initialFighter ?? '');
  const categories = catalog.data?.categories ?? defaultCategories;
  const timestamp = (entry: LibraryEntry) => entry.postedAt ?? Date.parse(entry.publishedAt);
  const entries = [...(catalog.data?.entries ?? []), ...(community ?? [])].sort((a, b) => {
    if (sort === 'likes' && a.likes !== b.likes) {
      const difference = (b.likes ?? -1) - (a.likes ?? -1);
      if (difference) return difference;
    }
    return (sort === 'oldest' ? timestamp(a) - timestamp(b) : timestamp(b) - timestamp(a)) || a.title.localeCompare(b.title);
  });
  const categoryEntries = entries.filter(entry => category === 'all' || entry.categoryIds.includes(category));
  const fighterIds = [...new Set(categoryEntries.flatMap(entry => entryFighters(entry, game)))].sort((a, b) => fighterName(a).localeCompare(fighterName(b)));
  const filtered = categoryEntries.filter(entry => !fighter || entryFighters(entry, game).includes(fighter));
  const categoryNames = new Map(categories.map(entry => [entry.id, entry.label]));

  return <FighterScroll active={active} catalog={catalog}>
    {header ?? <View style={styles.spaceBetween}><Text accessibilityRole="header" style={styles.profileTitle}>Tier Lists</Text><GameLogo game={game} /></View>}
    <CatalogStatus catalog={catalog} />
    {(catalog.data || !!community?.length) && <>
      <View style={styles.wrap}>
        <Dropdown label="Category" selected={category}
          options={[{ value: 'all', label: 'All categories' }, ...categories.map(({ id, label }) => ({ value: id, label }))]}
          onChange={value => {
            setCategory(value);
            if (fighter && !entries.some(entry => (value === 'all' || entry.categoryIds.includes(value)) && entryFighters(entry, game).includes(fighter))) {
              setFighter('');
            }
          }} />
        {(fighterIds.length > 0 || !!fighter) && <Dropdown label="Fighter" selected={fighter} onChange={setFighter}
          options={[{ value: '', label: 'All fighters' }, ...[...new Set(fighter ? [fighter, ...fighterIds] : fighterIds)]
            .map(id => ({ value: id, label: fighterName(id), icon: <StockGroup id={id} size={23} /> }))]} />}
        <Dropdown label="Sort" selected={sort} options={tierSorts} onChange={setSort} />
      </View>
      {filtered.length ? <Panel title={fighter ? fighterName(fighter) : categoryNames.get(category) ?? 'Publications'}>
        {filtered.map(entry => entry.community ? <View key={entry.path} style={styles.dataRow} testID="community-tier-card">
          <Pressable accessibilityRole="link" accessibilityLabel={entry.title} onPress={() => openCommunity?.(entry.id)}
            style={({ pressed }) => [StyleSheet.absoluteFill, pressed && local.postPressed]} />
          <View style={styles.flex} pointerEvents="box-none">
            <View style={styles.spaceBetween} pointerEvents="none">
              <Text style={[styles.rowTitle, styles.flex]}>{entry.title}</Text><Text style={styles.accent}>›</Text>
            </View>
            <View style={styles.wrap} pointerEvents="box-none">
              {renderAuthor(entry)}
              <View style={styles.wrap} pointerEvents="none">
                <Text style={styles.small}>· {[publishedDate(entry.publishedAt), ...entry.categoryIds.map(id => categoryNames.get(id) ?? id)].join(' · ')}</Text>
                <TierHeart size={13} />
                <Text style={styles.small}>{entry.likes ?? 0}</Text>
              </View>
            </View>
          </View>
        </View> : <PublicationRow key={entry.path} entry={entry}
          categories={entry.categoryIds.map(id => categoryNames.get(id) ?? id)}
          open={() => openPublication(entry.type, entry.id)} />)}
      </Panel> : <Text style={styles.muted}>No publications in this selection.</Text>}
    </>}
    {footer}
  </FighterScroll>;
}

export function PublicationBlock({ block, openFighter }: { block: GuideBlock; openFighter: OpenFighter }) {
  const game = useGame();
  const scrolling = React.useContext(HorizontalScroll);
  const tableOffset = React.useRef(0);
  if (block.type === 'text') return <View style={styles.sections}>
    {block.heading && <Text accessibilityRole="header" style={styles.rowTitle}>{block.heading}</Text>}
    <Text style={styles.text}>{block.text}</Text>
  </View>;
  if (block.type === 'tier-board') return <View>
    {block.tiers.map(tier => <View key={tier.label} style={local.ratingRow}>
      <View style={local.ratingLabelCell}><Text style={local.ratingLabel}>{tier.label}</Text></View>
      <View style={[local.ratingEntries, block.showFighterLabels && local.boardEntries]}>
        {tier.entries.map((entry, i) => {
          const fighter = entry.fighterId && fighterId(entry.fighterId, game);
          return !block.showFighterLabels && fighter
            ? <FighterTile key={i} id={fighter} openFighter={openFighter} />
            : <View key={i} style={local.boardEntry}>
              {fighter && <FighterLink name={fighter} size={24} openFighter={openFighter} />}
              <Text style={[styles.text, local.entryText]}>{entry.label}</Text>
            </View>;
        })}
      </View>
    </View>)}
  </View>;
  const widths = block.columns.map(column => column.type === 'text' ? 165 : column.type === 'fighter' ? 142 : 106);
  return <ScrollView horizontal nestedScrollEnabled style={local.publicationTable} scrollEventThrottle={16}
    onScroll={event => { tableOffset.current = event.nativeEvent.contentOffset.x; }}
    onTouchStart={() => { if (scrolling && tableOffset.current > 0) scrolling.current = true; }}>
    <View accessibilityRole="table">
      <View accessibilityRole="row" style={local.tableRow}>
        {block.columns.map((column, i) => <Text key={i} accessibilityRole="columnheader"
          style={[styles.rowTitle, local.tableCell, { width: widths[i] }]}>{column.label}</Text>)}
      </View>
      {block.rows.map((row, i) => <View key={i} accessibilityRole="row" style={local.tableRow}>
        {row.map((value, j) => <View key={j} accessibilityRole="cell" style={[local.tableCell, { width: widths[j] }]}>
          {block.columns[j].type === 'fighter' && typeof value === 'string' ? <>
            <FighterLink name={value} size={22} openFighter={openFighter} />
            <Text style={[styles.text, local.entryText]}>{fighterName(value)}</Text>
          </> : <Text style={styles.text}>{value === null ? '—' : block.columns[j].type === 'percent' ? `${value}%` : value}</Text>}
        </View>)}
      </View>)}
    </View>
  </ScrollView>;
}

export function FighterTierScreen({ id, type, active, catalog, openFighter }: {
  id: string; type: PublicationType | 'publication'; active: boolean; catalog: FighterCatalogState; openFighter: OpenFighter;
}) {
  const entry = catalog.data?.entries.find(item => item.id === id &&
    (type === 'publication' ? item.type !== 'tier-list' && item.type !== 'matchup-chart' : item.type === type));
  const document = useLibraryPublication(entry);
  const body = document.data;
  const refresh = entry ? document.refresh : catalog.refresh;
  const description = body?.description ?? entry?.summary;
  const loading = document.loading || catalog.loading;

  return <FighterScroll active={active} catalog={{ refresh, loading }}>
    {!entry && <CatalogStatus catalog={catalog} />}
    {entry && !body && !document.error && <Message title={entry.title} loading />}
    {document.error && <Message title="Could not refresh publication" detail={document.error} />}
    {!entry && catalog.data && <Text style={styles.muted}>This publication is no longer in the catalog.</Text>}
    {body?.type === 'tier-list' && <TierListView list={body.data} openFighter={openFighter} description={description} caption={body.caption} />}
    {body?.type === 'matchup-chart' && <Chart chart={body.data} openFighter={openFighter} description={description} caption={body.caption} />}
    {entry && body && 'blocks' in body && <Panel title={entry.title} detail={`${entry.author} · ${publishedDate(entry.publishedAt)}`}>
      <View style={styles.wrap}>
        <SaveButton item={{ id: entry.id, title: entry.title, detail: entry.author, kind: 'publication' }} />
        {entry.sourceUrl && <ExternalLink url={entry.sourceUrl} label="Source" />}
      </View>
      {!!description && <Text style={styles.muted}>{description}</Text>}
      {body.blocks.map((block, i) => <PublicationBlock key={i} block={block} openFighter={openFighter} />)}
      {!!body.caption && <Text style={styles.small}>{body.caption}</Text>}
    </Panel>}
  </FighterScroll>;
}

function PersonalMatchups({ id, viewerId, request, openFighter, revision, track }: {
  id: string; viewerId?: string; request: CachedRequest; openFighter: OpenFighter; revision: number; track: TrackRequest;
}) {
  const game = useGame();
  const [rows, setRows] = useState<FighterRecord[]>([]);
  const [limit, setLimit] = useState(8);
  useEffect(() => {
    if (!viewerId) return;
    let current = true;
    void track(readPlayerHistory(request, { id: viewerId }, 1, game)).then(data => {
      if (!current) return;
      const profile = deviceProfile(data.events, buildDirectory(data.events), viewerId, 'all', 'all');
      const chosen = new Set([id, ...fighterMembers(id, game)]);
      const opponents = new Map<string, FighterRecord>();
      for (const row of profile?.matchups ?? []) {
        const fighter = fighterId(row.character, game);
        if (!fighter || !chosen.has(fighter)) continue;
        const opponent = fighterId(row.name, game) ?? row.id;
        const previous = opponents.get(opponent);
        opponents.set(opponent, { id: opponent, name: fighterId(row.name, game) ? fighterName(opponent) : row.name,
          wins: row.wins + (previous?.wins ?? 0), losses: row.losses + (previous?.losses ?? 0) });
      }
      setRows([...opponents.values()].sort((a, b) => (b.wins + b.losses) - (a.wins + a.losses) || a.name.localeCompare(b.name)));
    }).catch(() => {});
    return () => { current = false; };
  }, [id, viewerId, request, game, revision]);
  if (!rows.length) return <Text style={styles.muted}>No recorded matchups for this fighter.</Text>;

  return <Panel title="Your matchups" detail="Loaded games with both picks recorded">
    {rows.slice(0, limit).map(row => <View key={row.id} style={styles.dataRow}>
      <FighterLink name={row.name} openFighter={openFighter} />
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>{row.name}</Text>
        <Text style={styles.small}>{count(row.wins + row.losses, 'game')}</Text>
      </View>
      <Text style={styles.number}>{record(row)}</Text>
      <Text style={styles.rate}>{percent(row.wins, row.wins + row.losses)}</Text>
    </View>)}
    {rows.length > limit && <Button label="Show more matchups" onPress={() => setLimit(limit + 8)} />}
  </Panel>;
}

function FighterBanner({ id, openFighter }: { id: string; openFighter: OpenFighter }) {
  const game = useGame();
  const { width } = useWindowDimensions();
  const members = fighterMembers(id, game);
  const portraits = id === 'sheik_zelda' || !fighterArtwork(id, 'portrait', game) ? members : [id];
  const number = fighterNumber(id, game);

  return <View style={local.banner}>
    <View style={[local.bannerArt, { height: Math.min(316, Math.max(190, (width - 50) * 0.76)) }]}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="fighter-banner">
      <View style={local.portraits}>
        {portraits.map(fighter => <Image key={fighter} accessible={false} source={fighterArtwork(fighter, 'portrait', game)}
          resizeMode="contain" style={local.portrait} />)}
      </View>
      <View pointerEvents="none" style={local.portraitFade} />
    </View>
    <View style={local.bannerBody}>
      {!!number && <Text style={local.fighterNumber}>No. {number}</Text>}
      <Text accessibilityRole="header" style={[styles.profileTitle, local.bannerTitle]}>{fighterName(id)}</Text>
      {game !== 'pplus' && <View style={local.bannerLinks}>
        {members.map(member => {
          const url = frameDataUrl(member, game);
          return url && <ExternalLink key={member} url={url}
            label={members.length === 1 ? 'Frame data' : `${fighterName(member)} frame data`} />;
        })}
      </View>}
      {members.length > 1 && <View style={local.bannerLinks}>
        {members.map(member => <FighterTile key={member} id={member} openFighter={openFighter} />)}
      </View>}
    </View>
  </View>;
}

export function FighterScreen({ id, active, catalog, viewerId, request, openFighter, openPublication, openFighterPublications, openPlayer, openEvent }: {
  id: string; active: boolean; catalog: FighterCatalogState; viewerId?: string; request: CachedRequest;
  openFighter: OpenFighter; openPublication: OpenPublication; openFighterPublications: OpenFighter;
  openPlayer: (id: string) => void; openEvent: (id: string) => void;
}) {
  const game = useGame();
  const tierLists = (catalog.data?.entries ?? []).flatMap(list => {
    if (!list.tiers) return [];
    const placement = placementFor({ tiers: list.tiers }, id, entry => fighterMembers(fighterId(entry, game) ?? entry, game));
    return placement ? [{ list, placement }] : [];
  });
  const publications = catalog.data?.entries.filter(entry => entryFighters(entry, game).includes(id)) ?? [];
  const profile = catalog.data?.fighterProfiles.find(item => fighterId(item.fighterId, game) === id);

  const [tab, setTab] = useState('placements');
  const { revision, reload, track } = useReload();
  async function refresh() {
    const history = viewerId && tab === 'matchups' ? request.invalidate({ SmashcapesHistory: { id: viewerId } }).then(reload) : undefined;
    await Promise.all([catalog.refresh(), history]);
  }
  const sections = [
    { value: 'placements', label: 'Tier placements' },
    { value: 'matchups', label: 'Your matchups' },
    { value: 'publications', label: 'Publications' },
    ...(profile?.players.length ? [{ value: 'players', label: 'Players to study' }] : []),
    ...(profile?.results.length ? [{ value: 'results', label: 'Notable results' }] : []),
    ...(profile?.links.length ? [{ value: 'resources', label: 'Resources' }] : []),
  ];
  const selected = sections.some(section => section.value === tab) ? tab : 'placements';
  return <FighterScroll active={active} catalog={{ ...catalog, refresh }}>
    <FighterBanner id={id} openFighter={openFighter} />
    <CatalogStatus catalog={catalog} />
    <CategoryTabs options={sections} selected={selected} onChange={setTab} label="Fighter sections" />
    {selected === 'publications' && <Panel title="Publications">
      {publications.map(entry => <PublicationRow key={entry.path} entry={entry} categories={[]}
        open={() => openPublication(entry.type, entry.id)} />)}
      <Button label={`Browse ${fighterName(id)} publications`} onPress={() => openFighterPublications(id)} />
    </Panel>}
    {selected === 'placements' && <Panel title="Tier placements">
      {!tierLists.length && !catalog.loading && <Text style={styles.muted}>No tier placements for this fighter.</Text>}
      {tierLists.map(({ list, placement }) => <Pressable key={list.id} accessibilityRole="link"
        onPress={() => openPublication(list.type, list.id)} style={({ pressed }) => [styles.dataRow, pressed && styles.pressed]}>
        <View style={styles.flex}>
          <Text style={styles.rowTitle}>{list.title}</Text>
          <Text style={styles.small}>{list.author} · {publishedDate(list.publishedAt)}</Text>
          {fighterId(placement.id, game) !== id && <Text style={styles.small}>{fighterName(fighterId(placement.id, game) ?? placement.id)}</Text>}
        </View>
        <Text style={styles.number}>{placement.label}</Text>
      </Pressable>)}
    </Panel>}
    {selected === 'players' && !!profile?.players.length && <Panel title="Players to study">
      {profile.players.map((player, index) => <View key={`${player.tag}-${index}`} style={styles.dataRow}>
        <View style={styles.flex}>
          {player.playerId ? <Pressable accessibilityRole="link" onPress={() => { if (player.playerId) openPlayer(player.playerId); }}><Text style={styles.rowTitle}>{player.tag}</Text></Pressable>
            : <Text style={styles.rowTitle}>{player.tag}</Text>}
          {!!player.detail && <Text style={styles.small}>{player.detail}</Text>}
        </View>
        {!!player.sourceUrl && <ExternalLink url={player.sourceUrl} label="Source" />}
      </View>)}
    </Panel>}
    {selected === 'results' && !!profile?.results.length && <Panel title="Notable results">
      {profile.results.map((result, index) => <View key={`${result.label}-${index}`} style={styles.dataRow}>
        <View style={styles.flex}>
          {result.eventId ? <Pressable accessibilityRole="link" onPress={() => { if (result.eventId) openEvent(result.eventId); }}><Text style={styles.rowTitle}>{result.label}</Text></Pressable>
            : <Text style={styles.rowTitle}>{result.label}</Text>}
        </View>
        {!!result.url && <ExternalLink url={result.url} label="Source" />}
      </View>)}
    </Panel>}
    {selected === 'resources' && !!profile?.links.length && <Panel title="Resources">
      {profile.links.map(link => <ExternalLink key={`${link.url}-${link.label}`} url={link.url} label={link.label} />)}
    </Panel>}
    {selected === 'matchups' && <PersonalMatchups id={id} viewerId={viewerId} request={request} openFighter={openFighter} revision={revision} track={track} />}
  </FighterScroll>;
}

const local = StyleSheet.create({
  postPressed: { backgroundColor: theme.selection },
  roster: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: rosterGap },
  rosterRow: { minHeight: 86, justifyContent: 'center', overflow: 'hidden',
    backgroundColor: theme.window, borderWidth: 1, borderColor: theme.border, borderRadius: 6 },
  rosterPortrait: { position: 'absolute', right: 0, top: 0, height: '100%', width: '61%' },
  rosterFullPortrait: { height: '157%', top: '-2%' },
  rosterFade: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    backgroundImage: `linear-gradient(to right, ${theme.window} 38%, rgba(28,32,48,0.78) 49%, transparent 78%)` },
  rosterEmblem: { position: 'absolute', left: 10, top: '50%', marginTop: -33, width: 66, height: 66, opacity: 0.16 },
  rosterIdentity: { width: '59%', flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 13, paddingVertical: 10 },
  rosterNumber: { color: theme.accent, fontSize: 20, lineHeight: 26, fontWeight: '800', fontVariant: ['tabular-nums'] },
  rosterName: { color: theme.text, flexShrink: 1, fontSize: 15, lineHeight: 18, fontWeight: '800' },
  stockTile: { minWidth: 39, minHeight: 43, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  groupTile: { borderWidth: 1, borderColor: theme.border, borderRadius: 5, backgroundColor: theme.inset },
  publicationIcons: { flexDirection: 'row', flexWrap: 'wrap', maxWidth: 56 },
  boardEntries: { gap: 6, padding: 6 },
  boardEntry: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 5,
    backgroundColor: theme.button, borderRadius: 5, maxWidth: '100%' },
  entryText: { flexShrink: 1 },
  publicationTable: { borderWidth: 1, borderColor: theme.border, borderRadius: 5, maxWidth: '100%' },
  tableRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: theme.border },
  tableCell: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 9, borderRightWidth: 1, borderColor: theme.border },
  stockGroup: { flexDirection: 'row', alignItems: 'center' },
  banner: { overflow: 'hidden', borderRadius: 8, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.window },
  bannerArt: {
    alignItems: 'center', paddingTop: 10, paddingHorizontal: 8, backgroundColor: theme.inset,
    backgroundImage: 'radial-gradient(ellipse at 50% 47%, #304c60, #1a1e2c 75%)',
  },
  portraits: { flex: 1, width: '100%', maxWidth: 590, flexDirection: 'row', justifyContent: 'center' },
  portrait: { flex: 1, width: '100%', minWidth: 0, height: '100%', maxWidth: 344 },
  portraitFade: {
    position: 'absolute', left: 0, right: 0, bottom: 0, height: '37%',
    backgroundImage: `linear-gradient(to bottom, transparent, ${theme.window})`,
  },
  bannerBody: { paddingHorizontal: 14, paddingBottom: 16, alignItems: 'center', gap: 7 },
  bannerTitle: { textAlign: 'center' },
  fighterNumber: { color: theme.accent, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  bannerLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  ratingRow: { flexDirection: 'row', alignItems: 'stretch', borderTopWidth: 1, borderColor: theme.border },
  ratingLabelCell: { width: 78, flexShrink: 0, padding: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.inset },
  ratingLabel: { color: theme.accent, fontSize: 17, lineHeight: 21, fontWeight: '800', textAlign: 'center' },
  ratingEntries: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingLeft: 4 },
});
