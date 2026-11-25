import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useProject } from '@core/project/projectStore';
import { useThumbnails } from '@shared/media/useThumbnails';
import Slider from '@shared/ui/Slider';
import { ADJUST_KEYS, CLIP_EFFECT_IDS, PRO_EFFECTS, type Clip, type ClipAdjust, type ClipEffectId } from '@core/project/types';
import { colors, radius } from '@core/theme';

// Filters + Adjust (E5). The engine (ClipColorEffect.kt) applies the same values in preview and
// export; the tiles here only approximate each filter with a tint over the clip's thumbnail.

export type FilterTab = 'filters' | 'adjust';

const LABEL: Record<ClipEffectId, string> = {
  natural: 'Natural', warm: 'Warm', cool: 'Cool', film: 'Film', vivid: 'Vivid', bw: 'B&W', fade: 'Fade', golden: 'Golden', moody: 'Moody',
};
const ADJUST_LABEL: Record<(typeof ADJUST_KEYS)[number], string> = {
  brightness: 'Brightness', contrast: 'Contrast', saturation: 'Saturation', warmth: 'Warmth',
  highlights: 'Highlights', shadows: 'Shadows', vignette: 'Vignette', sharpen: 'Sharpen',
};
const TILE = 66;

export default function FilterSheet({ clip, initialTab = 'filters', onClose }: { clip: Clip; initialTab?: FilterTab; onClose: () => void }) {
  const [tab, setTab] = useState<FilterTab>(initialTab);
  const { setClipEffect, setClipAdjust, setClipFields, applyLookToAll } = useProject.getState();
  const thumbs = useThumbnails(clip.uri, clip.kind, clip.sourceDurationMs);
  const thumb = clip.kind === 'image' ? clip.uri : thumbs[Math.min(thumbs.length - 1, Math.floor(clip.startMs / 1000))];
  const [adjustKey, setAdjustKey] = useState<(typeof ADJUST_KEYS)[number]>('brightness');
  const adjust: ClipAdjust = clip.adjust ?? {};

  const setAdjust = (key: keyof ClipAdjust, v: number) => {
    const next: ClipAdjust = { ...adjust, [key]: v === 0 ? undefined : v };
    const empty = ADJUST_KEYS.every((k) => !next[k]);
    setClipAdjust(clip.id, empty ? undefined : next);
  };

  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        {(['filters', 'adjust'] as FilterTab[]).map((k) => (
          <Pressable key={k} onPress={() => setTab(k)} style={styles.tab} hitSlop={6}>
            <Text style={[styles.tabTxt, tab === k && styles.tabOn]}>{k === 'filters' ? 'Filters' : 'Adjust'}</Text>
            {tab === k && <View style={styles.underline} />}
          </Pressable>
        ))}
        <View style={styles.flex} />
        <Pressable onPress={() => applyLookToAll(clip.id)} style={styles.applyAll} hitSlop={6}>
          <Icon name="layers-outline" size={18} color={colors.text} />
          <Text style={styles.applyAllTxt}>Apply to all</Text>
        </Pressable>
        <Pressable onPress={onClose} hitSlop={10} style={styles.done}><Icon name="checkmark" size={26} color={colors.accent} /></Pressable>
      </View>

      {tab === 'filters' ? (
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tiles}>
            <Tile label="None" thumb={thumb} on={!clip.effect} onPress={() => setClipEffect(clip.id, undefined)} />
            {CLIP_EFFECT_IDS.map((id) => (
              <Tile key={id} id={id} label={LABEL[id]} thumb={thumb} on={clip.effect === id} pro={PRO_EFFECTS.includes(id)} onPress={() => setClipEffect(clip.id, id)} />
            ))}
          </ScrollView>
          {clip.effect && (
            <View style={styles.pad}>
              <Text style={styles.label}>Strength</Text>
              <Slider min={0} max={100} value={Math.round((clip.effectStrength ?? 1) * 100)} minLabel="0" maxLabel="100"
                onCommit={(v) => setClipFields(clip.id, { effectStrength: v >= 100 ? undefined : v / 100 })} />
            </View>
          )}
        </View>
      ) : (
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.adjustRow}>
            {ADJUST_KEYS.map((k) => (
              <Pressable key={k} onPress={() => setAdjustKey(k)} style={[styles.adjustChip, adjustKey === k && styles.adjustChipOn]}>
                <Text style={[styles.adjustTxt, adjustKey === k && styles.adjustTxtOn]}>{ADJUST_LABEL[k]}</Text>
                {!!adjust[k] && <View style={styles.dot} />}
              </Pressable>
            ))}
            <Pressable onPress={() => setClipAdjust(clip.id, undefined)} style={styles.adjustChip}>
              <Text style={styles.adjustTxt}>Reset all</Text>
            </Pressable>
          </ScrollView>
          <View style={styles.pad}>
            <Slider key={adjustKey} min={-100} max={100} value={Math.round((adjust[adjustKey] ?? 0) * 100)} minLabel="-100" maxLabel="100"
              onCommit={(v) => setAdjust(adjustKey, v / 100)} />
          </View>
        </View>
      )}
    </View>
  );
}

function Tile({ id, label, thumb, on, pro, onPress }: { id?: ClipEffectId; label: string; thumb?: string; on: boolean; pro?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.cell}>
      <View style={[styles.tile, on && styles.tileOn]}>
        {thumb ? <Image source={{ uri: thumb }} style={StyleSheet.absoluteFill} /> : null}
        {id && <View pointerEvents="none" style={[StyleSheet.absoluteFill, tint[id]]} />}
        {!id && <Icon name="ban-outline" size={22} color={colors.text} />}
        {pro && <View style={styles.pro}><Icon name="lock-closed" size={9} color={colors.onAccent} /><Text style={styles.proTxt}>PRO</Text></View>}
      </View>
      <Text style={[styles.cellLabel, on && styles.cellLabelOn]}>{label}</Text>
    </Pressable>
  );
}

/** Rough look of each filter over the thumbnail (the real grade is rendered natively). */
const tint = StyleSheet.create({
  natural: { backgroundColor: '#F5E6C8', opacity: 0.12 },
  warm: { backgroundColor: '#ED7845', opacity: 0.25 },
  cool: { backgroundColor: '#2688B9', opacity: 0.25 },
  film: { backgroundColor: '#5E7A62', opacity: 0.28 },
  vivid: { backgroundColor: '#C63268', opacity: 0.18 },
  bw: { backgroundColor: '#808080', opacity: 0.7 },
  fade: { backgroundColor: '#D8D2C4', opacity: 0.35 },
  golden: { backgroundColor: '#E0A83A', opacity: 0.32 },
  moody: { backgroundColor: '#1F2A44', opacity: 0.42 },
});

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: 8 },
  header: { flexDirection: 'row', alignItems: 'center', height: 52, paddingHorizontal: 16, gap: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  tab: { height: 52, justifyContent: 'center', alignItems: 'center' },
  tabTxt: { color: colors.muted, fontSize: 15, fontWeight: '600' },
  tabOn: { color: colors.text },
  underline: { position: 'absolute', bottom: 0, width: 26, height: 2.5, borderRadius: 2, backgroundColor: colors.accent },
  flex: { flex: 1 },
  applyAll: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44 },
  applyAllTxt: { color: colors.text, fontSize: 12 },
  done: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  tiles: { padding: 12, gap: 10 },
  cell: { width: TILE, alignItems: 'center', gap: 6 },
  tile: { width: TILE, height: TILE, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  tileOn: { borderColor: colors.accent },
  cellLabel: { color: colors.muted, fontSize: 11.5 },
  cellLabelOn: { color: colors.text },
  pro: { position: 'absolute', top: 3, right: 3, flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: colors.accent, borderRadius: 4, paddingHorizontal: 3, paddingVertical: 1 },
  proTxt: { color: colors.onAccent, fontSize: 8, fontWeight: '800' },
  pad: { paddingHorizontal: 16 },
  label: { color: colors.text, fontSize: 13, marginTop: 4 },
  adjustRow: { paddingHorizontal: 12, paddingVertical: 12, gap: 8 },
  adjustChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, minHeight: 36, borderRadius: radius.sm, backgroundColor: colors.surface3 },
  adjustChipOn: { backgroundColor: colors.accent },
  adjustTxt: { color: colors.text, fontSize: 13, fontWeight: '600' },
  adjustTxtOn: { color: colors.onAccent },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.stickerTrack },
});
