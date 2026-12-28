import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import type { MutableRefObject } from 'react';
import { styles, theme } from './ui';

export type ContextAction = { label: string; run: () => void; destructive?: boolean; disabled?: boolean };
export const PageActions = createContext<MutableRefObject<(() => ContextAction[]) | null> | null>(null);

export function usePageActions(active: boolean, actions: ContextAction[]) {
  const slot = useContext(PageActions);
  const current = useRef(actions);
  current.current = actions;
  useEffect(() => {
    if (!slot || !active) return;
    const read = () => current.current;
    slot.current = read;
    return () => { if (slot.current === read) slot.current = null; };
  }, [active, slot]);
}

export function ActionItems({ actions, close }: { actions: ContextAction[]; close: () => void }) {
  return <>{actions.map(action => <Pressable key={action.label} accessibilityRole="button" disabled={action.disabled}
    style={({ pressed }) => [local.item, pressed && styles.pressed, action.disabled && styles.disabled]}
    onPress={() => { close(); action.run(); }}>
    <Text style={[styles.rowTitle, action.destructive && styles.lossText]}>{action.label}</Text>
  </Pressable>)}</>;
}

export function RowActions({ title, actions }: { title: string; actions: ContextAction[] }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`Options for ${title}`} accessibilityState={{ expanded: open }}
      onPress={() => setOpen(true)} style={({ pressed }) => [local.trigger, pressed && styles.pressed]}>
      {[0, 1, 2].map(dot => <View key={dot} style={local.dot} />)}
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.dropdownOverlay}>
        <Pressable accessibilityLabel="Close options" onPress={close} style={StyleSheet.absoluteFill} />
        <View style={styles.dropdown} accessibilityViewIsModal>
          <Text numberOfLines={2} style={styles.panelTitle}>{title}</Text>
          <ActionItems actions={actions} close={close} />
        </View>
      </View>
    </Modal>
  </>;
}

const local = StyleSheet.create({
  trigger: { width: 38, height: 40, borderRadius: 6, alignItems: 'center', justifyContent: 'center', gap: 3 },
  dot: { height: 3, width: 3, borderRadius: 2, backgroundColor: theme.muted },
  item: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 5 },
});
