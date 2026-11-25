import React, { memo, useRef } from 'react';
import { StyleSheet, Text } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { colors } from '@core/theme';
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
  /** Layer rows: dragged `rows` rows down (+) or up (-) on release. Omit = stays in its row. */
  onRowChange?: (id: string, rows: number) => void;
  /** Height of one row incl. gap (for the vertical drag). */
  rowPx?: number;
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

  const finish = (dy: number) => {
    p.onGestureEnd?.();
    const rows = p.rowPx ? Math.round(dy / p.rowPx) : 0;
    if (rows !== 0) p.onRowChange?.(id, rows);
  };
  const ty = useSharedValue(0);
  const canChangeRow = !!p.onRowChange;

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
      if (canChangeRow) ty.value = e.translationY;
      scheduleOnRN(moveItem, e.translationX / pxPerMs.value);
    },
    onDeactivate: (e) => {
      ty.value = 0;
      scheduleOnRN(finish, canChangeRow ? e.translationY : 0);
    },
  });
  const gesture = useExclusiveGestures(move, tap);
  const style = useAnimatedStyle(() => ({
    left: startMs * pxPerMs.value,
    width: Math.max(4, (endMs - startMs) * pxPerMs.value),
    transform: [{ translateY: ty.value }],
    zIndex: ty.value !== 0 ? 10 : 0,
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
