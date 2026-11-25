import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { colors } from '@core/theme';
import { RULER_H, ZOOM_DEFAULT, formatTick, tickIntervalMs } from './timelineMath';

/** Time ruler. Tick spacing adapts to the zoom; positions follow the zoom on the UI thread. */
export default function Ruler({ pxPerMs, totalMs }: { pxPerMs: SharedValue<number>; totalMs: number }) {
  const [stepMs, setStepMs] = useState(() => tickIntervalMs(ZOOM_DEFAULT, totalMs));

  useAnimatedReaction(
    () => tickIntervalMs(pxPerMs.value, totalMs),
    (step, prev) => {
      if (step !== prev) scheduleOnRN(setStepMs, step);
    },
    [totalMs],
  );

  const count = Math.floor(totalMs / stepMs) + 1;
  return (
    <Animated.View style={styles.ruler} pointerEvents="none">
      {Array.from({ length: count }, (_, i) => (
        <Tick key={i * stepMs} ms={i * stepMs} stepMs={stepMs} pxPerMs={pxPerMs} />
      ))}
    </Animated.View>
  );
}

function Tick({ ms, stepMs, pxPerMs }: { ms: number; stepMs: number; pxPerMs: SharedValue<number> }) {
  const pos = useAnimatedStyle(() => ({ transform: [{ translateX: ms * pxPerMs.value }] }));
  const half = useAnimatedStyle(() => ({ transform: [{ translateX: (ms + stepMs / 2) * pxPerMs.value }] }));
  return (
    <>
      <Animated.View style={[styles.tick, pos]}>
        <Text style={styles.label}>{formatTick(ms, stepMs)}</Text>
      </Animated.View>
      <Animated.View style={[styles.minor, half]} />
    </>
  );
}

const styles = StyleSheet.create({
  ruler: { height: RULER_H },
  tick: { position: 'absolute', left: 0, top: 0, height: RULER_H, borderLeftWidth: 1, borderLeftColor: colors.border, paddingLeft: 3 },
  label: { color: colors.muted, fontSize: 10, fontVariant: ['tabular-nums'] },
  minor: { position: 'absolute', left: 0, bottom: 2, width: 1, height: 5, backgroundColor: colors.border },
});
