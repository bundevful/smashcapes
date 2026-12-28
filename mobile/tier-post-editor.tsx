import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { GameKey } from '../shared/games.mjs';
import { tierPostCategories, tierPostLimits } from '../shared/tier-post.mjs';
import type { TierPost } from '../shared/tier-post.mjs';
import { fighterName, fightersForGame, normalizeFighterName } from './fighters';
import { TierFighterBoard } from './tier-fighter-board';
import { Button, Dropdown, FighterArt, styles, theme } from './ui';

export type TierDraft = { id: string; post: TierPost; updatedAt: number; publishedId?: string };

export function newTierDraft(game: GameKey): TierDraft {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 12), updatedAt: Date.now(),
    post: { game, category: 'rankings', title: '', description: '', caption: '', fighterId: '',
      tiers: ['S', 'A', 'B', 'C', 'D'].map(label => ({ label, entries: [] })) },
  };
}

export function TierPostEditor({ draft, canPublish, onSave, onPublish, onClose }: {
  draft: TierDraft; canPublish: boolean; onSave: (draft: TierDraft) => Promise<void>;
  onPublish: (draft: TierDraft) => Promise<void>; onClose: () => void;
}) {
  const [post, setPost] = useState(draft.post);
  const [picker, setPicker] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [search, setSearch] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const roster = fightersForGame(post.game);
  const find = normalizeFighterName(search);
  const editable = (field: 'title' | 'description' | 'caption', label: string, multiline = false) =>
    <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={theme.muted}
      value={post[field]} onChangeText={value => setPost(previous => ({ ...previous, [field]: value }))}
      maxLength={tierPostLimits[field]} multiline={multiline} editable={!pending}
      style={[styles.modalInput, multiline && local.multiline]} />;

  function close() {
    if (pending) return;
    if (post === draft.post) onClose();
    else setConfirmClose(true);
  }

  async function finish(mode: 'save' | 'publish') {
    if (pending) return;
    setConfirmClose(false);
    setError('');
    setPending(true);
    try {
      const next = { ...draft, post, updatedAt: Date.now() };
      if (mode === 'publish') await onPublish(next);
      else await onSave(next);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this tier list.');
    } finally {
      setPending(false);
    }
  }

  const details = <View style={local.details}>
    <Text style={styles.panelTitle}>List details</Text>
    <View style={styles.wrap}>
      <Dropdown label="Category" options={tierPostCategories} selected={post.category}
        onChange={category => setPost(previous => ({ ...previous, category }))} />
      {post.category !== 'rankings' && <Button label={post.fighterId ? fighterName(post.fighterId) : 'Choose fighter'}
        onPress={() => { setSearch(''); setPicker(true); }} />}
      {post.category === 'match-play' && !!post.fighterId && <Button label="Clear fighter"
        onPress={() => setPost(previous => ({ ...previous, fighterId: '' }))} />}
    </View>
    {editable('description', 'Description (optional)', true)}
    {editable('caption', 'Caption (optional)')}
  </View>;

  return <Modal visible animationType="slide" onRequestClose={() => {
    if (picker) setPicker(false);
    else if (confirmClose) setConfirmClose(false);
    else close();
  }}>
    <SafeAreaView style={[styles.root, styles.flex]}>
      <View style={local.editor} accessibilityElementsHidden={confirmClose || picker} aria-hidden={confirmClose || picker}>
        <View style={styles.spaceBetween}>
          <Text accessibilityRole="header" style={[styles.panelTitle, styles.flex]}>{draft.publishedId ? 'Edit tier list' : 'Create tier list'}</Text>
          <Button label="Close" disabled={pending} onPress={close} />
        </View>
        {editable('title', 'Title')}
        <View style={local.board} pointerEvents={pending ? 'none' : 'auto'}>
          <TierFighterBoard post={post} setPost={setPost} details={details} />
        </View>
        {!!error && <Text accessibilityLiveRegion="polite" style={styles.lossText}>{error}</Text>}
        {!canPublish && <Text style={styles.muted}>Drafts are saved on this device. Publishing needs the community service.</Text>}
        <View style={local.footer}>
          <Button label={pending ? 'Working…' : 'Post'}
            disabled={pending || !canPublish} onPress={() => { void finish('publish'); }} />
        </View>
      </View>
      {picker && <View style={local.pickerOverlay}>
        <SafeAreaView style={[styles.root, styles.flex]}>
          <ScrollView style={styles.flex} contentContainerStyle={styles.profileScroll} keyboardShouldPersistTaps="handled">
            <View style={styles.spaceBetween}>
              <Text accessibilityRole="header" style={styles.panelTitle}>Choose fighter</Text>
              <Button label="Done" onPress={() => setPicker(false)} />
            </View>
            <TextInput accessibilityLabel="Search list fighters" placeholder="Search fighters" placeholderTextColor={theme.muted} value={search}
              onChangeText={setSearch} style={styles.modalInput} />
            <View style={styles.wrap}>
              {roster.filter(id => !find || normalizeFighterName(id).includes(find) || normalizeFighterName(fighterName(id)).includes(find)).map(id =>
                <Pressable key={id} accessibilityRole="button" accessibilityLabel={fighterName(id)} accessibilityState={{ selected: post.fighterId === id }}
                  style={[local.fighter, post.fighterId === id && local.selected]}
                  onPress={() => { setPost(previous => ({ ...previous, fighterId: id })); setPicker(false); }}>
                  <FighterArt name={id} size={34} framed={false} />
                </Pressable>)}
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>}
      {confirmClose && <View style={[StyleSheet.absoluteFill, styles.dropdownOverlay, local.confirm]} accessibilityViewIsModal>
        <View style={styles.dropdown}>
          <Text accessibilityRole="header" style={styles.panelTitle}>Save draft?</Text>
          <Text style={styles.text}>Keep your changes in My tier lists?</Text>
          <View style={styles.wrap}>
            <Button label="Keep editing" onPress={() => setConfirmClose(false)} />
            <Button label="Discard changes" onPress={onClose} />
            <Button label="Save draft" onPress={() => { void finish('save'); }} />
          </View>
        </View>
      </View>}
    </SafeAreaView>
  </Modal>;
}

const local = StyleSheet.create({
  editor: { flex: 1, minHeight: 0, width: '100%', maxWidth: 1050, alignSelf: 'center', padding: 10, gap: 8 },
  board: { flex: 1, minHeight: 0 },
  footer: { alignItems: 'flex-end' },
  confirm: { zIndex: 3 },
  multiline: { minHeight: 78, textAlignVertical: 'top' },
  details: { padding: 8, gap: 8, backgroundColor: theme.inset, borderRadius: 6 },
  selected: { borderColor: theme.accent, backgroundColor: theme.selection },
  fighter: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 6,
    borderWidth: 1, borderColor: theme.border, backgroundColor: theme.button },
  pickerOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 2 },
});
