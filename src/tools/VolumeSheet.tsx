import React from 'react';
import { Pressable, StyleSheet, Text, ToastAndroid, View } from 'react-native';
import { useProject } from '../store/projectStore';
import type { Clip } from '../types/project';
import { Sheet } from '../editor/ui';
import Slider from '../editor/Slider';
import { colors } from '../theme';

// Volume tool: 0–1000 (100 = original). Rendered natively (ChannelMixingAudioProcessor), so
// preview and export sound the same.

export default function VolumeSheet({ clip, onClose }: { clip: Clip; onClose: () => void }) {
  const setClipVolume = useProject((s) => s.setClipVolume);
  const percent = Math.round((clip.volume ?? 1) * 100);
  const soon = (what: string) => ToastAndroid.show(`${what}: coming soon`, ToastAndroid.SHORT);

  return (
    <Sheet title="Volume" onDone={onClose}>
      <Slider min={0} max={1000} step={1} value={percent} minLabel="0" maxLabel="1000" onCommit={(v) => setClipVolume(clip.id, v / 100)} />
      <View style={styles.divider} />
      <Option title="Reduce noise" text="Reduces background noise in the selected clip." onPress={() => soon('Reduce noise')} />
      <Option title="Loudness adjustment" text="Balances other clips' volume based on the current clip." onPress={() => soon('Loudness adjustment')} />
    </Sheet>
  );
}

function Option({ title, text, onPress }: { title: string; text: string; onPress: () => void }) {
  return (
    <Pressable style={styles.option} onPress={onPress}>
      <View style={styles.optionText}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionSub}>{text}</Text>
      </View>
      <View style={styles.switch}><View style={styles.switchKnob} /></View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 14 },
  option: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 12 },
  optionText: { flex: 1, gap: 3 },
  optionTitle: { color: colors.text, fontSize: 15 },
  optionSub: { color: colors.muted, fontSize: 12 },
  switch: { width: 46, height: 26, borderRadius: 13, backgroundColor: colors.surface3, justifyContent: 'center', paddingHorizontal: 3, opacity: 0.6 },
  switchKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.text },
});
