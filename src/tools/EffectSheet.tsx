import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useProject } from '../store/projectStore';
import { useThumbnails } from '../timeline/useThumbnails';
import { CLIP_EFFECT_IDS, type Clip, type ClipEffectId } from '../types/project';
import { colors } from '../theme';

const LABEL: Record<ClipEffectId, string> = {
  mono: 'Mono', sepia: 'Sepia', vivid: 'Vivid', warm: 'Warm', cool: 'Cool', vintage: 'Vintage',
};
const TILE = 74;
type ViewMode = 'home' | 'video' | 'body' | 'style' | 'ai';

/** Per-clip colour effects. The native renderer reads the same `effect` field for preview/export. */
export default function EffectSheet({ clip, onClose }: { clip: Clip; onClose: () => void }) {
  const setClipEffect = useProject((s) => s.setClipEffect);
  const [view, setView] = useState<ViewMode>('home');
  const thumbs = useThumbnails(clip.uri, clip.kind, clip.sourceDurationMs);
  const thumbnail = clip.kind === 'image' ? clip.uri : thumbs[Math.min(thumbs.length - 1, Math.floor(clip.startMs / 1000))];

  if (view === 'home') {
    return (
      <View style={styles.rail}>
        <Pressable style={styles.back} onPress={onClose} hitSlop={8}>
          <Icon name="chevron-left" size={29} color={colors.text} />
        </Pressable>
        <EffectType label="Video effects" icon="movie-open-outline" onPress={() => setView('video')} />
        <EffectType label="Body effects" icon="emoticon-happy-outline" onPress={() => setView('body')} />
        <EffectType label="Style" icon="cube-outline" onPress={() => setView('style')} badge="New" />
        <EffectType label="AI effects" icon="auto-fix" onPress={() => setView('ai')} />
      </View>
    );
  }

  const title = view === 'video' ? 'Video effects' : view === 'body' ? 'Body effects' : view === 'style' ? 'Style' : 'AI effects';
  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        <Pressable style={styles.headerBack} onPress={() => setView('home')} hitSlop={10}><Icon name="chevron-left" size={25} color={colors.text} /></Pressable>
        <Text style={styles.title}>{title}</Text>
        <Pressable onPress={onClose} hitSlop={10}><Icon name="check" size={27} color={colors.text} /></Pressable>
      </View>
      {view === 'video' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.options}>
          <Option label="Original" effect={undefined} selected={!clip.effect} thumbnail={thumbnail} onPress={() => setClipEffect(clip.id, undefined)} />
          {CLIP_EFFECT_IDS.map((effect) => (
            <Option key={effect} label={LABEL[effect]} effect={effect} selected={clip.effect === effect} thumbnail={thumbnail} onPress={() => setClipEffect(clip.id, effect)} />
          ))}
        </ScrollView>
      ) : (
        <View style={styles.emptyState}>
          <Icon name={view === 'ai' ? 'auto-fix' : view === 'body' ? 'emoticon-happy-outline' : 'cube-outline'} size={30} color={colors.subtle} />
          <Text style={styles.emptyTitle}>{title} are on the way</Text>
          <Text style={styles.emptyNote}>Video effects are ready to use now.</Text>
        </View>
      )}
    </View>
  );
}

function EffectType({ label, icon, badge, onPress }: { label: string; icon: string; badge?: string; onPress: () => void }) {
  return (
    <Pressable style={styles.effectType} onPress={onPress}>
      <View>
        <Icon name={icon} size={27} color={colors.text} />
        {badge && <Text style={styles.newBadge}>{badge}</Text>}
      </View>
      <Text style={styles.effectTypeLabel}>{label}</Text>
    </Pressable>
  );
}

function Option({ label, effect, selected, thumbnail, onPress }: { label: string; effect?: ClipEffectId; selected: boolean; thumbnail?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.option}>
      <View style={[styles.tile, selected && styles.tileOn]}>
        {thumbnail ? <Image source={{ uri: thumbnail }} style={StyleSheet.absoluteFill} /> : <View style={styles.empty} />}
        {effect && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.tint, tint[effect]]} />}
        {!effect && <Icon name="image-outline" size={23} color={colors.text} style={styles.originalIcon} />}
      </View>
      <Text style={[styles.label, selected && styles.labelOn]}>{label}</Text>
    </Pressable>
  );
}

const tint = StyleSheet.create({
  mono: { backgroundColor: '#78909C', opacity: 0.24 },
  sepia: { backgroundColor: '#9A622A', opacity: 0.34 },
  vivid: { backgroundColor: '#C63268', opacity: 0.18 },
  warm: { backgroundColor: '#ED7845', opacity: 0.25 },
  cool: { backgroundColor: '#2688B9', opacity: 0.25 },
  vintage: { backgroundColor: '#907149', opacity: 0.38 },
});

const styles = StyleSheet.create({
  rail: { minHeight: 108, backgroundColor: colors.surface2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 10 },
  back: { width: 44, height: 82, borderRadius: 7, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center' },
  effectType: { flex: 1, minWidth: 62, alignItems: 'center', gap: 8 },
  effectTypeLabel: { color: colors.text, fontSize: 11.5, textAlign: 'center', lineHeight: 15 },
  newBadge: { position: 'absolute', top: -11, right: -24, color: colors.onAccent, backgroundColor: colors.accent, fontSize: 8, fontWeight: '800', paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3, overflow: 'hidden' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  header: { height: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  headerBack: { width: 35 },
  title: { color: colors.text, fontSize: 16, fontWeight: '600', flex: 1, textAlign: 'center' },
  options: { paddingHorizontal: 14, paddingVertical: 14, gap: 12 },
  option: { width: TILE, alignItems: 'center', gap: 7 },
  tile: { width: TILE, height: TILE, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.surface3, borderWidth: 2, borderColor: 'transparent' },
  tileOn: { borderColor: colors.accent },
  empty: { flex: 1, backgroundColor: colors.surface3 },
  tint: {},
  originalIcon: { position: 'absolute', right: 6, bottom: 6, textShadowColor: '#000', textShadowRadius: 2 },
  label: { color: colors.muted, fontSize: 11.5 },
  labelOn: { color: colors.accent, fontWeight: '600' },
  emptyState: { height: 116, alignItems: 'center', justifyContent: 'center', gap: 5 },
  emptyTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
  emptyNote: { color: colors.muted, fontSize: 12 },
});
