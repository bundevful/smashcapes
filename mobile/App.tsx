import React, { useEffect, useRef, useState } from 'react';
import {
  BackHandler, Image, Linking, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { beginConnection, createAccountRequest, hasOAuthGateway, pollConnection } from './account';
import { persistCredentials, restoreCredentials } from './credentials';
import type { Credentials } from './credentials';
import { BracketViewer, EventScreen, MyEvents } from './event-screens';
import { ProfileScreen } from './profile-screen';
import { CompareScreen } from './profile-insights';
import { SavedProvider, SavedScreen } from './saved';
import { SetScreen } from './set-screen';
import { Avatar, Button, Dropdown, Message, Panel, styles, theme } from './ui';
import { readAccount } from '../shared/account-data.mjs';
import type { Account } from '../shared/account-data.mjs';
import type { CachedRequest } from './query-cache';
import { PageRefresh } from './page-refresh';
import { readCacheFile, writeCacheFile } from './cache-storage';
import { defaultSecondaryThreshold } from '../shared/character-roles.mjs';

type Link = { account: Account; request: CachedRequest };
type Tab = 'profile' | 'events' | 'saved';
type Destination = { type: 'player' | 'scout' | 'event' | 'bracket' | 'set' | 'compare'; id: string; pool?: string };

const thresholds = ['5', '10', '15', '20', '25'].map(value => ({ value, label: `${value}%` }));
const appIcon = require('./assets/brand/icon.png');

function Welcome({ accept, loading, error, retry, discard }: {
  accept: (credentials: Credentials) => Promise<void>;
  loading: boolean; error: string; retry: () => void; discard: () => void;
}) {
  const [manual, setManual] = useState(false);
  const [token, setToken] = useState('');
  const [working, setWorking] = useState('');
  const [failure, setFailure] = useState('');
  const oauth = useRef<AbortController | null>(null);

  useEffect(() => () => { oauth.current?.abort(); }, []);

  async function connect() {
    if (!hasOAuthGateway || working) return;
    setWorking('Opening start.gg…');
    setFailure('');
    const controller = new AbortController();
    oauth.current = controller;
    const windowForLogin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.open('about:blank', '_blank') : null;
    if (windowForLogin) windowForLogin.opener = null;
    try {
      const attempt = await beginConnection(controller.signal);
      if (!/^https:\/\/(?:www\.)?start\.gg\/oauth\/authorize\?/i.test(attempt.authorize)) {
        throw new Error('The authorization service returned an unexpected sign-in address.');
      }
      if (windowForLogin) windowForLogin.location.href = attempt.authorize;
      else await Linking.openURL(attempt.authorize);
      setWorking('Waiting for start.gg approval…');
      while (Date.now() < attempt.expiresAt && !controller.signal.aborted) {
        const result = await pollConnection(attempt.ticket, controller.signal);
        if (!('pending' in result)) {
          setWorking('Syncing your start.gg account…');
          await accept(result);
          return;
        }
        await new Promise(resolve => setTimeout(resolve, 2200));
      }
      if (!controller.signal.aborted) setFailure('The sign-in window expired. Connect again to continue.');
    } catch (err) {
      if (!controller.signal.aborted) setFailure(err instanceof Error ? err.message : 'Could not connect to start.gg.');
      if (windowForLogin && !windowForLogin.closed) windowForLogin.close();
    } finally {
      oauth.current = null;
      setWorking('');
    }
  }

  async function useToken() {
    if (working || !token.trim()) return;
    setWorking('Syncing your start.gg account…');
    setFailure('');
    try {
      if (!/^[A-Za-z0-9_-]{12,200}$/.test(token.trim())) throw new Error('Enter a valid start.gg personal access token.');
      await accept({ accessToken: token.trim() });
      setToken('');
    } catch (err) {
      setFailure(err instanceof Error ? err.message : 'Could not sync the account.');
    } finally {
      setWorking('');
    }
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={local.welcomeScroll}>
      <View style={local.welcome}>
        <Image accessible={false} source={appIcon} style={local.welcomeIcon} />
        <Text accessibilityRole="header" style={styles.profileTitle}>Smashcapes</Text>
        <Text style={styles.muted}>Connect start.gg to sync your Ultimate profile and tournaments.</Text>
        {loading ? <Message title="Syncing your account" loading /> : <>
          <Button label="Connect with start.gg" disabled={!hasOAuthGateway || !!working} onPress={() => { void connect(); }} />
          {!hasOAuthGateway && <Text style={styles.small}>Browser sign-in becomes available when the Smashcapes authorization service is configured.</Text>}
          <Button label={manual ? 'Hide developer options' : 'Use a developer token'} disabled={!!working} onPress={() => setManual(!manual)} />
          {manual && <View style={styles.sections}>
            <TextInput accessibilityLabel="start.gg personal access token" value={token} onChangeText={setToken}
              placeholder="start.gg personal access token" placeholderTextColor={theme.muted} secureTextEntry
              autoComplete="off" autoCapitalize="none" autoCorrect={false} maxLength={200} style={styles.modalInput} />
            <Button label="Sync account" disabled={!token.trim() || !!working} onPress={() => { void useToken(); }} />
          </View>}
          {!!working && <Message title={working} loading />}
          {!!working && oauth.current && <Button label="Cancel sign-in" onPress={() => oauth.current?.abort()} />}
          {!!failure && <Text accessibilityLiveRegion="polite" style={styles.lossText}>{failure}</Text>}
          {!!error && <>
            <Message title="Could not restore your account" detail={error} action={retry} />
            <Button label="Forget saved connection" disabled={!!working} onPress={discard} />
          </>}
        </>}
      </View>
    </ScrollView>
  );
}

function BottomTabs({ selected, change }: { selected: Tab; change: (tab: Tab) => void }) {
  const items: { id: Tab; title: string }[] = [{ id: 'profile', title: 'My profile' }, { id: 'events', title: 'My events' }, { id: 'saved', title: 'Saved' }];
  return (
    <View accessibilityRole="tablist" style={local.bottom}>
      {items.map(item => {
        const active = item.id === selected;
        const color = active ? theme.accent : theme.muted;
        return <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected: active }}
          onPress={() => change(item.id)} style={({ pressed }) => [local.bottomTab, active && local.activeBottom, pressed && styles.pressed]}>
          {item.id === 'profile' ? <View style={local.tabGlyph}>
            <View style={[local.profileHead, { borderColor: color }]} />
            <View style={[local.profileBody, { borderColor: color }]} />
          </View> : item.id === 'saved' ? <Text accessible={false} style={{ color, fontSize: 19, lineHeight: 20 }}>★</Text> : <View style={[local.calendar, { borderColor: color }]}>
            <View style={[local.calendarLine, { backgroundColor: color }]} />
          </View>}
          <Text style={[local.tabText, { color }]}>{item.title}</Text>
        </Pressable>;
      })}
    </View>
  );
}

function Workspace({ link, disconnect }: { link: Link; disconnect: () => void }) {
  const [tab, setTab] = useState<Tab>('profile');
  const [stack, setStack] = useState<Destination[]>([]);
  const [menu, setMenu] = useState(false);
  const [settings, setSettings] = useState(false);
  const [threshold, setThreshold] = useState(defaultSecondaryThreshold);
  const refresh = useRef<(() => void) | null>(null);
  const preferenceWrites = useRef(Promise.resolve());
  useEffect(() => {
    let current = true;
    void readCacheFile('preferences').then(saved => {
      if (current && saved && thresholds.some(option => option.value === saved)) setThreshold(Number(saved));
    }).catch(() => {});
    return () => { current = false; };
  }, []);

  function changeThreshold(value: string) {
    setThreshold(Number(value));
    preferenceWrites.current = preferenceWrites.current.then(() => writeCacheFile('preferences', value)).catch(() => {});
  }

  const current = stack.at(-1);
  const viewingBracket = current?.type === 'bracket';
  const back = () => setStack(previous => previous.slice(0, -1));
  const push = (type: Destination['type'], id: string, pool?: string) => {
    if (!/^\d{1,18}$/.test(id)) return;
    setStack(items => items.at(-1)?.type === type && items.at(-1)?.id === id && items.at(-1)?.pool === pool ? items : [...items, { type, id, pool }]);
  };
  const openPlayer = (id: string) => push('player', id);
  const openEvent = (id: string) => push('event', id);
  const openBracket = (id: string, pool?: string) => push('bracket', id, pool);
  const openSet = (id: string) => push('set', id);
  const openScout = (id: string) => push('scout', id);
  const openCompare = (id: string) => push('compare', id);
  const viewer = link.account.player;

  function profile(id: string, active: boolean, scout = false) {
    return <ProfileScreen active={active} threshold={threshold} key={id} id={id} request={link.request}
      viewerId={viewer?.id} scout={scout} openPlayer={openPlayer} openEvent={openEvent} openSet={openSet} openCompare={openCompare} />;
  }

  function screen(item: Destination, active: boolean) {
    const route = { active, id: item.id, request: link.request };
    switch (item.type) {
      case 'event': return <EventScreen {...route} account={link.account} openPlayer={openPlayer} openBracket={openBracket}
        openScout={openScout} openSet={openSet} />;
      case 'bracket': return <BracketViewer {...route} initialPool={item.pool} openPlayer={openPlayer} openSet={openSet} />;
      case 'set': return <SetScreen {...route} openPlayer={openPlayer} openEvent={openEvent} />;
      case 'compare': return <CompareScreen {...route} viewer={viewer} openEvent={openEvent} openSet={openSet} />;
      case 'player':
      case 'scout': return profile(item.id, active, item.type === 'scout');
    }
  }
  useEffect(() => {
    if (!current || Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => subscription.remove();
  }, [current]);

  return (
    <PageRefresh.Provider value={refresh}>
      <View style={[styles.header, viewingBracket && { minHeight: 46, paddingHorizontal: 10 }]}>
        {viewingBracket ? <Text accessibilityRole="header" style={styles.rowTitle}>Bracket</Text> : <View style={styles.brand}>
          <Image accessible={false} source={appIcon} style={local.toolbarIcon} />
          <Text style={styles.brandName}>Smash<Text style={styles.accent}>capes</Text></Text>
        </View>}
        <View style={local.headerActions}>
          {current && <Button label="‹ Back" onPress={back} />}
          <Pressable accessibilityRole="button" accessibilityLabel="More options" onPress={() => setMenu(true)}
            style={({ pressed }) => [local.more, pressed && styles.pressed]}>
            {[0, 1, 2].map(dot => <View key={dot} style={local.dot} />)}
          </Pressable>
        </View>
      </View>
      <View style={styles.flex}>
        <View style={current ? local.hidden : styles.flex}>
          {tab === 'events' ? <MyEvents active={!current} account={link.account} request={link.request} openEvent={openEvent} /> :
            tab === 'saved' ? <SavedScreen openPlayer={openPlayer} openEvent={openEvent} /> :
              viewer ? profile(viewer.id, !current) :
                <Message title="Account connected" detail="This start.gg account has no linked player profile yet." />}
        </View>
        {stack.map((item, index) => (
          <View key={`${index}-${item.type}-${item.id}-${item.pool ?? ''}`} style={index === stack.length - 1 ? styles.flex : local.hidden}>
            {screen(item, index === stack.length - 1)}
          </View>
        ))}
      </View>
      {!viewingBracket && <BottomTabs selected={tab} change={next => { setTab(next); setStack([]); }} />}
      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <View style={local.overlay}>
          <Pressable accessibilityLabel="Close menu" onPress={() => setMenu(false)} style={StyleSheet.absoluteFill} />
          <View style={local.menu}>
            {!!refresh.current && <Pressable accessibilityRole="button" style={local.menuItem}
              onPress={() => { setMenu(false); refresh.current?.(); }}>
              <Text style={styles.rowTitle}>Refresh</Text>
            </Pressable>}
            <Pressable accessibilityRole="button" style={local.menuItem} onPress={() => { setMenu(false); setSettings(true); }}>
              <Text style={styles.rowTitle}>Settings</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={settings} transparent animationType="fade" onRequestClose={() => setSettings(false)}>
        <View style={local.settingsOverlay}>
          <View style={local.settings}>
            <Panel title="Settings">
              <View style={styles.profileIdentity}>
                <Avatar tag={link.account.player?.tag || link.account.name} uri={link.account.player?.avatar} />
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>{link.account.player?.tag || link.account.name || 'start.gg account'}</Text>
                  <Text style={styles.small}>Connected to start.gg</Text>
                </View>
              </View>
              <View style={styles.spaceBetween}>
                <Text style={[styles.muted, styles.flex]}>Minimum pick share for a secondary</Text>
                <Dropdown options={thresholds} selected={String(threshold)} onChange={changeThreshold} label="Secondary threshold" />
              </View>
              <View style={styles.wrap}>
                <Button label="Done" onPress={() => setSettings(false)} />
                <Button label="Disconnect" onPress={() => { setSettings(false); disconnect(); }} />
              </View>
            </Panel>
          </View>
        </View>
      </Modal>
    </PageRefresh.Provider>
  );
}

export default function App() {
  const [link, setLink] = useState<Link | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    (async () => {
      const credentials = await restoreCredentials();
      if (!credentials) return;
      const request = createAccountRequest(credentials);
      const account = await readAccount(request);
      if (current) setLink({ account, request });
    })().catch(err => {
      if (current) setError(err.message);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [retry]);

  async function accept(incoming: Credentials) {
    const credentials = { ...incoming, cacheScope: `account-${Date.now()}-${Math.random().toString(36).slice(2)}` };
    const request = createAccountRequest(credentials);
    const account = await readAccount(request);
    await persistCredentials(credentials);
    setError('');
    setLink({ account, request });
  }

  async function disconnect() {
    try {
      const saved = await restoreCredentials();
      const request = link?.request ?? (saved ? createAccountRequest(saved) : null);
      await persistCredentials(null);
      await request?.close(true);
      setError('');
      setLink(null);
    } catch {
      setError('Could not remove the connection from secure storage.');
    }
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root}>
        <StatusBar barStyle="light-content" />
        {link ? <>
          {!!error && <Text accessibilityLiveRegion="polite" style={styles.lossText}>{error}</Text>}
          <SavedProvider accountId={link.account.id} key={link.account.id}>
            <Workspace link={link} disconnect={() => { void disconnect(); }} />
          </SavedProvider>
        </> : <Welcome accept={accept} loading={loading} error={error}
          retry={() => setRetry(n => n + 1)} discard={() => { void disconnect(); }} />}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const local = StyleSheet.create({
  welcomeScroll: { flexGrow: 1, justifyContent: 'center', padding: 22 },
  welcome: {
    width: '100%', maxWidth: 450, alignSelf: 'center', gap: 14, padding: 24, backgroundColor: theme.window,
    borderWidth: 1, borderColor: theme.border, borderRadius: 10,
  },
  welcomeIcon: { width: 85, height: 85 },
  toolbarIcon: { width: 33, height: 33 },
  bottom: { minHeight: 62, flexDirection: 'row', borderTopWidth: 1, borderTopColor: theme.border, backgroundColor: theme.window },
  bottomTab: { flex: 1, paddingVertical: 7, gap: 4, justifyContent: 'center', alignItems: 'center', borderTopWidth: 2, borderTopColor: 'transparent' },
  activeBottom: { borderTopColor: theme.accent, backgroundColor: theme.button },
  tabText: { fontSize: 12, fontWeight: '600' },
  tabGlyph: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center', gap: 2 },
  profileHead: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
  profileBody: { width: 15, height: 7, borderRadius: 4, borderWidth: 1.5 },
  calendar: { width: 17, height: 16, marginVertical: 2, borderWidth: 1.5, borderRadius: 3, paddingTop: 3 },
  calendarLine: { height: 1.5 },
  hidden: { display: 'none' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  more: { width: 42, height: 44, justifyContent: 'center', alignItems: 'center', gap: 3, borderRadius: 5 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: theme.text },
  overlay: { flex: 1, backgroundColor: '#10132044', alignItems: 'flex-end', paddingTop: 64, paddingRight: 12 },
  menu: { backgroundColor: theme.window, borderWidth: 1, borderColor: theme.border, borderRadius: 7, minWidth: 180 },
  menuItem: { padding: 14, minHeight: 48 },
  settingsOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#10132099', padding: 20 },
  settings: { width: '100%', maxWidth: 400 },
});
