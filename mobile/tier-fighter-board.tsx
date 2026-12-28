import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { GestureResponderEvent, LayoutRectangle, ViewStyle } from 'react-native';
import { tierPostLimits } from '../shared/tier-post.mjs';
import type { TierPost } from '../shared/tier-post.mjs';
import { fighterName, fightersForGame, normalizeFighterName } from './fighters';
import { Button, FighterArt, styles, theme } from './ui';

type Point = { x: number; y: number };
type Destination = { row: number; before?: number };
type DragItem = string | number;
type DragEvent = (phase: 'start' | 'move' | 'end' | 'cancel', id: DragItem, point: Point) => void;
const tileSize = 42;
const labelWidth = 62;
const unranked = -1;
const webTile = Platform.OS === 'web' ? { touchAction: 'none', cursor: 'pointer', userSelect: 'none' } as ViewStyle : undefined;
const pointOf = ({ nativeEvent }: GestureResponderEvent) => ({ x: nativeEvent.pageX, y: nativeEvent.pageY });
const inside = ({ x, y }: Point, box?: LayoutRectangle) => !!box &&
  x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height;

function useDragHandle(id: DragItem, onDrag: DragEvent) {
  const handle = useRef(onDrag);
  handle.current = onDrag;
  return useMemo(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: event => (event.nativeEvent as { button?: number }).button !== 2,
    onPanResponderGrant: event => handle.current('start', id, pointOf(event)),
    onPanResponderMove: event => handle.current('move', id, pointOf(event)),
    onPanResponderRelease: event => handle.current('end', id, pointOf(event)),
    onPanResponderTerminate: event => handle.current('cancel', id, pointOf(event)),
    onPanResponderTerminationRequest: () => false,
  }).panHandlers, [id]);
}

function FighterTile({ id, selected, dragging, onDrag, onSelect }: {
  id: string; selected: boolean; dragging: boolean; onDrag: DragEvent; onSelect: (id: string) => void;
}) {
  const handle = useDragHandle(id, onDrag);
  return <View {...handle} style={webTile}>
    <Pressable accessibilityRole="button" accessibilityLabel={fighterName(id)} accessibilityState={{ selected }}
      onPress={() => onSelect(id)} style={[local.tile, selected && local.highlight, dragging && local.source]}>
      <View pointerEvents="none"><FighterArt name={id} size={34} framed={false} /></View>
    </Pressable>
  </View>;
}

function TierLabel({ index, label, editing, onEdit, onDrag }: {
  index: number; label: string; editing: boolean; onEdit: () => void; onDrag: DragEvent;
}) {
  const handle = useDragHandle(index, onDrag);
  return <View {...handle} style={[local.labelHandle, webTile]}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Rename tier ${label || index + 1}`}
      accessibilityHint="Hold and drag to reorder the tier" accessibilityState={{ expanded: editing }}
      style={[local.label, editing && local.highlight]} onPress={onEdit}>
      <Text style={local.tierText} numberOfLines={2}>{label || '…'}</Text>
    </Pressable>
  </View>;
}

export function TierFighterBoard({ post, setPost, details }: {
  post: TierPost; setPost: React.Dispatch<React.SetStateAction<TierPost>>; details: React.ReactNode;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string>();
  const [editing, setEditing] = useState<number>();
  const [custom, setCustom] = useState('');
  const [held, setHeld] = useState(false);
  const [dragging, setDragging] = useState<DragItem>();
  const [target, setTarget] = useState<Destination>();
  const liveTarget = useRef<Destination | undefined>(undefined);
  const drag = useRef<{ id: DragItem; start: Point; point: Point; active: boolean } | undefined>(undefined);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const frame = useRef(0);
  const root = useRef<React.ComponentRef<typeof View>>(null);
  const board = useRef<React.ComponentRef<typeof View>>(null);
  const tray = useRef<React.ComponentRef<typeof View>>(null);
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const trayList = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const bounds = useRef<{ root?: LayoutRectangle; board?: LayoutRectangle; tray?: LayoutRectangle }>({});
  const offset = useRef(0);
  const contentHeight = useRef(0);
  const rowFrames = useRef<LayoutRectangle[]>([]);
  const gridFrames = useRef<LayoutRectangle[]>([]);
  const entryFrames = useRef<Record<string, LayoutRectangle>>({});
  const x = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(0)).current;
  const ranked = new Set(post.tiers.flatMap(row => row.entries.map(entry => entry.fighterId)));
  const query = normalizeFighterName(search);
  const available = fightersForGame(post.game).filter(id => !ranked.has(id) &&
    (!query || normalizeFighterName(id).includes(query) || normalizeFighterName(fighterName(id)).includes(query)));

  useEffect(() => () => {
    cancelAnimationFrame(frame.current);
    clearTimeout(holdTimer.current);
  }, []);

  function choose(id: string) {
    setSelected(previous => previous === id ? undefined : id);
  }

  function place(id: string, { row, before }: Destination) {
    setPost(previous => {
      const from = previous.tiers[row]?.entries.findIndex(entry => entry.fighterId === id) ?? -1;
      const tiers = previous.tiers.map(tier => ({ ...tier, entries: tier.entries.filter(entry => entry.fighterId !== id) }));
      if (row === unranked) return { ...previous, tiers };
      if (!tiers[row] || tiers.reduce((count, tier) => count + tier.entries.length, 0) >= tierPostLimits.entries) return previous;
      const entries = tiers[row].entries;
      const index = before === undefined ? entries.length : before - Number(from >= 0 && from < before);
      entries.splice(index, 0, { fighterId: id, label: fighterName(id) });
      return { ...previous, tiers };
    });
    setSelected(undefined);
  }

  function destination(point: Point, id: DragItem): Destination | undefined {
    const viewport = bounds.current.board;
    if (typeof id === 'string' && inside(point, bounds.current.tray)) return { row: unranked };
    if (!viewport || !inside(point, viewport)) return;
    const at = { x: point.x - viewport.x, y: point.y - viewport.y + offset.current };
    if (typeof id === 'number') {
      const next = post.tiers.findIndex((_, index) => {
        const box = rowFrames.current[index];
        return box && at.y < box.y + box.height / 2;
      });
      return { row: next < 0 ? post.tiers.length : next };
    }
    const row = post.tiers.findIndex((_, index) => inside(at, rowFrames.current[index]));
    if (row < 0) return;
    const rowFrame = rowFrames.current[row];
    const grid = gridFrames.current[row];
    if (!grid) return { row };
    const atEntry = { x: at.x - rowFrame.x - grid.x, y: at.y - rowFrame.y - grid.y };
    const index = post.tiers[row].entries.findIndex(entry => {
      const box = entryFrames.current[entry.fighterId ?? ''];
      if (!box) return false;
      return atEntry.y < box.y || (atEntry.y <= box.y + box.height && atEntry.x < box.x + box.width / 2);
    });
    return index < 0 ? { row } : { row, before: index };
  }

  function updateTarget(point: Point, id: DragItem) {
    const next = destination(point, id);
    if (next?.row === liveTarget.current?.row && next?.before === liveTarget.current?.before) return;
    liveTarget.current = next;
    setTarget(next);
  }

  function autoScroll() {
    const active = drag.current;
    if (!active?.active) return;
    const viewport = bounds.current.board;
    if (viewport && inside(active.point, viewport)) {
      const top = active.point.y - viewport.y;
      const bottom = viewport.height - top;
      const edge = Math.min(45, viewport.height / 4);
      const delta = top < edge ? -(edge - top) / 4 : bottom < edge ? (edge - bottom) / 4 : 0;
      const next = Math.max(0, Math.min(contentHeight.current - viewport.height, offset.current + delta));
      if (delta && next !== offset.current) {
        offset.current = next;
        list.current?.scrollTo({ y: next, animated: false });
        updateTarget(active.point, active.id);
      }
    }
    frame.current = requestAnimationFrame(autoScroll);
  }

  function follow(point: Point, id: DragItem) {
    x.setValue(point.x - (bounds.current.root?.x ?? 0) - tileSize / 2);
    y.setValue(point.y - (bounds.current.root?.y ?? 0) - tileSize / 2);
    updateTarget(point, id);
  }

  function begin(current: NonNullable<typeof drag.current>) {
    current.active = true;
    setDragging(current.id);
    follow(current.point, current.id);
    frame.current = requestAnimationFrame(autoScroll);
  }

  function track(phase: Parameters<DragEvent>[0], id: DragItem, point: Point) {
    if (phase === 'start') {
      const current = { id, start: point, point, active: false };
      drag.current = current;
      setHeld(true);
      for (const [name, ref] of [['root', root], ['board', board], ['tray', tray]] as const) {
        ref.current?.measure((_, __, width, height, left, top) => {
          bounds.current[name] = { x: left, y: top, width, height };
        });
      }
      if (typeof id === 'number') holdTimer.current = setTimeout(() => begin(current), 280);
      return;
    }
    const active = drag.current;
    if (!active || active.id !== id) return;
    const distance = Math.hypot(point.x - active.start.x, point.y - active.start.y);
    if (phase === 'move') {
      active.point = point;
      if (active.active) follow(point, id);
      else if (typeof id === 'string' && distance >= 7) begin(active);
      return;
    }
    if (phase === 'end') {
      if (!active.active && distance < 7) {
        if (typeof id === 'string') choose(id);
        else setEditing(previous => previous === id ? undefined : id);
      } else if (active.active) {
        const drop = destination(point, id);
        if (drop && typeof id === 'string') place(id, drop);
        if (drop && typeof id === 'number' && drop.row !== id && drop.row !== id + 1) {
          moveTier(id, drop.row - Number(drop.row > id));
        }
      }
    }
    drag.current = undefined;
    liveTarget.current = undefined;
    cancelAnimationFrame(frame.current);
    clearTimeout(holdTimer.current);
    setHeld(false);
    setDragging(undefined);
    setTarget(undefined);
  }

  function moveTier(index: number, next: number) {
    setPost(previous => {
      const tiers = [...previous.tiers];
      const [tier] = tiers.splice(index, 1);
      tiers.splice(next, 0, tier);
      return { ...previous, tiers };
    });
    setEditing(previous => previous === index ? next : undefined);
  }

  return <View ref={root} collapsable={false} style={local.workspace}>
    <View ref={board} collapsable={false} style={local.board}>
      <ScrollView ref={list} style={local.board} scrollEnabled={!held} keyboardShouldPersistTaps="handled" scrollEventThrottle={16}
        onScroll={event => { offset.current = event.nativeEvent.contentOffset.y; }}
        onContentSizeChange={(_, height) => { contentHeight.current = height; }}>
        <View style={local.rows}>
          {post.tiers.map((row, index) => <View key={index} testID={`tier-drop-${index}`}
            onLayout={event => { rowFrames.current[index] = event.nativeEvent.layout; }}
            style={[local.row, typeof dragging === 'string' && target?.row === index && local.highlight,
              typeof dragging === 'number' && dragging === index && local.source]}>
            {typeof dragging === 'number' && target?.row === index && <View pointerEvents="none" style={local.tierInsert} />}
            <View style={local.rowLine}>
              <TierLabel index={index} label={row.label} editing={editing === index} onDrag={track}
                onEdit={() => setEditing(previous => previous === index ? undefined : index)} />
              <View style={local.rowBody}>
                <View style={local.entries} onLayout={event => {
                  const layout = event.nativeEvent.layout;
                  gridFrames.current[index] = { ...layout, x: layout.x + labelWidth };
                }}>
                  {row.entries.map((entry, entryIndex) => entry.fighterId ? <View key={entry.fighterId}
                    onLayout={event => { if (entry.fighterId) entryFrames.current[entry.fighterId] = event.nativeEvent.layout; }}>
                    {typeof dragging === 'string' && target?.row === index && target.before === entryIndex && <View pointerEvents="none" style={local.insert} />}
                    <FighterTile id={entry.fighterId} selected={entry.fighterId === selected} dragging={entry.fighterId === dragging}
                      onDrag={track} onSelect={choose} />
                  </View> : <Pressable key={`custom-${entryIndex}`} accessibilityRole="button" accessibilityLabel={`Remove ${entry.label}`}
                    style={local.customEntry} onPress={() => setPost(previous => ({ ...previous, tiers: previous.tiers.map((tier, tierIndex) =>
                      tierIndex === index ? { ...tier, entries: tier.entries.filter((_, i) => i !== entryIndex) } : tier) }))}>
                    <Text style={styles.text}>{entry.label}</Text>
                  </Pressable>)}
                </View>
                {selected && <Pressable accessibilityRole="button" accessibilityLabel={`Place in tier ${row.label || index + 1}`}
                  style={local.place} onPress={() => place(selected, { row: index })}>
                  <Text style={styles.accent}>+</Text>
                </Pressable>}
              </View>
            </View>
            {editing === index && <View style={local.settings}>
              <TextInput accessibilityLabel={`Tier ${index + 1} label`} placeholder="Tier label" placeholderTextColor={theme.muted}
                value={row.label} maxLength={tierPostLimits.label} style={[styles.modalInput, local.labelInput]}
                selectTextOnFocus returnKeyType="done" onSubmitEditing={() => setEditing(undefined)}
                onChangeText={label => setPost(previous => ({ ...previous, tiers: previous.tiers.map((tier, i) => i === index ? { ...tier, label } : tier) }))} />
              <View style={styles.wrap}>
                <Button label="↑" disabled={index === 0} onPress={() => moveTier(index, index - 1)} />
                <Button label="↓" disabled={index === post.tiers.length - 1} onPress={() => moveTier(index, index + 1)} />
                <Button label="Remove tier" disabled={post.tiers.length <= 1} onPress={() => {
                  setPost(previous => ({ ...previous, tiers: previous.tiers.filter((_, i) => i !== index) }));
                  setEditing(undefined);
                }} />
              </View>
              {post.category === 'match-play' && <View style={styles.wrap}>
                <TextInput accessibilityLabel="Custom entry" placeholder="Custom entry" placeholderTextColor={theme.muted}
                  style={[styles.modalInput, local.labelInput]} value={custom} maxLength={tierPostLimits.label} onChangeText={setCustom} />
                <Button label="Add entry" disabled={!custom.trim()} onPress={() => {
                  if (post.tiers.reduce((count, tier) => count + tier.entries.length, 0) >= tierPostLimits.entries) return;
                  setPost(previous => ({ ...previous, tiers: previous.tiers.map((tier, i) => i === index
                    ? { ...tier, entries: [...tier.entries, { label: custom.trim() }] } : tier) }));
                  setCustom('');
                }} />
              </View>}
            </View>}
          </View>)}
          {typeof dragging === 'number' && target?.row === post.tiers.length && <View style={local.endInsert} />}
          <View style={styles.wrap}>
            <Button label="Add tier" disabled={post.tiers.length >= tierPostLimits.tiers} onPress={() => {
              setEditing(post.tiers.length);
              setPost(previous => ({ ...previous, tiers: [...previous.tiers, { label: '', entries: [] }] }));
            }} />
          </View>
          {details}
        </View>
      </ScrollView>
    </View>
    <View ref={tray} collapsable={false} testID="unranked-fighters" style={[local.tray, target?.row === unranked && local.highlight]}>
      <View style={local.searchRow}>
        <TextInput accessibilityLabel="Search fighters" placeholder="Search fighters" placeholderTextColor={theme.muted} value={search}
          onChangeText={value => { setSearch(value); trayList.current?.scrollTo({ y: 0, animated: false }); }}
          style={[styles.modalInput, styles.flex, local.search]} />
        {selected && ranked.has(selected) && <Button label="Unrank" onPress={() => place(selected, { row: unranked })} />}
      </View>
      <Text style={styles.small}>{selected ? 'Tap + on a tier to place the selected fighter.' : 'Drag fighters into tiers. Hold a tier label to move the whole tier.'}</Text>
      <ScrollView ref={trayList} style={local.board} scrollEnabled={!held} keyboardShouldPersistTaps="always" persistentScrollbar>
        <View style={local.trayIcons}>
          {available.map(id => <FighterTile key={id} id={id} selected={id === selected} dragging={id === dragging} onDrag={track} onSelect={choose} />)}
          {!available.length && <Text style={styles.small}>{query ? 'No unranked fighters match.' : 'All fighters are ranked.'}</Text>}
        </View>
      </ScrollView>
    </View>
    {dragging !== undefined && <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[local.tile, local.ghost, { transform: [{ translateX: x }, { translateY: y }] }]}>
      {typeof dragging === 'string' ? <FighterArt name={dragging} size={34} framed={false} /> :
        <Text style={local.tierText} numberOfLines={1}>{post.tiers[dragging]?.label || '…'}</Text>}
    </Animated.View>}
  </View>;
}

const local = StyleSheet.create({
  workspace: { flex: 1, minHeight: 0, gap: 8, position: 'relative' },
  board: { flex: 1, minHeight: 0, minWidth: 0 },
  rows: { gap: 6, paddingBottom: 6 },
  row: { borderWidth: 1, borderColor: theme.border, borderRadius: 6, backgroundColor: theme.inset, overflow: 'hidden' },
  rowLine: { flexDirection: 'row', minHeight: 53 },
  labelHandle: { width: labelWidth },
  label: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 4, backgroundColor: theme.button },
  tierText: { color: theme.text, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  rowBody: { flex: 1, minWidth: 0, flexDirection: 'row' },
  entries: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5, padding: 4 },
  place: { width: 38, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  settings: { padding: 7, gap: 5, borderTopWidth: 1, borderColor: theme.border },
  labelInput: { minWidth: 130, flexGrow: 1 },
  tile: { width: tileSize, height: tileSize, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: theme.border, borderRadius: 6, backgroundColor: theme.button },
  highlight: { borderColor: theme.accent, backgroundColor: theme.selection },
  insert: { position: 'absolute', top: 0, bottom: 0, left: -3, width: 2, zIndex: 1, backgroundColor: theme.accent },
  tierInsert: { position: 'absolute', top: 0, left: 0, right: 0, height: 3, zIndex: 2, backgroundColor: theme.accent },
  endInsert: { height: 3, backgroundColor: theme.accent },
  source: { opacity: 0.32 },
  customEntry: { padding: 5, borderRadius: 5, backgroundColor: theme.button },
  tray: { flexGrow: 0, flexShrink: 1, flexBasis: '38%', minHeight: 100, maxHeight: 245, gap: 4, padding: 7,
    borderWidth: 1, borderColor: theme.border, borderRadius: 6, backgroundColor: theme.window },
  searchRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  search: { minHeight: 35, paddingVertical: 5 },
  trayIcons: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingVertical: 4, paddingRight: 9 },
  ghost: { position: 'absolute', top: 0, left: 0, zIndex: 10, elevation: 6, borderColor: theme.accent },
});
