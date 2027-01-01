import React from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, styles } from './ui';

const credits = [
  { title: 'Max_Hamm', detail: 'Ultimate stock icons',
    url: 'https://www.reddit.com/r/smashbros/comments/1g8u7ug/i_made_200x200_pixel_versions_of_every_stock_icon/' },
  { title: 'Toomai Glittershine · SmashWiki', detail: 'Smash Ball symbol in the app icon' },
  { title: 'Super Smash Bros Ultimate Fighters', detail: 'Ultimate portraits, Ridley and Random stock icons' },
  { title: 'Super Smash Bros. Ultimate Series Icons', detail: 'Series emblems in the fighter roster' },
  { title: 'Nintendo · HAL Laboratory', detail: 'Super Smash Bros. Melee character artwork' },
  { title: 'Aether Studios', detail: 'Rivals of Aether II character artwork' },
  { title: 'Project+ Stream Tool', detail: 'Project+ portraits and stock icons' },
  { title: 'Project+ Modders Pack', detail: 'Project+ logo' },
  { title: 'start.gg', detail: 'Player profiles, tournaments and bracket data', url: 'https://www.start.gg/' },
  { title: 'Replay channels', detail: 'Tournament footage and thumbnails. Each VOD lists its channel.' },
  { title: 'Tier list authors', detail: 'Individual lists credit their authors and link to sources when available.' },
];

export function Credits({ visible, close }: { visible: boolean; close: () => void }) {
  return <Modal visible={visible} animationType="fade" transparent onRequestClose={close}>
    <View style={styles.dropdownOverlay}>
      <Pressable accessibilityLabel="Close credits" onPress={close} style={StyleSheet.absoluteFill} />
      <View style={[styles.dropdown, { maxHeight: '90%', padding: 16 }]}>
        <Text accessibilityRole="header" style={styles.panelTitle}>Credits</Text>
        <ScrollView>
          {credits.map(({ title, detail, url }) => {
            const content = <View style={styles.flex}>
              <Text style={url ? styles.accent : styles.rowTitle}>{title}{url ? ' ↗' : ''}</Text>
              <Text style={styles.small}>{detail}</Text>
            </View>;
            return url ? <Pressable accessibilityRole="link" key={title} style={styles.dataRow}
              onPress={() => { void Linking.openURL(url).catch(console.warn); }}>{content}</Pressable>
              : <View key={title} style={styles.dataRow}>{content}</View>;
          })}
        </ScrollView>
        <Button label="Done" onPress={close} />
      </View>
    </View>
  </Modal>;
}
