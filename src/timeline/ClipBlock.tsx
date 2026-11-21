import React, { memo, useRef } from 'react';
import { Image, StyleSheet, Text } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { clipLengthMs, type Clip } from '../types/project';
import { colors } from '../theme';
import TrimHandle from './TrimHandle';
import { CLIP_H, THUMB_W } from './timelineMath';
import { useThumbnails } from './useThumbnails';

interface Props {
  clip: Clip;
  index: number;
  offsetMs: number;
  selected: boolean;
  pxPerMs: SharedValue<number>;
  onSelect: (id: string) => void;
  onGestureStart: () => void;
  onTrim: (id: string, startMs: number, endMs: number) => void;
  onGestureEnd: () => void;
  /** Long-press drag finished: `dropMs` = timeline time where the clip's centre was dropped. */
  onReorder: (index: number, dropMs: number) => void;
}

function ClipBlock({ clip, index, offsetMs, selected, pxPerMs, onSelect, onGestureStart, onTrim, onGestureEnd, onReorder }: Props) {
  const speed = clip.speed ?? 1;
  const lenMs = clipLengthMs(clip);
  const sourceMs = clip.kind === 'image' ? lenMs : clip.sourceDurationMs || clip.endMs;
  const thumbs = useThumbnails(clip.uri, clip.kind, sourceMs);

  // ---- trim (values at gesture start; deltas are added to these) ----
  const base = useRef({ startMs: clip.startMs, endMs: clip.endMs });
  const trimStart = () => {
    base.current = { startMs: clip.startMs, endMs: clip.endMs };
    onGestureStart();
  };
  const dragLeft = (deltaMs: number) => onTrim(clip.id, base.current.startMs + deltaMs * speed, base.current.endMs);
  const dragRight = (deltaMs: number) => onTrim(clip.id, base.current.startMs, base.current.endMs + deltaMs * speed);

  // ---- tap = select, long-press + drag = reorder ----
  const dragX = useSharedValue(0);
  const lifted = useSharedValue(0);
  const tap = useTapGesture({
    onActivate: () => {
      scheduleOnRN(onSelect, clip.id);
    },
  });
  const reorder = usePanGesture({
    activateAfterLongPress: 350,
    onActivate: () => {
      lifted.value = withSpring(1);
    },
    onUpdate: (e) => {
      dragX.value = e.translationX;
    },
    onDeactivate: (e) => {
      const dropMs = offsetMs + lenMs / 2 + e.translationX / pxPerMs.value;
      dragX.value = 0;
      lifted.value = withSpring(0);
      scheduleOnRN(onReorder, index, dropMs);
    },
  });
  const gesture = useExclusiveGestures(reorder, tap);

  const blockStyle = useAnimatedStyle(() => ({
    left: offsetMs * pxPerMs.value,
    width: Math.max(2, lenMs * pxPerMs.value),
    zIndex: lifted.value > 0 ? 10 : selected ? 2 : 1,
    opacity: 1 - lifted.value * 0.25,
    transform: [{ translateX: dragX.value }, { translateY: -lifted.value * 6 }, { scale: 1 + lifted.value * 0.04 }],
  }));

  // Thumbnails cover the whole source; the trimmed-off part is shifted out of the block.
  const stripStyle = useAnimatedStyle(() => ({
    left: clip.kind === 'image' ? 0 : -(clip.startMs / speed) * pxPerMs.value,
    width: Math.max(1, (sourceMs / (clip.kind === 'image' ? 1 : speed)) * pxPerMs.value),
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.block, blockStyle, selected && styles.selected]}>
        <Animated.View style={[styles.strip, stripStyle]}>
          {clip.kind === 'image'
            ? thumbs[0] && <Image source={{ uri: thumbs[0] }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            : thumbs.map((p, i) => <Thumb key={i} uri={p} i={i} stepMs={sourceMs / thumbs.length / speed} pxPerMs={pxPerMs} />)}
        </Animated.View>
        {clip.kind === 'image' && <Text style={styles.badge}>photo</Text>}
        {selected && (
          <>
            <TrimHandle side="left" pxPerMs={pxPerMs} onStart={trimStart} onDrag={dragLeft} onEnd={onGestureEnd} />
            <TrimHandle side="right" pxPerMs={pxPerMs} onStart={trimStart} onDrag={dragRight} onEnd={onGestureEnd} />
          </>
        )}
      </Animated.View>
    </GestureDetector>
  );
}

function Thumb({ uri, i, stepMs, pxPerMs }: { uri: string; i: number; stepMs: number; pxPerMs: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({
    left: i * stepMs * pxPerMs.value,
    width: Math.max(THUMB_W, stepMs * pxPerMs.value),
  }));
  return (
    <Animated.View style={[styles.thumb, style]}>
      <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
    </Animated.View>
  );
}

export default memo(ClipBlock);

const styles = StyleSheet.create({
  block: {
    position: 'absolute',
    top: 0,
    height: CLIP_H,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: colors.surface3,
    borderWidth: 1,
    borderColor: colors.bg,
  },
  selected: { borderWidth: 2, borderColor: colors.accent },
  strip: { position: 'absolute', top: 0, bottom: 0 },
  thumb: { position: 'absolute', top: 0, bottom: 0, overflow: 'hidden' },
  badge: { position: 'absolute', left: 20, bottom: 2, color: colors.text, fontSize: 9, opacity: 0.8 },
});
