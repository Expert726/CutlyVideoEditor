import React from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { colors } from '@core/theme';
import { HANDLE_W } from './timelineMath';

interface Props {
  side: 'left' | 'right';
  pxPerMs: SharedValue<number>;
  /** Gesture started (take an undo checkpoint, freeze the preview). */
  onStart: () => void;
  /** Finger moved by `deltaMs` of timeline time since the start. */
  onDrag: (deltaMs: number) => void;
  onEnd: () => void;
  color?: string;
}

/** Orange edge handle on a selected clip / text block. Activates on the first pixel so it wins over timeline scrolling. */
export default function TrimHandle({ side, pxPerMs, onStart, onDrag, onEnd, color = colors.accent }: Props) {
  const pan = usePanGesture({
    minDistance: 1,
    hitSlop: { horizontal: 10, vertical: 6 },
    onActivate: () => {
      scheduleOnRN(onStart);
    },
    onUpdate: (e) => {
      scheduleOnRN(onDrag, e.translationX / pxPerMs.value);
    },
    onDeactivate: () => {
      scheduleOnRN(onEnd);
    },
  });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.handle, side === 'left' ? styles.left : styles.right, { backgroundColor: color }]}>
        <View style={styles.grip} />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  handle: { position: 'absolute', top: 0, bottom: 0, width: HANDLE_W, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  left: { left: 0, borderTopLeftRadius: 6, borderBottomLeftRadius: 6 },
  right: { right: 0, borderTopRightRadius: 6, borderBottomRightRadius: 6 },
  grip: { width: 3, height: '40%', borderRadius: 2, backgroundColor: colors.onAccent },
});
