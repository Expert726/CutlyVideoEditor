import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Slider from '../editor/Slider';
import { useProject } from '../store/projectStore';
import type { Clip, ClipAdjust } from '../types/project';
import { colors } from '../theme';

type Key = 'brightness' | 'contrast' | 'saturation';
const controls: { key: Key; label: string; icon: string; min: number; max: number; neutral: number }[] = [
  { key: 'brightness', label: 'Brightness', icon: 'white-balance-sunny', min: -1, max: 1, neutral: 0 },
  { key: 'contrast', label: 'Contrast', icon: 'circle-half-full', min: 0, max: 2, neutral: 1 },
  { key: 'saturation', label: 'Saturation', icon: 'water-outline', min: 0, max: 2, neutral: 1 },
];

export default function AdjustSheet({ clip, onClose }: { clip: Clip; onClose: () => void }) {
  const setClipAdjust = useProject((s) => s.setClipAdjust);
  const [selected, setSelected] = useState<Key>('brightness');
  const current = controls.find((c) => c.key === selected)!;
  const adjust = clip.adjust ?? {};
  const value = adjust[selected] ?? current.neutral;
  const set = (next: number) => setClipAdjust(clip.id, { ...adjust, [selected]: next });
  const reset = () => setClipAdjust(clip.id, undefined);

  return <View style={styles.sheet}>
    <View style={styles.header}>
      <Text style={styles.title}>Adjust</Text>
      <Pressable onPress={onClose} hitSlop={10}><Icon name="check" size={27} color={colors.text} /></Pressable>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.controls}>
      {controls.map((c) => <Pressable key={c.key} style={styles.control} onPress={() => setSelected(c.key)}>
        <View style={[styles.icon, selected === c.key && styles.iconOn]}><Icon name={c.icon} size={27} color={selected === c.key ? colors.accent : colors.text} /></View>
        <Text style={[styles.label, selected === c.key && styles.labelOn]}>{c.label}</Text>
      </Pressable>)}
    </ScrollView>
    <View style={styles.slider}><Slider min={current.min} max={current.max} step={0.01} value={value} format={(v) => `${Math.round((v - current.neutral) * 100)}`} onCommit={set} /></View>
    <Pressable style={styles.reset} onPress={reset}><Icon name="restore" size={21} color={colors.text} /><Text style={styles.resetText}>Reset</Text></Pressable>
  </View>;
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  header: { height: 52, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  title: { color: colors.text, fontSize: 16, fontWeight: '600' },
  controls: { gap: 16, paddingHorizontal: 16, paddingTop: 16 },
  control: { width: 68, alignItems: 'center', gap: 7 },
  icon: { width: 51, height: 51, borderRadius: 26, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  iconOn: { borderColor: colors.accent },
  label: { color: colors.muted, textAlign: 'center', fontSize: 11 },
  labelOn: { color: colors.text, fontWeight: '600' },
  slider: { paddingHorizontal: 24, paddingBottom: 14 },
  reset: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  resetText: { color: colors.text, fontSize: 14 },
});
