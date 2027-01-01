import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, BackHandler, Image, Linking, Modal, Platform, Pressable, ScrollView, StatusBar,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import appConfig from '../app.json';
import { UpdateLink, UpdateProvider } from './updates';
import { Credits } from './credits';
import { defaultGame, games, isGame } from '../shared/games.mjs';
import type { GameKey } from '../shared/games.mjs';
import { GameContext, GameLogo } from './game';
import { beginConnection, createAccountRequest, hasOAuthGateway, pollConnection } from './account';
import { persistCredentials, restoreCredentials } from './credentials';
import type { Credentials } from './credentials';
import { BracketViewer, EventScreen, TournamentScreen, TournamentsScreen } from './event-screens';
import { ProfileScreen } from './profile-screen';
import { CompareScreen } from './profile-insights';
import { SavedProvider, SavedScreen, StarIcon } from './saved';
import { SetScreen } from './set-screen';
import { FightersScreen, FighterScreen, FighterTierScreen } from './fighter-screens';
import { CommunityTierPostScreen, TierLibrary } from './tier-library';
import { useFighterCatalog } from './fighter-catalog-cache';
import type { PublicationType } from './fighter-catalog';
import { HorizontalScroll, useNavigationDrawer } from './use-navigation-drawer';
import { fighterId } from './fighters';
import { Avatar, Button, Dropdown, Message, Panel, styles, theme } from './ui';
import { readAccount } from '../shared/account-data.mjs';
import type { Account } from '../shared/account-data.mjs';
import { PageRefresh, useRefreshIndicator } from './page-refresh';
import { ActionItems, PageActions } from './context-actions';
import type { ContextAction } from './context-actions';
import { readCacheFile, writeCacheFile } from './cache-storage';
import { defaultSecondaryThreshold, defaultPocketThreshold } from '../shared/character-roles.mjs';

type Link = { account: Account; request: ReturnType<typeof createAccountRequest> };
type Section = 'profile' | 'events' | 'fighters' | 'tier-lists' | 'saved';
type Destination = { type: 'player' | 'scout' | 'tournament' | 'event' | 'bracket' | 'set' | 'compare' | 'fighter' |
  'tier-list' | 'fighter-publications' | 'matchup-chart' | 'publication' | 'community-tier-post'; id: string; game: GameKey; pool?: string };

const thresholds = ['1', '2', '3', '5', '10', '15', '20', '25'].map(value => ({ value, label: `${value}%` }));
const headerHeight = 50;
const bracketHeaderHeight = 46;
const headerButtonSize = 40;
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
        <Text style={styles.muted}>Connect start.gg to sync your profile and tournaments.</Text>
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

function NavigationDrawer({ drawer, selected, change, game, changeGame }: {
  drawer: ReturnType<typeof useNavigationDrawer>; selected: Section; change: (section: Section) => void;
  game: GameKey; changeGame: (game: GameKey) => void;
}) {
  const { width, progress, visible, close } = drawer;
  const [credits, setCredits] = useState(false);
  const items: { id: Section; title: string }[] = [
    { id: 'profile', title: 'Profile' }, { id: 'events', title: 'Tournaments' },
    { id: 'fighters', title: 'Fighters' }, { id: 'tier-lists', title: 'Tier Lists' }, { id: 'saved', title: 'Saved' },
  ];
  return (
    <View style={[StyleSheet.absoluteFill, local.drawerOverlay]} pointerEvents={visible ? 'auto' : 'none'}
      accessibilityElementsHidden={!visible} importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, local.drawerBackdrop, { opacity: progress }]} />
      <Pressable accessible={false} focusable={false} onPress={() => close()} style={StyleSheet.absoluteFill} />
      <Animated.View testID="navigation-drawer" accessibilityViewIsModal aria-hidden={!visible}
        style={[local.drawer, { width,
          transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }) }] }]}>
        <View style={local.drawerHeader}>
          <Text accessibilityRole="header" style={styles.rowTitle}>Menu</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close navigation" hitSlop={2} focusable={visible} onPress={() => close()}
            style={({ pressed }) => [local.headerButton, pressed && styles.pressed]}>
            <Text accessible={false} style={local.closeGlyph}>×</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={local.drawerItems}>
          <View style={local.gamePicker}>
            <Dropdown label="Choose game" selected={game} showCheck
              options={(Object.keys(games) as GameKey[]).map(value => ({
                value, label: games[value].label, icon: <GameLogo game={value} width={72} height={28} decorative />,
              }))}
              onChange={value => close(() => changeGame(value))} />
          </View>
          {items.map(item => {
            const active = item.id === selected;
            const color = active ? theme.accent : theme.muted;
            return <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: active }}
              focusable={visible} onPress={() => close(() => change(item.id))} style={({ pressed }) => [local.drawerItem, active && local.activeDrawerItem, pressed && styles.pressed]}>
              {item.id === 'profile' ? <View style={local.tabGlyph}>
                <View style={[local.profileHead, { borderColor: color }]} />
                <View style={[local.profileBody, { borderColor: color }]} />
              </View> : item.id === 'saved' ? <StarIcon color={color} filled size={19} /> :
                item.id === 'fighters' ? <View accessible={false} style={local.fighterGlyph}>
                  {[0, 1, 2, 3].map(square => <View key={square} style={[local.fighterSquare, { borderColor: color }]} />)}
                </View> : item.id === 'tier-lists' ? <View accessible={false} style={local.tabGlyph}>
                  {[16, 13, 10].map(width => <View key={width} style={[local.tierLine, { width, backgroundColor: color }]} />)}
                </View> : <View style={[local.calendar, { borderColor: color }]}>
                <View style={[local.calendarLine, { backgroundColor: color }]} />
              </View>}
              <Text style={[local.drawerLabel, { color }]}>{item.title}</Text>
            </Pressable>;
          })}
        </ScrollView>
        <Pressable accessibilityRole="link" focusable={visible} onPress={() => close(() => setCredits(true))}
          style={{ alignSelf: 'flex-start', paddingHorizontal: 20, paddingVertical: 10 }}>
          <Text style={styles.muted}>Credits</Text>
        </Pressable>
        <View style={[styles.spaceBetween, local.drawerVersion]}>
          <Text style={styles.small}>v{appConfig.expo.version}</Text>
          <UpdateLink />
        </View>
      </Animated.View>
      <Credits visible={credits} close={() => setCredits(false)} />
    </View>
  );
}

function Workspace({ link, disconnect }: { link: Link; disconnect: () => void }) {
  const insets = useSafeAreaInsets();
  const [section, setSection] = useState<Section>('profile');
  const [selectedGame, setGame] = useState<GameKey | null>(null);
  const game = selectedGame ?? defaultGame;
  const [stack, setStack] = useState<Destination[]>([]);
  const [menu, setMenu] = useState(false);
  const [settings, setSettings] = useState(false);
  const [pocketThreshold, setPocketThreshold] = useState(defaultPocketThreshold);
  const [threshold, setThreshold] = useState(defaultSecondaryThreshold);
  const pageActions = useRef<(() => ContextAction[]) | null>(null);
  const preferenceWrites = useRef(Promise.resolve());
  const gameWrites = useRef(Promise.resolve());
  const changedGame = useRef(false);
  const navigate = useCallback((next: Section) => {
    setSection(next);
    setStack([]);
  }, []);
  useEffect(() => {
    let current = true;
    void readCacheFile('active-game').then(saved => {
      if (current && !changedGame.current) setGame(isGame(saved) ? saved : defaultGame);
    }).catch(() => { if (current && !changedGame.current) setGame(defaultGame); });
    void readCacheFile('pocket-threshold').then(saved => {
      if (current && saved && thresholds.some(option => option.value === saved)) setPocketThreshold(Number(saved));
    }).catch(() => {});
    void readCacheFile('preferences').then(saved => {
      if (current && saved && thresholds.some(option => option.value === saved)) setThreshold(Number(saved));
    }).catch(() => {});
    return () => { current = false; };
  }, []);

  function changeThreshold(value: string) {
    setThreshold(Number(value));
    preferenceWrites.current = preferenceWrites.current.then(() => writeCacheFile('preferences', value)).catch(() => {});
  }

  function selectGame(next: GameKey) {
    changedGame.current = true;
    setGame(next);
    setStack(items => {
      const current = items.at(-1);
      if (current?.type === 'player' || current?.type === 'scout') {
        return current.game === next ? items : [...items.slice(0, -1), { ...current, game: next }];
      }
      return [];
    });
    gameWrites.current = gameWrites.current.then(() => writeCacheFile('active-game', next)).catch(() => {});
  }

  const current = stack.at(-1);
  const { refresh, status, run } = useRefreshIndicator(current ?? section + game);
  const activeGame = current?.game ?? game;
  const catalog = useFighterCatalog(section === 'tier-lists' || current?.type === 'fighter' ||
    current?.type === 'tier-list' || current?.type === 'fighter-publications' || current?.type === 'matchup-chart' || current?.type === 'publication', activeGame);
  const viewingBracket = current?.type === 'bracket';
  const drawer = useNavigationDrawer(!viewingBracket, insets.top + headerHeight);
  const back = () => setStack(previous => previous.slice(0, -1));
  const push = (type: Destination['type'], id: string, pool?: string, destinationGame: GameKey = activeGame) => {
    if (type === 'fighter' || type === 'fighter-publications' ? fighterId(id, destinationGame) !== id :
      type === 'tier-list' || type === 'matchup-chart' || type === 'publication' || type === 'community-tier-post' ? !/^[a-z0-9][a-z0-9_-]{0,99}$/.test(id) : !/^\d{1,18}$/.test(id)) return;
    setStack(items => items.at(-1)?.type === type && items.at(-1)?.id === id && items.at(-1)?.pool === pool && items.at(-1)?.game === destinationGame ? items : [...items, { type, id, pool, game: destinationGame }]);
  };
  const openPlayer = (id: string) => push('player', id);
  const openEvent = (id: string, eventGame?: GameKey) => push('event', id, undefined, eventGame);
  const openTournament = (id: string) => {
    const parent = stack.at(-2);
    if (parent?.type === 'tournament' && parent.id === id) back();
    else push('tournament', id);
  };
  const openBracket = (id: string, pool?: string) => push('bracket', id, pool);
  const openSet = (id: string) => push('set', id);
  const openScout = (id: string) => push('scout', id);
  const openCompare = (id: string) => push('compare', id);
  const openFighter = (id: string) => push('fighter', id);
  const openFighterPublications = (id: string) => push('fighter-publications', id);
  const openPublication = (type: PublicationType, id: string) =>
    push(type === 'tier-list' || type === 'matchup-chart' ? type : 'publication', id);
  const openCommunity = (id: string) => push('community-tier-post', id);
  const viewer = link.account.player;

  function profile(id: string, active: boolean, initialTab?: 'Scout') {
    return <ProfileScreen active={active} threshold={threshold} pocketThreshold={pocketThreshold} key={id} id={id} request={link.request}
      viewerId={viewer?.id} initialTab={initialTab} openPlayer={openPlayer} openEvent={openEvent} openSet={openSet} openCompare={openCompare}
      openFighter={openFighter} />;
  }

  function screen(item: Destination, active: boolean) {
    const route = { active, id: item.id, request: link.request };
    switch (item.type) {
      case 'tournament': return <TournamentScreen {...route} openEvent={openEvent} />;
      case 'event': return <EventScreen {...route} account={link.account} openPlayer={openPlayer} openBracket={openBracket}
        openScout={openScout} openSet={openSet} openTournament={openTournament} />;
      case 'bracket': return <BracketViewer {...route} initialPool={item.pool} openPlayer={openPlayer} openSet={openSet} />;
      case 'set': return <SetScreen {...route} openPlayer={openPlayer} openEvent={openEvent} />;
      case 'compare': return <CompareScreen {...route} viewer={viewer} openEvent={openEvent} openSet={openSet} />;
      case 'fighter': return <FighterScreen {...route} catalog={catalog} viewerId={viewer?.id}
        openFighter={openFighter} openPublication={openPublication} openFighterPublications={openFighterPublications} openPlayer={openPlayer} openEvent={openEvent} />;
      case 'tier-list':
      case 'matchup-chart':
      case 'publication': return <FighterTierScreen {...route} catalog={catalog} openFighter={openFighter} type={item.type} />;
      case 'community-tier-post': return <CommunityTierPostScreen {...route} accountId={link.account.id}
        accessToken={link.request.accessToken} openFighter={openFighter} openPlayer={openPlayer} back={back} />;
      case 'fighter-publications': return <TierLibrary active={active} catalog={catalog} initialFighter={item.id}
        accountId={link.account.id} accessToken={link.request.accessToken} request={link.request} openPlayer={openPlayer}
        openPublication={openPublication} openCommunity={openCommunity} />;
      case 'player': return profile(item.id, active);
      case 'scout': return profile(item.id, active, 'Scout');
    }
  }
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (drawer.visible) { drawer.close(); return true; }
      if (current) { back(); return true; }
      return false;
    });
    return () => subscription.remove();
  }, [current, drawer.visible, drawer.close]);

  return (
    <HorizontalScroll.Provider value={drawer.scrolling}>
    <PageRefresh.Provider value={refresh}><PageActions.Provider value={pageActions}>
      <View style={styles.flex} {...drawer.panHandlers}>
        <View style={styles.flex} accessibilityElementsHidden={drawer.visible}
          importantForAccessibility={drawer.visible ? 'no-hide-descendants' : 'auto'} aria-hidden={drawer.visible}>
          <View style={[local.header, viewingBracket && local.bracketHeader]}>
            <View style={local.headerActions}>
              <Pressable accessibilityRole="button" accessibilityLabel="Open navigation" accessibilityState={{ expanded: drawer.visible }}
                hitSlop={2} onPressIn={drawer.open} onPress={drawer.open} style={({ pressed }) => [local.headerButton, pressed && styles.pressed]}>
                {[0, 1, 2].map(line => <View key={line} style={local.menuLine} />)}
              </Pressable>
            </View>
            {status === 'loading' && <ActivityIndicator accessibilityLabel="Refreshing" color={theme.accent} size="small" style={local.spinner} />}
            <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit
              style={[styles.brandName, local.headerTitle]}>Smash<Text style={styles.accent}>capes</Text></Text>
            <View style={[local.headerActions, local.rightActions]}>
              {current && <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={2} onPress={back}
                style={({ pressed }) => [local.headerButton, pressed && styles.pressed]}>
                <View style={local.backGlyph} />
              </Pressable>}
              <Pressable accessibilityRole="button" accessibilityLabel="More options" hitSlop={2} onPress={() => setMenu(true)}
                style={({ pressed }) => [local.headerButton, pressed && styles.pressed]}>
                {[0, 1, 2].map(dot => <View key={dot} style={local.dot} />)}
              </Pressable>
            </View>
          </View>
          <View style={styles.flex}>
            {status && status !== 'loading' && <View pointerEvents="none" style={local.refreshNotice}>
              <Text accessibilityLiveRegion="polite" style={[styles.small, { color: status === 'updated' ? theme.positive : theme.loss }]}>
                {status === 'updated' ? '✓ Updated' : 'Couldn’t refresh'}
              </Text>
            </View>}
            <View key={game} style={current ? local.hidden : styles.flex}>
              <GameContext.Provider value={game}>
              {selectedGame && (section === 'events' ? <TournamentsScreen active={!current} account={link.account} request={link.request}
                openEvent={openEvent} openTournament={openTournament} /> :
                section === 'saved' ? <SavedScreen open={(type, id, savedGame) => push(type, id, undefined, savedGame)} /> :
                  section === 'fighters' ? <FightersScreen openFighter={openFighter} /> :
                    section === 'tier-lists' ? <TierLibrary active={!current} catalog={catalog} accountId={link.account.id}
                      accessToken={link.request.accessToken} request={link.request} openPlayer={openPlayer}
                      openPublication={openPublication} openCommunity={openCommunity} /> :
                  viewer ? profile(viewer.id, !current) :
                    <Message title="Account connected" detail="This start.gg account has no linked player profile yet." />)}
              </GameContext.Provider>
            </View>
            {stack.map((item, index) => (
              <View key={`${index}-${item.game}-${item.type}-${item.id}-${item.pool ?? ''}`} style={index === stack.length - 1 ? styles.flex : local.hidden}>
                <GameContext.Provider value={item.game}>{screen(item, index === stack.length - 1)}</GameContext.Provider>
              </View>
            ))}
          </View>
        </View>
        <NavigationDrawer drawer={drawer} selected={section} change={navigate} game={activeGame} changeGame={selectGame} />
        <Modal visible={menu} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent
          onRequestClose={() => setMenu(false)}>
          <View style={[local.overlay, { paddingTop: insets.top + (viewingBracket ? bracketHeaderHeight : headerHeight), paddingRight: insets.right + 6 }]}>
            <Pressable accessibilityLabel="Close menu" onPress={() => setMenu(false)} style={StyleSheet.absoluteFill} />
            <View style={local.menu}>
              {!!refresh.current && <Pressable accessibilityRole="button" disabled={status === 'loading'} style={local.menuItem}
                onPress={() => { setMenu(false); void run(); }}>
                <Text style={styles.rowTitle}>{status === 'loading' ? 'Refreshing…' : 'Refresh'}</Text>
              </Pressable>}
              <ActionItems actions={pageActions.current?.() ?? []} close={() => setMenu(false)} />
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
                <View style={styles.spaceBetween}>
                  <Text style={[styles.muted, styles.flex]}>Minimum pick share for a pocket</Text>
                  <Dropdown options={thresholds} selected={String(pocketThreshold)} label="Pocket threshold" onChange={value => {
                    setPocketThreshold(Number(value));
                    preferenceWrites.current = preferenceWrites.current.then(() => writeCacheFile('pocket-threshold', value)).catch(() => {});
                  }} />
                </View>
                <View style={styles.wrap}>
                  <Button label="Done" onPress={() => setSettings(false)} />
                  <Button label="Disconnect" onPress={() => { setSettings(false); disconnect(); }} />
                </View>
              </Panel>
            </View>
          </View>
        </Modal>
      </View>
    </PageActions.Provider></PageRefresh.Provider>
    </HorizontalScroll.Provider>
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
        <UpdateProvider>
        {link ? <>
          {!!error && <Text accessibilityLiveRegion="polite" style={styles.lossText}>{error}</Text>}
          <SavedProvider accountId={link.account.id} key={link.account.id}>
            <Workspace link={link} disconnect={() => { void disconnect(); }} />
          </SavedProvider>
        </> : <Welcome accept={accept} loading={loading} error={error}
          retry={() => setRetry(n => n + 1)} discard={() => { void disconnect(); }} />}
        </UpdateProvider>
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
  drawerOverlay: { alignItems: 'flex-start', zIndex: 10, overflow: 'hidden' },
  drawerBackdrop: { backgroundColor: '#10132099' },
  drawer: { flex: 1, backgroundColor: theme.window, borderRightWidth: 1, borderColor: theme.border },
  drawerHeader: { flexDirection: 'row', minHeight: headerHeight, paddingLeft: 20, paddingRight: 8, alignItems: 'center',
    justifyContent: 'space-between', borderBottomWidth: 1, borderColor: theme.border },
  drawerItems: { padding: 8, gap: 1 },
  gamePicker: { marginBottom: 7 },
  drawerVersion: { paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderColor: theme.border },
  drawerItem: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 9,
    borderLeftWidth: 3, borderLeftColor: 'transparent', borderRadius: 5 },
  activeDrawerItem: { borderLeftColor: theme.accent, backgroundColor: theme.button },
  drawerLabel: { fontSize: 16, fontWeight: '600' },
  closeGlyph: { color: theme.text, fontSize: 25, lineHeight: 28 },
  tabGlyph: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center', gap: 2 },
  fighterGlyph: { width: 20, height: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 2, padding: 2 },
  fighterSquare: { width: 7, height: 7, borderWidth: 1, borderRadius: 2 },
  tierLine: { height: 2, borderRadius: 1, alignSelf: 'flex-start', marginLeft: 2 },
  profileHead: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
  profileBody: { width: 15, height: 7, borderRadius: 4, borderWidth: 1.5 },
  calendar: { width: 17, height: 16, marginVertical: 2, borderWidth: 1.5, borderRadius: 3, paddingTop: 3 },
  calendarLine: { height: 1.5 },
  hidden: { display: 'none' },
  header: { minHeight: headerHeight, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center',
    backgroundColor: theme.window, borderBottomWidth: 1, borderColor: theme.border },
  bracketHeader: { minHeight: bracketHeaderHeight },
  headerActions: { width: headerButtonSize * 2, flexDirection: 'row', alignItems: 'center' },
  rightActions: { justifyContent: 'flex-end' },
  headerTitle: { flex: 1, textAlign: 'center' },
  spinner: { position: 'absolute', left: 50 },
  refreshNotice: { position: 'absolute', top: 4, alignSelf: 'center', zIndex: 3,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: theme.button },
  headerButton: { width: headerButtonSize, height: headerButtonSize, justifyContent: 'center', alignItems: 'center', gap: 4, borderRadius: 5 },
  menuLine: { width: 18, height: 2, borderRadius: 1, backgroundColor: theme.text },
  backGlyph: { width: 10, height: 10, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: theme.text,
    transform: [{ rotate: '45deg' }] },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: theme.text },
  overlay: { flex: 1, backgroundColor: '#10132044', alignItems: 'flex-end' },
  menu: { backgroundColor: theme.window, borderWidth: 1, borderColor: theme.border, borderRadius: 7, minWidth: 180 },
  menuItem: { paddingHorizontal: 14, paddingVertical: 8, minHeight: 42, justifyContent: 'center' },
  settingsOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#10132099', padding: 20 },
  settings: { width: '100%', maxWidth: 400 },
});
