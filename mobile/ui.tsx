import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';
import type { RecordLine } from './api';
import { fighterArtwork } from './fighters';
import { useGame } from './game';
import { HorizontalScroll } from './use-navigation-drawer';

export const theme = {
  base: '#141722', window: '#1c2030', text: '#eef0fb', button: '#262c40', border: '#38415a',
  muted: '#a8b0c8', inset: '#1a1e2c', hover: '#2e364e', selection: '#254455',
  accent: '#75deed', positive: '#88e3ad', loss: '#f2a8b2',
};
const controlHeight = 36;
const controlHitSlop = { top: 4, bottom: 4 };

const date = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
export const showDate = (seconds: number) => seconds ? date.format(seconds * 1000) : '';
export const percent = (wins: number, total: number) => total ? `${(100 * wins / total).toFixed(1)}%` : '—';
export const record = ({ wins, losses }: RecordLine) => `${wins}–${losses}`;
export const count = (n: number, label: string) => `${n.toLocaleString()} ${label}${n === 1 ? '' : 's'}`;

export function PlayerName({ tag, prefix, style, numberOfLines, suffix }: {
  tag: string; prefix?: string; style?: StyleProp<TextStyle>; numberOfLines?: number; suffix?: string;
}) {
  const team = prefix?.trim();
  return <Text style={style ?? styles.rowTitle} numberOfLines={numberOfLines}>
    {!!team && <Text style={styles.playerPrefix}>{team}{' '}</Text>}{tag}{suffix}
  </Text>;
}

export function startgg(path: string) {
  if (/^(user|tournament)\/[\w/-]+$/i.test(path)) {
    void Linking.openURL(`https://www.start.gg/${path}`).catch(error => console.warn(error));
  }
}

export function Button({ label, onPress, disabled = false, role = 'button' }: {
  label: string; onPress: () => void; disabled?: boolean; role?: 'button' | 'link';
}) {
  return (
    <Pressable accessibilityRole={role} accessibilityState={{ disabled }} hitSlop={controlHitSlop} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed, disabled && styles.disabled]}>
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

export function CategoryTabs<T extends string>({ options, selected, onChange, label }: {
  options: readonly { value: T; label: string }[]; selected: T; onChange: (value: T) => void; label: string;
}) {
  const scrolling = React.useContext(HorizontalScroll);
  const strip = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const tabs = useRef(new Map<T, { x: number; width: number }>());
  const viewport = useRef({ x: 0, width: 0 });
  const active = useRef(selected);
  active.current = selected;

  function reveal(value: T, animated: boolean) {
    const tab = tabs.current.get(value);
    const { x, width } = viewport.current;
    if (!tab || !width) return;
    if (tab.x < x) strip.current?.scrollTo({ x: tab.x, animated });
    else if (tab.x + tab.width > x + width) strip.current?.scrollTo({ x: tab.x + tab.width - width, animated });
  }
  useEffect(() => reveal(selected, true), [selected]);

  return <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} style={styles.tabs}
    contentContainerStyle={styles.tabRow} accessibilityRole="tablist" accessibilityLabel={label}
    onTouchStart={() => { if (scrolling && viewport.current.x > 0) scrolling.current = true; }}
    onLayout={event => { viewport.current.width = event.nativeEvent.layout.width; reveal(active.current, false); }}
    onScroll={event => { viewport.current.x = event.nativeEvent.contentOffset.x; }} scrollEventThrottle={16}>
    {options.map(option => <Pressable key={option.value} accessibilityRole="tab"
      onLayout={event => {
        tabs.current.set(option.value, event.nativeEvent.layout);
        if (option.value === active.current) reveal(option.value, false);
      }}
      accessibilityState={{ selected: option.value === selected }} onPress={() => onChange(option.value)}
      style={({ pressed }) => [styles.tab, option.value === selected && styles.activeTab, pressed && styles.pressed]}>
      <Text style={option.value === selected ? styles.accent : styles.muted}>{option.label}</Text>
    </Pressable>)}
  </ScrollView>;
}

export function Dropdown<T extends string>({ options, selected, onChange, label, searchable, initiallyOpen = false, showCheck = false }: {
  options: readonly { value: T; label: string; icon?: React.ReactNode; prefix?: string; aliases?: string[] }[];
  selected: T; onChange: (value: T) => void; label: string; searchable?: boolean; initiallyOpen?: boolean; showCheck?: boolean;
}) {
  const [open, setOpen] = React.useState(initiallyOpen);
  const [search, setSearch] = React.useState('');
  const normalize = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const query = normalize(search);
  const visible = query ? options.filter(item => [item.label, item.value, ...(item.aliases ?? [])]
    .some(name => normalize(name).includes(query))) : options;
  const option = options.find(option => option.value === selected);
  const title = option?.label ?? label;
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={title === label ? label : `${label}, ${option?.prefix ? `${option.prefix} ` : ''}${title}`}
      accessibilityState={{ expanded: open }} hitSlop={controlHitSlop} onPress={() => { setSearch(''); setOpen(true); }}
      style={({ pressed }) => [styles.filter, !!option?.icon && styles.dropdownIconRow, pressed && styles.pressed]}>
      {option?.icon}
      <PlayerName tag={title} prefix={option?.prefix} style={[styles.text, !!option?.icon && styles.dropdownIconText]} suffix="  ▾" />
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.dropdownOverlay}>
        <Pressable accessibilityLabel={`Close ${label}`} onPress={() => setOpen(false)} style={StyleSheet.absoluteFill} />
        <View style={styles.dropdown}>
          <Text accessibilityRole="header" style={styles.panelTitle}>{label}</Text>
          {searchable && <TextInput accessibilityLabel="Search countries" placeholder="Search countries"
            placeholderTextColor={theme.muted} autoCorrect={false} value={search} onChangeText={setSearch} style={styles.modalInput} />}
          <ScrollView key={query} style={{ maxHeight: 320 }} keyboardShouldPersistTaps="handled">
            {!visible.length && <Text style={styles.muted}>No countries found.</Text>}
            {visible.map(option => <Pressable key={option.value} accessibilityRole="radio"
              accessibilityState={{ checked: option.value === selected }}
              onPress={() => { onChange(option.value); setOpen(false); }}
              style={({ pressed }) => [styles.dropdownItem, !!option.icon && styles.dropdownIconRow,
                option.value === selected && styles.activeButton, pressed && styles.pressed]}>
              {option.icon}
              <PlayerName tag={option.label} prefix={option.prefix}
                style={[option.value === selected ? styles.accent : styles.text, !!option.icon && styles.dropdownIconText]} />
              {showCheck && option.value === selected && <Text style={[styles.accent, { marginLeft: 'auto' }]}>✓</Text>}
            </Pressable>)}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}

export function Panel({ title, detail, children }: { title: string; detail?: string; children: React.ReactNode }) {
  return (
    <View style={styles.panel}>
      <View style={styles.panelHead}>
        <Text accessibilityRole="header" style={styles.panelTitle}>{title}</Text>
        {detail && <Text style={styles.small}>{detail}</Text>}
      </View>
      <View style={styles.panelBody}>{children}</View>
    </View>
  );
}

export function Message({ title, detail, action, loading = false }: {
  title: string; detail?: string; action?: () => void; loading?: boolean;
}) {
  return (
    <View style={styles.message} accessibilityLiveRegion="polite">
      {loading && <ActivityIndicator color={theme.accent} />}
      <Text style={styles.panelTitle}>{title}</Text>
      {detail && <Text style={styles.muted}>{detail}</Text>}
      {action && <Button label="Retry" onPress={action} />}
    </View>
  );
}

export function RemoteArt({ uri, width, height, round = false, placeholder }: {
  uri?: string; width: number | '100%'; height: number | '100%'; round?: boolean; placeholder?: React.ReactNode;
}) {
  const [broken, setBroken] = React.useState('');
  if (!uri || broken === uri) return placeholder ?? null;
  return <Image accessible={false} source={{ uri, cache: 'force-cache' }} resizeMode="cover"
    style={{ width, height, borderRadius: round && typeof height === 'number' ? height / 2 : 8, backgroundColor: theme.inset }}
    onError={() => setBroken(uri)} />;
}

export function Avatar({ tag, large = false, uri, fighter, size = large ? 72 : 36 }: {
  tag: string; large?: boolean; uri?: string; fighter?: string; size?: number;
}) {
  const game = useGame();
  return <RemoteArt uri={uri} width={size} height={size} round placeholder={fighter && fighterArtwork(fighter, 'stock', game) ? (
    <FighterArt name={fighter} size={size} variant="stock" framed={false} />
  ) : (
    <View style={[styles.avatar, large && styles.avatarLarge, { width: size, height: size }]} accessibilityElementsHidden>
      <Text style={[styles.avatarLetter, large && styles.avatarLetterLarge, size < 36 && { fontSize: 11 }]}>{Array.from(tag.trim())[0]?.toUpperCase() ?? '?'}</Text>
    </View>
  )} />;
}

export function FighterArt({ name, size, variant = size <= 40 ? 'stock' : 'portrait', framed = true }: {
  name: string; size: number; variant?: 'stock' | 'portrait'; framed?: boolean;
}) {
  const game = useGame();
  const source = fighterArtwork(name, variant, game);
  return source ? <Image accessible={false} source={source}
    style={[framed && styles.fighterArt, { width: size, height: size }]}
    resizeMode={variant === 'stock' ? 'contain' : 'cover'} /> : null;
}

export const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.base },
  flex: { flex: 1, minWidth: 0 },
  brandName: { color: theme.text, fontSize: 23, fontWeight: '800', letterSpacing: -.7 },
  mark: { width: 27, height: 27, borderWidth: 2, borderColor: theme.accent, borderRadius: 8, overflow: 'hidden', transform: [{ rotate: '-9deg' }] },
  markVertical: { position: 'absolute', left: 8, top: 0, bottom: 0, width: 3, backgroundColor: theme.accent },
  markHorizontal: { position: 'absolute', top: 14, left: 0, right: 0, height: 3, backgroundColor: theme.accent },
  workspace: { flex: 1, flexDirection: 'row', width: '100%', alignSelf: 'center' },
  workspaceWide: { maxWidth: 1560 },
  sidebar: { width: 336, borderRightWidth: 1, borderColor: theme.border },
  directory: { flex: 1, backgroundColor: theme.inset },
  directoryTop: { padding: 18, gap: 8, borderBottomWidth: 1, borderColor: theme.border, backgroundColor: theme.window },
  directoryTitle: { color: theme.text, fontSize: 26, fontWeight: '800', letterSpacing: -.7 },
  searchBox: {
    minHeight: 47, borderWidth: 1, borderColor: theme.border, borderRadius: 6, backgroundColor: theme.base,
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 11, marginTop: 6,
  },
  searchIcon: { width: 13, height: 13, borderWidth: 1.5, borderColor: theme.accent, borderRadius: 8, marginRight: 4 },
  searchHandle: { position: 'absolute', width: 6, height: 1.5, backgroundColor: theme.accent, bottom: -2, right: -4, transform: [{ rotate: '45deg' }] },
  input: { color: theme.text, flex: 1, minWidth: 0, fontSize: 14, minHeight: 42 },
  clear: { color: theme.muted, fontSize: 25, lineHeight: 27 },
  listHeading: { color: theme.muted, fontSize: 12, fontWeight: '600', padding: 16, paddingBottom: 9 },
  playerRow: {
    flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 65, marginHorizontal: 8, padding: 9,
    borderLeftWidth: 2, borderColor: 'transparent', borderRadius: 5,
  },
  selectedRow: { backgroundColor: theme.selection, borderLeftColor: theme.accent },
  avatar: {
    width: 36, height: 36, borderRadius: 7, alignItems: 'center', justifyContent: 'center',
    backgroundColor: theme.selection, borderWidth: 1, borderColor: '#4b7384',
  },
  avatarLarge: { width: 59, height: 59, borderRadius: 10 },
  avatarLetter: { color: theme.accent, fontSize: 17, fontWeight: '800' },
  avatarLetterLarge: { fontSize: 31 },
  fighterArt: { borderRadius: 6, backgroundColor: theme.selection, borderWidth: 1, borderColor: theme.border },
  sourceActions: { gap: 7, alignItems: 'flex-start' },
  lossText: { color: theme.loss, fontSize: 13 },
  modalInput: {
    color: theme.text, backgroundColor: theme.base, padding: 11, fontSize: 15, minHeight: 44,
    borderWidth: 1, borderColor: theme.border, borderRadius: 5,
  },
  emptyProfile: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 26 },
  emptyInner: { maxWidth: 430, gap: 10, borderLeftWidth: 2, borderColor: theme.accent, paddingLeft: 20 },
  profileScroll: { padding: 16, gap: 15, width: '100%', maxWidth: 1050, alignSelf: 'center' },
  hero: { gap: 16, padding: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.window, borderRadius: 8 },
  profileIdentity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  profileTitle: { color: theme.text, fontSize: 33, lineHeight: 37, fontWeight: '800', letterSpacing: -1 },
  dropdownOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#080a11b8', padding: 24 },
  dropdown: { width: '100%', maxWidth: 380, backgroundColor: theme.window, borderColor: theme.border, borderWidth: 1, borderRadius: 8, padding: 12, gap: 8 },
  dropdownItem: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 11, paddingVertical: 4, borderRadius: 4 },
  dropdownIconRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 6 },
  dropdownIconText: { flexShrink: 1, textAlign: 'left' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 9 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  filter: { minHeight: controlHeight, justifyContent: 'center', paddingHorizontal: 9, paddingVertical: 4,
    borderRadius: 5, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.base },
  tabs: { flexGrow: 0, backgroundColor: theme.window, borderBottomWidth: 1, borderColor: theme.border },
  tabRow: { flexDirection: 'row' },
  tab: { paddingHorizontal: 11, paddingVertical: 4, minHeight: 38, justifyContent: 'center', borderBottomWidth: 2, borderColor: 'transparent' },
  activeTab: { backgroundColor: theme.button, borderBottomColor: theme.accent },
  sections: { gap: 15 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: {
    flex: 1, minWidth: 95, gap: 5, backgroundColor: theme.window, borderWidth: 1,
    borderColor: theme.border, borderTopColor: '#4b9daf', padding: 11, borderRadius: 6,
  },
  metricValue: { color: theme.text, fontSize: 25, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -.7 },
  panel: { backgroundColor: theme.window, borderWidth: 1, borderColor: theme.border, borderRadius: 7, overflow: 'hidden' },
  panelHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
    gap: 7, padding: 12, backgroundColor: theme.button, borderBottomWidth: 1, borderColor: theme.border },
  panelBody: { gap: 10, padding: 12 },
  panelTitle: { color: theme.text, fontSize: 17, fontWeight: '700' },
  message: { padding: 18, gap: 10, alignItems: 'flex-start' },
  fighter: { gap: 7 },
  spaceBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  track: { height: 5, backgroundColor: theme.base, borderRadius: 4, overflow: 'hidden' },
  fill: { backgroundColor: theme.accent, height: '100%', borderRadius: 4 },
  dataRow: { borderBottomWidth: 1, borderColor: theme.border, minHeight: 49, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 6 },
  rowTitle: { color: theme.text, fontSize: 15, lineHeight: 20, fontWeight: '600' },
  playerPrefix: { color: theme.muted, fontWeight: '400' },
  placement: { minWidth: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.inset, paddingVertical: 5, borderRadius: 4 },
  outcome: { width: 27, textAlign: 'center', lineHeight: 25, borderRadius: 4, overflow: 'hidden', fontWeight: '800' },
  win: { color: theme.accent, backgroundColor: theme.selection },
  loss: { color: theme.loss, backgroundColor: '#412c3b' },
  rival: { gap: 5 },
  rivalBody: { paddingLeft: 14, borderLeftWidth: 2, borderColor: theme.border, gap: 5 },
  text: { color: theme.text, fontSize: 14 },
  muted: { color: theme.muted, fontSize: 14, lineHeight: 20 },
  small: { color: theme.muted, fontSize: 12, lineHeight: 17 },
  accent: { color: theme.accent },
  number: { color: theme.text, fontVariant: ['tabular-nums'], fontWeight: '700' },
  rate: { color: theme.accent, textAlign: 'right', width: 62, fontVariant: ['tabular-nums'] },
  button: {
    alignSelf: 'flex-start', justifyContent: 'center', minHeight: controlHeight, paddingHorizontal: 10, paddingVertical: 4,
    backgroundColor: theme.button, borderWidth: 1, borderColor: theme.border, borderRadius: 5,
  },
  activeButton: { backgroundColor: theme.selection, borderColor: '#4b9daf' },
  disabled: { opacity: .5 },
  pressed: { backgroundColor: theme.hover },
});
