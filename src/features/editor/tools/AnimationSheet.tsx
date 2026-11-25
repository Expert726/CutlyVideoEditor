import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { useProject } from '@core/project/projectStore';
import { useThumbnails } from '@shared/media/useThumbnails';
import Slider from '@shared/ui/Slider';
import { ANIM_IDS, COMBO_IDS, clipLengthMs, type AnimId, type Clip, type ClipAnimation, type ComboId } from '@core/project/types';
import { colors } from '@core/theme';

// Animations tool: In / Out / Combo presets for the selected clip. The engine (ClipAnimation.kt)
// renders them in preview + export; the tiles here only play a small demo on the clip's thumbnail.

type Tab = 'in' | 'out' | 'combo';

const LABEL: Record<AnimId | ComboId, string> = {
  fade: 'Fade', zoomIn: 'Zoom in', zoomOut: 'Zoom out', slideLeft: 'Slide left', slideRight: 'Slide right',
  slideUp: 'Slide up', slideDown: 'Slide down', rotate: 'Rotate', blur: 'Blur',
  pendulum: 'Pendulum', wobble: 'Wobble', pulse: 'Pulse', shake: 'Shake', kenBurns: 'Ken Burns', drift: 'Drift', orbit: 'Orbit',
};
const DEFAULT_MS = 500;
const TILE = 74;

export default function AnimationSheet({ clip, onClose }: { clip: Clip; onClose: () => void }) {
  const setClipAnimation = useProject((s) => s.setClipAnimation);
  const anim: ClipAnimation = clip.animation ?? {};
  const [tab, setTab] = useState<Tab>(anim.combo ? 'combo' : anim.out && !anim.in ? 'out' : 'in');
  const thumbs = useThumbnails(clip.uri, clip.kind, clip.sourceDurationMs);
  const thumb = clip.kind === 'image' ? clip.uri : thumbs[Math.min(thumbs.length - 1, Math.floor(clip.startMs / 1000))];

  // Demo clock shared by all tiles: 0 → 1 every 1.2 s.
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration: 1200, easing: Easing.linear }), -1, false);
  }, [t]);

  const lengthMs = clipLengthMs(clip);
  const maxMs = Math.max(100, Math.min(5000, Math.floor(lengthMs / 2 / 100) * 100));
  const current = tab === 'combo' ? anim.combo : anim[tab];

  const choose = (id: AnimId | ComboId | null) => {
    if (tab === 'combo') {
      setClipAnimation(clip.id, id ? { combo: { id: id as ComboId }, flash: anim.flash } : { ...anim, combo: undefined }); // a combo replaces custom motion
    } else {
      const next: ClipAnimation = { in: anim.in, out: anim.out, motion: anim.motion, flash: anim.flash }; // picking In/Out clears Combo
      next[tab] = id ? { id: id as AnimId, durationMs: Math.min(anim[tab]?.durationMs ?? DEFAULT_MS, maxMs) } : undefined;
      setClipAnimation(clip.id, next);
    }
  };
  const setDuration = (ms: number) => {
    if (tab === 'combo' || !anim[tab]) return;
    setClipAnimation(clip.id, { ...anim, [tab]: { ...anim[tab]!, durationMs: ms } });
  };

  const ids: readonly (AnimId | ComboId)[] = tab === 'combo' ? COMBO_IDS : ANIM_IDS;

  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        {(['in', 'out', 'combo'] as Tab[]).map((k) => (
          <Pressable key={k} onPress={() => setTab(k)} style={styles.tab} hitSlop={6}>
            <Text style={[styles.tabTxt, tab === k && styles.tabOn]}>{k === 'in' ? 'In' : k === 'out' ? 'Out' : 'Combo'}</Text>
            {tab === k && <View style={styles.underline} />}
          </Pressable>
        ))}
        <View style={styles.flex} />
        <Pressable onPress={onClose} hitSlop={10}><Icon name="checkmark" size={26} color={colors.text} /></Pressable>
      </View>

      <ScrollView style={styles.grid} contentContainerStyle={styles.gridInner}>
        <Pressable onPress={() => choose(null)} style={styles.cell}>
          <View style={[styles.tile, styles.none, !current && styles.tileOn]}>
            <Icon name="ban-outline" size={28} color={colors.muted} />
          </View>
          <Text style={styles.label}>None</Text>
        </Pressable>
        {ids.map((id) => (
          <Pressable key={id} onPress={() => choose(id)} style={styles.cell}>
            <View style={[styles.tile, current?.id === id && styles.tileOn]}>
              <Demo id={id} tab={tab} t={t} thumb={thumb} />
            </View>
            <Text numberOfLines={1} style={[styles.label, current?.id === id && styles.labelOn]}>{LABEL[id]}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {tab !== 'combo' && anim[tab] && (
        <View style={styles.duration}>
          <Text style={styles.durationLabel}>Duration</Text>
          <View style={styles.flex}>
            <Slider
              min={100}
              max={maxMs}
              step={100}
              value={Math.min(anim[tab]!.durationMs, maxMs)}
              format={(v) => `${(v / 1000).toFixed(1)}s`}
              onCommit={setDuration}
            />
          </View>
        </View>
      )}
    </View>
  );
}

/** Thumbnail playing the preset in a loop (same shapes as the engine, roughly). */
function Demo({ id, tab, t, thumb }: { id: AnimId | ComboId; tab: Tab; t: SharedValue<number>; thumb?: string }) {
  const style = useAnimatedStyle(() => {
    const ms = t.value * 1200;
    if (tab === 'combo') {
      const w = (period: number) => Math.sin((2 * Math.PI * ms) / period);
      if (id === 'pendulum') return { transform: [{ rotate: `${-10 * w(1200)}deg` }] };
      if (id === 'wobble') return { transform: [{ scale: 1 + 0.06 * w(400) }, { rotate: `${-4 * w(600)}deg` }] };
      if (id === 'kenBurns') return { transform: [{ scale: 1 + 0.14 * t.value }] };
      if (id === 'orbit') return { transform: [{ scale: 1.08 }, { translateX: TILE * 0.05 * Math.cos((2 * Math.PI * ms) / 1200) }, { translateY: TILE * 0.05 * Math.sin((2 * Math.PI * ms) / 1200) }, { rotate: `${2 * w(1200)}deg` }] };
      if (id === 'drift') return { transform: [{ scale: 1.12 }, { translateX: TILE * (0.04 - 0.08 * t.value) }] };
      if (id === 'pulse') return { transform: [{ scale: 1 + 0.1 * (0.5 - 0.5 * Math.cos((2 * Math.PI * ms) / 600)) }] };
      return { transform: [{ translateX: 3 * w(110) }, { translateY: 2 * w(150) }] }; // shake
    }
    // In: 0..0.6 animates in, then holds. Out: holds, then 0.4..1 animates out.
    const p = tab === 'in' ? Math.min(1, t.value / 0.6) : Math.min(1, (1 - t.value) / 0.6);
    const e = 1 - Math.pow(1 - p, 3);
    const away = 1 - e;
    const dir = tab === 'in' ? 1 : -1;
    switch (id) {
      case 'fade': return { opacity: e, transform: [] };
      case 'zoomIn': return { opacity: e, transform: [{ scale: 0.6 + 0.4 * e }] };
      case 'zoomOut': return { opacity: e, transform: [{ scale: 1.4 - 0.4 * e }] };
      case 'slideLeft': return { transform: [{ translateX: TILE * away * dir }] };
      case 'slideRight': return { transform: [{ translateX: -TILE * away * dir }] };
      case 'slideUp': return { transform: [{ translateY: TILE * away * dir }] };
      case 'slideDown': return { transform: [{ translateY: -TILE * away * dir }] };
      case 'rotate': return { opacity: e, transform: [{ rotate: `${-90 * away * dir}deg` }, { scale: 0.5 + 0.5 * e }] };
      default: return { opacity: 0.3 + 0.7 * e, transform: [] }; // blur (shown as a soft fade)
    }
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      {thumb ? <Image source={{ uri: thumb }} style={StyleSheet.absoluteFill} /> : <View style={[StyleSheet.absoluteFill, styles.placeholder]} />}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16, maxHeight: 340 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, height: 50, gap: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  tab: { alignItems: 'center', justifyContent: 'center', height: 50 },
  tabTxt: { color: colors.muted, fontSize: 16, fontWeight: '600' },
  tabOn: { color: colors.text },
  underline: { position: 'absolute', bottom: 0, width: 28, height: 2.5, borderRadius: 2, backgroundColor: colors.accent },
  flex: { flex: 1 },
  grid: { flexGrow: 0 },
  gridInner: { flexDirection: 'row', flexWrap: 'wrap', padding: 12, gap: 12 },
  cell: { width: TILE, alignItems: 'center', gap: 6 },
  tile: { width: TILE, height: TILE, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.surface3, borderWidth: 2, borderColor: 'transparent' },
  tileOn: { borderColor: colors.text },
  none: { alignItems: 'center', justifyContent: 'center' },
  placeholder: { backgroundColor: colors.border },
  label: { color: colors.muted, fontSize: 11.5 },
  labelOn: { color: colors.text },
  duration: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
  durationLabel: { color: colors.text, fontSize: 13, paddingTop: 18 },
});
