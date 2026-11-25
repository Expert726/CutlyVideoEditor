import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useProject } from '@core/project/projectStore';
import { CLIP_MASK_IDS, type Clip, type ClipMaskId } from '@core/project/types';
import { colors } from '@core/theme';

const LABEL: Record<ClipMaskId, string> = { circle: 'Circle', rounded: 'Rounded', diamond: 'Diamond' };
const ICON: Record<ClipMaskId, string> = { circle: 'circle-outline', rounded: 'rounded-rectangle-outline', diamond: 'diamond-outline' };

export default function MaskSheet({ clip, onClose }: { clip: Clip; onClose: () => void }) {
  const setClipMask = useProject((s) => s.setClipMask);
  return <View style={styles.sheet}>
    <View style={styles.header}><Text style={styles.title}>Mask</Text><Pressable onPress={onClose} hitSlop={10}><Icon name="check" size={27} color={colors.text} /></Pressable></View>
    <View style={styles.options}>
      <MaskOption label="None" icon="cancel" selected={!clip.mask} onPress={() => setClipMask(clip.id, undefined)} />
      {CLIP_MASK_IDS.map((mask) => <MaskOption key={mask} label={LABEL[mask]} icon={ICON[mask]} selected={clip.mask === mask} onPress={() => setClipMask(clip.id, mask)} />)}
    </View>
    <Text style={styles.note}>Masks are applied to this clip in preview and export.</Text>
  </View>;
}

function MaskOption({ label, icon, selected, onPress }: { label: string; icon: string; selected: boolean; onPress: () => void }) {
  return <Pressable style={styles.option} onPress={onPress}><View style={[styles.tile, selected && styles.tileOn]}><Icon name={icon} size={34} color={selected ? colors.accent : colors.text} /></View><Text style={[styles.label, selected && styles.labelOn]}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  header: { height: 52, paddingHorizontal: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  title: { color: colors.text, fontSize: 16, fontWeight: '600' },
  options: { flexDirection: 'row', gap: 16, padding: 16 },
  option: { width: 68, alignItems: 'center', gap: 7 },
  tile: { width: 62, height: 62, borderRadius: 10, backgroundColor: colors.surface3, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: 'transparent' },
  tileOn: { borderColor: colors.accent },
  label: { color: colors.muted, fontSize: 12 },
  labelOn: { color: colors.accent, fontWeight: '600' },
  note: { color: colors.muted, fontSize: 12, paddingHorizontal: 16, paddingBottom: 16 },
});
