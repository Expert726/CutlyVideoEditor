import React, { memo, useRef } from 'react';
import { StyleSheet, Text } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { colors } from '../theme';
import TrimHandle from './TrimHandle';
import { LANE_H } from './timelineMath';

interface Props {
  id: string;
  label: string;
  startMs: number;
  endMs: number;
  color: string;
  selected: boolean;
  pxPerMs: SharedValue<number>;
  onSelect: (id: string) => void;
  /** Omit to make the block not resizable (audio for now). */
  onTiming?: (id: string, startMs: number, endMs: number) => void;
  onGestureStart?: () => void;
  onGestureEnd?: () => void;
}

/** A block on the text (purple) or audio (teal) lane. */
function LaneBlock(p: Props) {
  const { id, startMs, endMs, pxPerMs, selected, onTiming } = p;
  const base = useRef({ startMs, endMs });
  const start = () => {
    base.current = { startMs, endMs };
    p.onGestureStart?.();
  };
  const moveItem = (deltaMs: number) => {
    if (!onTiming) return;
    onTiming(id, Math.max(0, base.current.startMs + deltaMs), Math.max(500, base.current.endMs + deltaMs));
  };

  const finish = () => p.onGestureEnd?.();

  const tap = useTapGesture({
    onActivate: () => {
      scheduleOnRN(p.onSelect, id);
    },
  });
  // Dragging the body moves the item without changing its duration. Handles remain for resize.
  const move = usePanGesture({
    minDistance: 3,
    onActivate: () => {
      scheduleOnRN(start);
    },
    onUpdate: (e) => {
      scheduleOnRN(moveItem, e.translationX / pxPerMs.value);
    },
    onDeactivate: () => {
      scheduleOnRN(finish);
    },
  });
  const gesture = useExclusiveGestures(move, tap);
  const style = useAnimatedStyle(() => ({
    left: startMs * pxPerMs.value,
    width: Math.max(4, (endMs - startMs) * pxPerMs.value),
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.block, { backgroundColor: p.color }, style, selected && styles.selected]}>
        <Text numberOfLines={1} style={styles.label}>{p.label}</Text>
        {selected && onTiming && (
          <>
            <TrimHandle
              side="left"
              color={colors.text}
              pxPerMs={pxPerMs}
              onStart={start}
              onDrag={(d) => onTiming(id, Math.min(base.current.startMs + d, base.current.endMs - 500), base.current.endMs)}
              onEnd={() => p.onGestureEnd?.()}
            />
            <TrimHandle
              side="right"
              color={colors.text}
              pxPerMs={pxPerMs}
              onStart={start}
              onDrag={(d) => onTiming(id, base.current.startMs, base.current.endMs + d)}
              onEnd={() => p.onGestureEnd?.()}
            />
          </>
        )}
      </Animated.View>
    </GestureDetector>
  );
}

export default memo(LaneBlock);

const styles = StyleSheet.create({
  block: { position: 'absolute', top: 0, height: LANE_H, borderRadius: 5, justifyContent: 'center', paddingHorizontal: 18, overflow: 'hidden' },
  selected: { borderWidth: 2, borderColor: colors.text },
  label: { color: colors.onAccent, fontSize: 11, fontWeight: '700' },
});
