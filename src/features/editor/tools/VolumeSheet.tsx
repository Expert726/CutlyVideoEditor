import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useProject } from '@core/project/projectStore';
import type { Clip } from '@core/project/types';
import { Sheet } from '@shared/ui/sheet';
import Slider from '@shared/ui/Slider';
import { colors } from '@core/theme';

// Volume tool: 0–1000 (100 = original). Rendered natively (ChannelMixingAudioProcessor), so
// preview and export sound the same.

export default function VolumeSheet({ clip, onClose }: { clip: Clip; onClose: () => void }) {
  const setClipVolume = useProject((s) => s.setClipVolume);
  const percent = Math.round((clip.volume ?? 1) * 100);

  return (
    <Sheet title="Volume" onDone={onClose}>
      <Slider min={0} max={1000} step={1} value={percent} minLabel="0" maxLabel="1000" onCommit={(v) => setClipVolume(clip.id, v / 100)} />
      <View style={styles.divider} />
      <Option title="Mute clip" text="Silence this clip only. Turning it back on restores 100%." on={clip.volume === 0}
        onPress={() => setClipVolume(clip.id, clip.volume === 0 ? 1 : 0)} />
      <Option title="Reduce noise" text="Cuts rumble and turns down hiss between words." on={!!clip.denoise}
        onPress={() => useProject.getState().setClipFields(clip.id, { denoise: clip.denoise ? undefined : true })} />
    </Sheet>
  );
}

function Option({ title, text, on, onPress }: { title: string; text: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable style={styles.option} onPress={onPress}>
      <View style={styles.optionText}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionSub}>{text}</Text>
      </View>
      <View style={[styles.switch, on && styles.switchOn]}><View style={styles.switchKnob} /></View>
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
  switchOn: { backgroundColor: colors.accent, alignItems: 'flex-end', opacity: 1 },
  switchKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.text },
});
