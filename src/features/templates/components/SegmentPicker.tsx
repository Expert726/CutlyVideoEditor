import React, { useMemo, useRef, useState } from 'react';
import { Image, Modal, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useThumbnails } from '@shared/media/useThumbnails';
import type { SlotMedia } from '../fill';
import { colors, radius } from '@core/theme';

// "Choose part": which piece of a long video plays in a template slot. The window is exactly as
// long as the slot; drag it along the video's thumbnail strip. The big frame shows where it starts.

const clock = (ms: number) => {
  const s = ms / 1000;
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
};

interface Props {
  visible: boolean;
  slotIndex: number;
  /** Source ms the slot plays. */
  needMs: number;
  media: SlotMedia;
  onDone: (startMs: number) => void;
  onReplace: () => void;
  onClose: () => void;
}

export default function SegmentPicker({ visible, slotIndex, needMs, media, onDone, onReplace, onClose }: Props) {
  const dur = Math.max(needMs, media.sourceDurationMs);
  const maxStart = Math.max(0, dur - needMs);
  const thumbs = useThumbnails(media.uri, 'video', media.sourceDurationMs);
  const [start, setStart] = useState(Math.min(media.startMs ?? 0, maxStart));
  const width = useRef(1);
  const grab = useRef({ x0: 0, start0: 0 });
  const startRef = useRef(start);
  startRef.current = start;

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => {
          // Tap on the strip centres the window there; then drag moves it.
          const x = e.nativeEvent.locationX;
          const tapped = (x / width.current) * dur - needMs / 2;
          const s0 = Math.max(0, Math.min(maxStart, tapped));
          grab.current = { x0: x, start0: s0 };
          setStart(Math.round(s0));
        },
        onPanResponderMove: (_, g) => {
          const s = grab.current.start0 + (g.dx / width.current) * dur;
          setStart(Math.round(Math.max(0, Math.min(maxStart, s))));
        },
      }),
    [dur, maxStart, needMs],
  );

  const frame = thumbs.length ? thumbs[Math.min(thumbs.length - 1, Math.floor((start / dur) * thumbs.length))] : undefined;
  const left = `${(start / dur) * 100}%` as const;
  const winWidth = `${(needMs / dur) * 100}%` as const;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.sheet}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close"><Icon name="close" size={24} color={colors.text} /></Pressable>
          <Text style={styles.title}>Slot {slotIndex} · choose part</Text>
          <Pressable onPress={() => onDone(start)} hitSlop={10} accessibilityLabel="Done"><Icon name="checkmark" size={26} color={colors.accent} /></Pressable>
        </View>

        <View style={styles.previewWrap}>
          <View style={styles.preview}>{frame ? <Image source={{ uri: frame }} style={StyleSheet.absoluteFill} /> : null}</View>
        </View>
        <Text style={styles.range}>
          {clock(start)} – {clock(start + needMs)} <Text style={styles.of}>of {clock(dur)}</Text>
        </Text>

        <View style={styles.strip} onLayout={(e) => (width.current = Math.max(1, e.nativeEvent.layout.width))} {...pan.panHandlers}>
          {/* Thumbnails ignore touches so locationX is always measured on the strip itself. */}
          <View pointerEvents="none" style={styles.thumbs}>
            {thumbs.map((t, i) => <Image key={i} source={{ uri: t }} style={styles.thumb} />)}
          </View>
          <View pointerEvents="none" style={[styles.dim, styles.dimLeft, { width: left }]} />
          <View pointerEvents="none" style={[styles.window, { left, width: winWidth }]} />
          <View pointerEvents="none" style={[styles.dim, styles.dimRight, { left: `${((start + needMs) / dur) * 100}%` }]} />
        </View>
        <Text style={styles.hint}>Drag the box to pick which {(needMs / 1000).toFixed(1)}s plays in this slot</Text>

        <View style={styles.actions}>
          <Pressable style={styles.secondary} onPress={onReplace}><Icon name="swap-horizontal" size={18} color={colors.text} /><Text style={styles.secondaryTxt}>Replace</Text></Pressable>
          <Pressable style={styles.primary} onPress={() => onDone(start)}><Text style={styles.primaryTxt}>Use this part</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { backgroundColor: colors.surface2, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: 16, paddingBottom: 28, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  previewWrap: { alignItems: 'center' },
  preview: { height: 220, aspectRatio: 9 / 16, borderRadius: radius.md, backgroundColor: colors.surface3, overflow: 'hidden' },
  range: { color: colors.text, fontSize: 15, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'] },
  of: { color: colors.muted, fontWeight: '500' },
  strip: { height: 56, flexDirection: 'row', borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surface3 },
  thumbs: { ...StyleSheet.absoluteFillObject, flexDirection: 'row' },
  thumb: { flex: 1, height: '100%' },
  dim: { position: 'absolute', top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)' },
  dimLeft: { left: 0 },
  dimRight: { right: 0 },
  window: { position: 'absolute', top: 0, bottom: 0, borderWidth: 3, borderColor: colors.accent, borderRadius: 6 },
  hint: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  secondary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 18, minHeight: 50, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  secondaryTxt: { color: colors.text, fontWeight: '700' },
  primary: { flex: 1, minHeight: 50, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  primaryTxt: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
});
