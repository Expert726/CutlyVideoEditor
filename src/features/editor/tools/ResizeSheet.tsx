import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Slider from '@shared/ui/Slider';
import { useProject } from '@core/project/projectStore';
import type { Clip, Ratio } from '@core/project/types';
import { colors } from '@core/theme';

const RATIOS: { value: Ratio; label: string; w: number; h: number }[] = [
  { value: 'original', label: 'Original', w: 15, h: 20 },
  { value: '9:16', label: '9:16', w: 9, h: 16 },
  { value: '16:9', label: '16:9', w: 16, h: 9 },
  { value: '1:1', label: '1:1', w: 1, h: 1 },
  { value: '4:5', label: '4:5', w: 4, h: 5 },
  { value: '3:4', label: '3:4', w: 3, h: 4 },
];

/** Crop/resize rail modelled after the reference: rotate ruler, ratio cards, and reset. */
export default function ResizeSheet({ clip, onClose }: { clip: Clip; onClose: () => void }) {
  const ratio = useProject((s) => s.project.ratio);
  const { setRatio, setClipTransform } = useProject.getState();
  const rotation = clip.transform?.rotation ?? 0;
  const reset = () => setClipTransform(clip.id, { scale: 1, x: 0, y: 0, rotation: 0 });

  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        <Pressable onPress={onClose} hitSlop={10}><Icon name="close" size={26} color={colors.text} /></Pressable>
        <Text style={styles.title}>Resize</Text>
        <Pressable onPress={onClose} hitSlop={10}><Icon name="check" size={27} color={colors.text} /></Pressable>
      </View>
      <View style={styles.body}>
        <View style={styles.rotateHead}><Text style={styles.section}>Rotate</Text><Text style={styles.degrees}>{Math.round(rotation)}°</Text></View>
        <View style={styles.ruler}><Slider min={-20} max={20} step={1} value={Math.max(-20, Math.min(20, rotation))} format={(v) => `${Math.round(v)}°`} onCommit={(v) => setClipTransform(clip.id, { rotation: v })} /></View>
        <View style={styles.angleLabels}><Text style={styles.angle}>-20°</Text><Text style={styles.angle}>-10°</Text><Text style={styles.angle}>0°</Text><Text style={styles.angle}>10°</Text><Text style={styles.angle}>20°</Text></View>
        <Text style={styles.section}>Aspect ratio</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.ratios}>
          {RATIOS.map((r) => {
            const scale = 30 / Math.max(r.w, r.h);
            return <Pressable key={r.value} onPress={() => setRatio(r.value)} style={styles.ratioWrap}>
              <View style={[styles.ratioTile, ratio === r.value && styles.ratioTileOn]}><View style={[styles.ratioFrame, { width: r.w * scale, height: r.h * scale }]} /></View>
              <Text style={[styles.ratioLabel, ratio === r.value && styles.ratioLabelOn]}>{r.label}</Text>
            </Pressable>;
          })}
        </ScrollView>
        <Pressable onPress={reset} style={styles.reset}><Icon name="trash-can-outline" size={18} color={colors.text} /><Text style={styles.resetText}>Reset</Text></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  header: { height: 50, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  title: { color: colors.text, fontSize: 17, fontWeight: '600' },
  body: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 14, gap: 10 },
  section: { color: colors.text, fontSize: 16, fontWeight: '500' },
  rotateHead: { flexDirection: 'row', justifyContent: 'space-between' },
  degrees: { color: colors.text, fontSize: 16, fontWeight: '600' },
  ruler: { paddingHorizontal: 6 },
  angleLabels: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10, marginTop: -5, marginBottom: 8 },
  angle: { color: colors.text, fontSize: 12, fontVariant: ['tabular-nums'] },
  ratios: { gap: 10, paddingVertical: 2 },
  ratioWrap: { alignItems: 'center', gap: 6 },
  ratioTile: { width: 56, height: 56, backgroundColor: colors.surface3, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  ratioTileOn: { borderColor: colors.text },
  ratioFrame: { borderWidth: 2, borderColor: colors.text, borderRadius: 2 },
  ratioLabel: { color: colors.muted, fontSize: 11.5 },
  ratioLabelOn: { color: colors.text, fontWeight: '600' },
  reset: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 4, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 11, paddingVertical: 7 },
  resetText: { color: colors.text, fontSize: 14 },
});
