import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import { colors } from '@core/theme';

interface Props {
  min: number;
  max: number;
  value: number;
  /** Called once when the finger lifts (one preview rebuild, one undo step). */
  onCommit: (v: number) => void;
  /** Label above the knob, e.g. v => `${v}`. */
  format?: (v: number) => string;
  step?: number;
  minLabel?: string;
  maxLabel?: string;
}

/** Thin track + knob with a live value label; saves on release. */
export default function Slider({ min, max, value, onCommit, format = (v) => String(v), step = 1, minLabel, maxLabel }: Props) {
  const [live, setLive] = useState(value);
  useEffect(() => setLive(value), [value]);
  const width = useRef(1);
  const last = useRef(value);
  const commit = useRef(onCommit);
  commit.current = onCommit;

  const pan = useMemo(() => {
    const at = (x: number) => {
      const raw = min + Math.min(1, Math.max(0, x / width.current)) * (max - min);
      last.current = Math.round(raw / step) * step;
      setLive(last.current);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => at(e.nativeEvent.locationX),
      onPanResponderMove: (e) => at(e.nativeEvent.locationX),
      onPanResponderRelease: () => commit.current(last.current),
      onPanResponderTerminate: () => commit.current(last.current),
    });
  }, [min, max, step]);

  const p = (live - min) / (max - min || 1);
  return (
    <View style={styles.row}>
      {minLabel != null && <Text style={styles.end}>{minLabel}</Text>}
      <View style={styles.hit} onLayout={(e) => (width.current = e.nativeEvent.layout.width || 1)} {...pan.panHandlers}>
        <View pointerEvents="none" style={[styles.value, { left: `${p * 100}%` }]}>
          <Text style={styles.valueTxt}>{format(live)}</Text>
        </View>
        <View pointerEvents="none" style={styles.track}>
          <View style={[styles.fill, { width: `${p * 100}%` }]} />
        </View>
        <View pointerEvents="none" style={[styles.knob, { left: `${p * 100}%` }]} />
      </View>
      {maxLabel != null && <Text style={styles.end}>{maxLabel}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 18 },
  end: { color: colors.muted, fontSize: 13, minWidth: 18, textAlign: 'center' },
  hit: { flex: 1, height: 36, justifyContent: 'center' },
  track: { height: 3, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: 3, backgroundColor: colors.accent },
  knob: { position: 'absolute', width: 20, height: 20, marginLeft: -10, borderRadius: 10, backgroundColor: colors.bg, borderWidth: 2.5, borderColor: colors.text },
  value: { position: 'absolute', top: -16, width: 60, marginLeft: -30, alignItems: 'center' },
  valueTxt: { color: colors.text, fontSize: 13, fontVariant: ['tabular-nums'] },
});
