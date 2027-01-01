import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { nativeApplicationVersion } from 'expo-application';
import appConfig from '../app.json';
import { latestReleaseUrl, readRelease } from '../shared/releases.mjs';
import type { Release } from '../shared/releases.mjs';
import { readCacheFile, writeCacheFile } from './cache-storage';
import { installSettings, installUpdate } from './install-update';
import { Button, styles } from './ui';

export const installedVersion = nativeApplicationVersion ?? appConfig.expo.version;
const android = Platform.OS === 'android';
const Updates = createContext({ available: false, check: () => {} });

export function UpdateLink() {
  const { available, check } = useContext(Updates);
  return <Pressable accessibilityRole="link" hitSlop={8} onPress={check}>
    <Text style={styles.accent}>{available ? 'Update available' : 'Check for updates'}</Text>
  </Pressable>;
}

export function UpdateProvider({ children }: { children: React.ReactNode }) {
  const [release, setRelease] = useState<Release | null>(null);
  const [visible, setVisible] = useState(false);
  const [checking, setChecking] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const pending = useRef(false);
  const required = android && !!release?.required;

  async function check(manual: boolean) {
    if (pending.current) return;
    pending.current = true;
    setChecking(true);
    setError('');
    if (manual) setVisible(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(latestReleaseUrl, { signal: controller.signal, cache: 'no-cache',
        headers: { Accept: 'application/vnd.github+json' } });
      if (!response.ok) throw new Error('Could not check GitHub for updates.');
      const raw = await response.json();
      const update = readRelease(raw, installedVersion);
      setRelease(update);
      if (android) {
        const saved = update?.required ? JSON.stringify({ tag_name: raw.tag_name, body: raw.body, assets: [raw.assets.find(
          (asset: { browser_download_url: string }) => asset.browser_download_url === update.url)] }) : null;
        void writeCacheFile('required-update', saved).catch(() => {});
      }
      if (update && (manual || (android && (update.required || await readCacheFile('skipped-update') !== update.version)))) {
        setVisible(true);
      }
    } catch {
      if (manual) setError('Could not check GitHub. Try again when connected.');
    } finally {
      clearTimeout(timeout);
      pending.current = false;
      setChecking(false);
    }
  }

  useEffect(() => {
    if (!android) return;
    void readCacheFile('required-update').then(raw => {
      if (!raw) return;
      const cached = readRelease(JSON.parse(raw), installedVersion);
      if (cached?.required) { setRelease(cached); setVisible(true); }
    }).catch(() => {}).finally(() => { void check(false); });
  }, []);

  function dismiss() {
    if (required || progress) return;
    if (release) void writeCacheFile('skipped-update', release.version).catch(() => {});
    setVisible(false);
  }

  async function install() {
    if (!release || progress || checking) return;
    setError('');
    setProgress('Preparing update…');
    try {
      await installUpdate(release, setProgress);
      if (android) setError('If Android blocked the installation, allow installs from Smashcapes and try again.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not install this update.');
    } finally { setProgress(''); }
  }

  return <Updates.Provider value={{ available: !!release, check: () => { setVisible(true); void check(true); } }}>
    {children}
    <Modal visible={visible || required} transparent animationType="fade" onRequestClose={dismiss}>
      <View style={styles.dropdownOverlay}>
        <View style={[styles.dropdown, { maxHeight: '90%', padding: 18, gap: 12 }]}>
          <Text accessibilityRole="header" style={styles.panelTitle}>
            {required ? 'Update required' : release ? 'Update available' : 'Smashcapes updates'}
          </Text>
          <Text style={styles.small}>Installed v{installedVersion}{release ? ` · Latest v${release.version}` : ''}</Text>
          {required && <Text style={styles.text}>Update Smashcapes to continue.</Text>}
          {checking ? <Text style={styles.muted}>Checking GitHub…</Text> : release ? <>
            {!!release.notes && <ScrollView style={{ maxHeight: 280 }}>
              <Text style={styles.text}>{release.notes}</Text>
            </ScrollView>}
            <Text style={styles.small}>{(release.size / 1_000_000).toFixed(1)} MB · Android ARM64</Text>
          </> : !error && <Text style={styles.text}>You’re up to date.</Text>}
          {!!progress && <Text style={styles.accent} accessibilityLiveRegion="polite">{progress}</Text>}
          {!!error && <Text style={styles.lossText}>{error}</Text>}
          <View style={styles.wrap}>
            {!required && <Button label={release ? 'Later' : 'Close'} disabled={!!progress} onPress={dismiss} />}
            {!!error && !checking && <Button label="Check again" onPress={() => { void check(true); }} />}
            {!!release && <Button label={android ? 'Install update' : 'View release'} disabled={checking || !!progress}
              onPress={() => { void install(); }} />}
          </View>
          {android && !!error && !!release && <Pressable accessibilityRole="link"
            onPress={() => { void installSettings().catch(() => setError('Open Android Settings to allow installs from Smashcapes.')); }}>
            <Text style={styles.accent}>Installation settings</Text>
          </Pressable>}
        </View>
      </View>
    </Modal>
  </Updates.Provider>;
}
