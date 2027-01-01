import React, { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { isGame } from '../shared/games.mjs';
import { readCacheFile, writeCacheFile } from './cache-storage';
import { type FighterCatalogState } from './fighter-catalog-cache';
import type { PublicationType } from './fighter-catalog';
import { PublicationBlock, publishedDate, TierListsScreen } from './fighter-screens';
import { GameLogo, useGame } from './game';
import { usePageRefresh, useReload } from './page-refresh';
import { SaveButton, useBookmark } from './saved';
import { RowActions, usePageActions } from './context-actions';
import { TierAuthor, useTierAuthors } from './tier-post-author';
import { TierHeart } from './tier-heart';
import type { Request } from '../shared/startgg.mjs';
import { deleteTierPost, fetchTierPost, feedTierPosts, likeTierPost, publishTierPost, tierPostEntry, tierPostingAvailable } from './tier-post-api';
import type { TierPostSummary, TierSort } from './tier-post-api';
import { newTierDraft, TierPostEditor } from './tier-post-editor';
import type { TierDraft } from './tier-post-editor';
import { Button, CategoryTabs, Message, Panel, count, showDate, styles, theme } from './ui';

const tabs = [{ value: 'all', label: 'Tier lists' }, { value: 'mine', label: 'My tier lists' }] as const;
type TierTab = typeof tabs[number]['value'];
type Access = { accountId: string; accessToken: () => Promise<string> };
const draftFile = (id: string) => `tier-drafts-${id}`;

function draftsFrom(raw: string | null): TierDraft[] {
  if (!raw) return [];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value)) return [];
  return value.filter(item => /^[a-z0-9]{8,40}$/.test(item?.id) && Number.isFinite(item.updatedAt) &&
    isGame(item.post?.game) && typeof item.post.title === 'string' && Array.isArray(item.post.tiers) &&
    item.post.tiers.length && item.post.tiers.every((row: TierDraft['post']['tiers'][number]) => row &&
      typeof row.label === 'string' && Array.isArray(row.entries)));
}

function confirmRemoval(title: string, kind: 'tier list' | 'draft', remove: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`Delete ${kind} “${title}”?`)) remove();
  } else Alert.alert(`Delete ${kind}?`, title, [
    { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: remove },
  ]);
}

function detachDraft(draft: TierDraft, id: string): TierDraft {
  return draft.publishedId === id ? { ...draft, id: newTierDraft(draft.post.game).id, publishedId: undefined } : draft;
}

export function TierLibrary({ catalog, active, initialFighter, openPublication, openCommunity, openPlayer, request, accountId, accessToken }: Access & {
  catalog: FighterCatalogState; active: boolean; initialFighter?: string;
  openPublication: (type: PublicationType, id: string) => void; openCommunity: (id: string) => void;
  openPlayer: (id: string) => void; request: Request;
}) {
  const game = useGame();
  const canPublish = tierPostingAvailable && game !== 'pplus';
  const draftScope = draftFile(accountId);
  const [tab, setTab] = useState<TierTab>('all');
  const [sort, setSort] = useState<TierSort>('recent');
  const pageRequest = useRef(0);
  const [drafts, setDrafts] = useState<TierDraft[]>([]);
  const [draftReady, setDraftReady] = useState(false);
  const [editor, setEditor] = useState<TierDraft>();
  const [feed, setFeed] = useState<TierPostSummary[]>([]);
  const [mine, setMine] = useState<TierPostSummary[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [mineNext, setMineNext] = useState<string | null>(null);
  const { revision, reload, track } = useReload();
  const [error, setError] = useState('');
  const [draftError, setDraftError] = useState('');
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const authors = useTierAuthors(feed.map(item => item.id), request);

  useEffect(() => {
    if (!active) return;
    let current = true;
    void readCacheFile(draftScope).then(draftsFrom).then(value => {
      if (current) { setDrafts(value); setDraftReady(true); }
    }).catch(() => { if (current) setDraftError('Could not read your drafts from this device.'); });
    return () => { current = false; };
  }, [active, draftScope]);

  useEffect(() => {
    if (!canPublish || !active) return;
    const generation = ++pageRequest.current;
    let current = true;
    setError('');
    setLoading(true);
    const token = tab === 'mine' ? accessToken() : Promise.resolve(undefined);
    void track(token.then(value => feedTierPosts(game, undefined, value, tab === 'mine' ? 'recent' : sort))).then(page => {
      if (!current) return;
      if (tab === 'mine') { setMine(page.items); setMineNext(page.next); }
      else { setFeed(page.items); setNext(page.next); }
    }).catch(cause => { if (current) setError(cause instanceof Error ? cause.message : 'Could not load tier lists.'); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; if (pageRequest.current === generation) pageRequest.current++; };
  }, [game, tab, sort, active, revision, accessToken]);

  async function refresh() {
    await Promise.all([canPublish && reload(), tab === 'all' && catalog.refresh()]);
  }
  usePageRefresh(active && tab === 'mine', refresh);

  async function more() {
    const mineTab = tab === 'mine';
    const cursor = mineTab ? mineNext : next;
    if (!cursor || loading) return;
    const generation = pageRequest.current;
    setLoading(true);
    setError('');
    try {
      const page = await feedTierPosts(game, cursor, mineTab ? await accessToken() : undefined, mineTab ? 'recent' : sort);
      if (generation !== pageRequest.current) return;
      const write = mineTab ? setMine : setFeed;
      write(current => [...new Map([...current, ...page.items].map(item => [item.id, item])).values()]);
      (mineTab ? setMineNext : setNext)(page.next);
    } catch (cause) {
      if (generation === pageRequest.current) setError(cause instanceof Error ? cause.message : 'Could not load more tier lists.');
    } finally { if (generation === pageRequest.current) setLoading(false); }
  }

  async function persist(nextDrafts: TierDraft[]) {
    await writeCacheFile(draftScope, JSON.stringify(nextDrafts));
    setDrafts(nextDrafts);
  }
  async function save(draft: TierDraft) {
    await persist([draft, ...drafts.filter(item => item.id !== draft.id)]);
  }
  async function publish(draft: TierDraft) {
    const id = draft.publishedId ?? `${accountId}-${draft.id}`;
    const summary = await publishTierPost(id, draft.post, await accessToken());
    setFeed(previous => [summary, ...previous.filter(item => item.id !== summary.id)]);
    setMine(previous => [summary, ...previous.filter(item => item.id !== summary.id)]);
    if (drafts.some(item => item.id === draft.id)) {
      try { await persist(drafts.filter(item => item.id !== draft.id)); }
      catch { setDraftError('Your tier list was published. The local draft could not be cleared.'); }
    }
  }
  async function edit(item: TierPostSummary) {
    if (editing) return;
    const draft = drafts.find(row => row.publishedId === item.id);
    if (draft) { setEditor(draft); return; }
    setEditing(true);
    setError('');
    try {
      const document = await fetchTierPost(item.id);
      setEditor({ id: item.id.split('-')[1], publishedId: item.id, post: document.post, updatedAt: document.updated_at });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not open the tier list.');
    } finally { setEditing(false); }
  }

  function confirmDelete(item: TierPostSummary) {
    async function remove() {
      setEditing(true);
      setError('');
      try {
        await deleteTierPost(item.id, await accessToken());
        setFeed(previous => previous.filter(post => post.id !== item.id));
        setMine(previous => previous.filter(post => post.id !== item.id));
        await persist(drafts.map(draft => detachDraft(draft, item.id)));
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Could not delete this tier list.');
      } finally { setEditing(false); }
    }
    confirmRemoval(item.title, 'tier list', () => { void remove(); });
  }

  function confirmDraftDelete(item: TierDraft) {
    const title = item.post.title.trim() || 'Untitled tier list';
    async function remove() {
      setDraftError('');
      setEditing(true);
      try { await persist(drafts.filter(draft => draft.id !== item.id)); }
      catch { setDraftError('Could not delete this draft.'); }
      finally { setEditing(false); }
    }
    confirmRemoval(title, 'draft', () => { void remove(); });
  }

  const header = <>
    <View style={styles.spaceBetween}><Text accessibilityRole="header" style={styles.profileTitle}>Tier Lists</Text><GameLogo game={game} /></View>
    <CategoryTabs options={tabs} selected={tab} onChange={value => { setError(''); setTab(value); }} label="Tier list sections" />
  </>;
  const feedback = <>
    {!!error && <Message title="Could not load community tier lists" detail={error} />}
    {loading && <Text style={styles.small}>Loading tier lists…</Text>}
    {(tab === 'mine' ? mineNext : next) && !loading &&
      <Button label="Load more tier lists" onPress={() => { void more(); }} />}
    <View style={local.bottomSpace} />
  </>;
  const localDrafts = drafts.filter(item => item.post.game === game);

  return <View style={styles.flex}>
    {tab === 'all' ? <TierListsScreen active={active} catalog={{ ...catalog, refresh }} initialFighter={initialFighter}
      openPublication={openPublication} community={feed.map(tierPostEntry)} openCommunity={openCommunity}
      renderAuthor={entry => <TierAuthor tag={entry.author} author={authors[entry.id.split('-')[0]]} openPlayer={openPlayer} compact />}
      sort={sort} setSort={value => { if (value !== sort) { setSort(value); setFeed([]); setNext(null); } }}
      header={header} footer={feedback} /> :
      <ScrollView style={styles.flex} contentContainerStyle={styles.profileScroll}>
        {header}
        {!!draftError && <Text style={styles.lossText}>{draftError}</Text>}
        <Panel title="Drafts">
          {!localDrafts.length && <Text style={styles.muted}>No drafts for this game.</Text>}
          {localDrafts.map(item => <View key={item.id} style={styles.dataRow}>
            <Pressable accessibilityRole="button" disabled={editing} style={styles.flex} onPress={() => setEditor(item)}>
              <Text style={styles.rowTitle}>{item.post.title.trim() || 'Untitled tier list'}</Text>
              <Text style={styles.small}>{showDate(item.updatedAt / 1000)}</Text>
            </Pressable>
            <RowActions title={item.post.title.trim() || 'Untitled tier list'} actions={[
              { label: 'Edit draft', disabled: editing, run: () => setEditor(item) },
              { label: 'Delete draft', destructive: true, disabled: editing, run: () => confirmDraftDelete(item) },
            ]} />
          </View>)}
        </Panel>
        <Panel title="Published">
          {game === 'pplus' ? <Text style={styles.muted}>Project+ tier lists are saved as drafts on this device.</Text> : !tierPostingAvailable ? <Text style={styles.muted}>Community publishing is not connected.</Text> :
            !mine.length && !loading && <Text style={styles.muted}>No published tier lists for this game.</Text>}
          {mine.map(item => <View key={item.id} style={styles.dataRow}>
            <Pressable accessibilityRole="link" style={styles.flex} onPress={() => openCommunity(item.id)}>
              <Text style={styles.rowTitle}>{item.title}</Text>
              <Text style={styles.small}>{count(item.likes, 'like')}</Text>
            </Pressable>
            <RowActions title={item.title} actions={[
              { label: 'Edit', disabled: editing || !draftReady, run: () => { void edit(item); } },
              { label: 'Delete', destructive: true, disabled: editing || !draftReady, run: () => confirmDelete(item) },
            ]} />
          </View>)}
        </Panel>
        {feedback}
      </ScrollView>}
    <Pressable accessibilityRole="button" accessibilityLabel="Create tier list" disabled={!draftReady || editing}
      style={({ pressed }) => [local.create, pressed && styles.pressed, (!draftReady || editing) && styles.disabled]}
      onPress={() => setEditor(newTierDraft(game))}>
      <Text style={local.createText}>+ Create</Text>
    </Pressable>
    {editor && <TierPostEditor key={editor.id} draft={editor} canPublish={canPublish}
      onSave={save} onPublish={publish} onClose={() => setEditor(undefined)} />}
  </View>;
}

export function CommunityTierPostScreen({ id, active, openFighter, openPlayer, request, accountId, accessToken, back }: Access & {
  id: string; active: boolean; openFighter: (id: string) => void; openPlayer: (id: string) => void;
  request: Request; back: () => void;
}) {
  const [entry, setEntry] = useState<Awaited<ReturnType<typeof fetchTierPost>>>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<TierDraft>();
  const { revision, reload, track } = useReload();
  const authors = useTierAuthors(entry ? [id] : [], request);
  const bookmark = useBookmark({ id, title: entry?.title ?? '', detail: entry?.author, game: entry?.game, kind: 'community-tier-post' });
  const scope = draftFile(accountId);
  const ownsPost = id.split('-')[0] === accountId;
  const refresh = () => reload();
  usePageRefresh(active, refresh);
  usePageActions(active, entry ? [
    ...(ownsPost ? [
      { label: 'Edit', disabled: busy, run: () => { void editPost(); } },
      { label: 'Delete', destructive: true, disabled: busy, run: () => confirmRemoval(entry.title, 'tier list', () => { void removePost(); }) },
    ] : []),
  ] : []);

  useEffect(() => {
    let current = true;
    setError('');
    void track(accessToken().then(token => fetchTierPost(id, token)).catch(() => fetchTierPost(id))).then(value => {
      if (current) setEntry(value);
    }).catch(cause => { if (current) setError(cause instanceof Error ? cause.message : 'Could not open this tier list.'); });
    return () => { current = false; };
  }, [id, accessToken, revision]);

  async function editPost() {
    if (!entry || busy) return;
    setBusy(true);
    setError('');
    try {
      const drafts = draftsFrom(await readCacheFile(scope));
      setEditor(drafts.find(draft => draft.publishedId === id) ?? {
        id: id.split('-')[1], publishedId: id, post: entry.post, updatedAt: entry.updated_at,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not open this tier list for editing.');
    } finally { setBusy(false); }
  }

  async function save(draft: TierDraft) {
    const drafts = draftsFrom(await readCacheFile(scope));
    await writeCacheFile(scope, JSON.stringify([draft, ...drafts.filter(item => item.id !== draft.id)]));
  }

  async function publish(draft: TierDraft) {
    const drafts = draftsFrom(await readCacheFile(scope));
    await publishTierPost(id, draft.post, await accessToken());
    void refresh().catch(() => {});
    try {
      if (drafts.some(item => item.id === draft.id)) {
        await writeCacheFile(scope, JSON.stringify(drafts.filter(item => item.id !== draft.id)));
      }
    } catch { setError('Your tier list was published. The local draft could not be cleared.'); }
  }

  async function removePost() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const drafts = draftsFrom(await readCacheFile(scope));
      await deleteTierPost(id, await accessToken());
      if (drafts.some(draft => draft.publishedId === id)) {
        await writeCacheFile(scope, JSON.stringify(drafts.map(draft => detachDraft(draft, id))));
      }
      if (bookmark.saved) bookmark.toggle();
      back();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete this tier list.');
    } finally { setBusy(false); }
  }

  async function toggleLike() {
    if (!entry || busy) return;
    setBusy(true);
    setError('');
    try {
      const state = await likeTierPost(id, !entry.liked, await accessToken());
      setEntry(previous => previous ? { ...previous, ...state } : previous);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update the like.');
    } finally { setBusy(false); }
  }

  return <><ScrollView style={styles.flex} contentContainerStyle={styles.profileScroll}>
    {!!error && <Message title="Tier list unavailable" detail={error} />}
    {!entry && !error && <Message title="Loading tier list" loading />}
    {entry && <Panel title={entry.title}>
      <View style={styles.spaceBetween}>
        <View style={[styles.wrap, styles.flex]}>
          <TierAuthor tag={entry.author} author={authors[id.split('-')[0]]} openPlayer={openPlayer} />
          <Text style={styles.small}>· {publishedDate(new Date(entry.created_at).toISOString().slice(0, 10))}</Text>
        </View>
        <SaveButton item={{ id, title: entry.title, detail: entry.author, game: entry.game, kind: 'community-tier-post' }} />
      </View>
      {!!entry.post.description && <Text style={styles.text}>{entry.post.description}</Text>}
      <PublicationBlock block={{ type: 'tier-board', showFighterLabels: entry.category === 'match-play', tiers: entry.post.tiers }}
        openFighter={openFighter} />
      {!!entry.post.caption && <Text style={styles.small}>{entry.post.caption}</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel={`${entry.liked ? 'Unlike' : 'Like'} tier list, ${count(entry.likes, 'like')}`}
        accessibilityState={{ selected: entry.liked, disabled: busy }} disabled={busy}
        onPress={() => { void toggleLike(); }} style={({ pressed }) => [local.like, pressed && styles.pressed]}>
        <TierHeart size={22} filled={entry.liked} />
        <Text style={styles.small}>{entry.likes}</Text>
      </Pressable>
    </Panel>}
  </ScrollView>
    {editor && <TierPostEditor key={editor.id} draft={editor} canPublish={tierPostingAvailable}
      onSave={save} onPublish={publish} onClose={() => setEditor(undefined)} />}
  </>;
}

const local = StyleSheet.create({
  bottomSpace: { height: 60 },
  create: { position: 'absolute', right: 16, bottom: 16, borderRadius: 26, minHeight: 50,
    paddingHorizontal: 17, justifyContent: 'center', backgroundColor: theme.selection, borderWidth: 1, borderColor: theme.accent },
  createText: { fontSize: 16, fontWeight: '700', color: theme.text },
  like: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, paddingHorizontal: 8, minHeight: 44, borderRadius: 6 },
});
