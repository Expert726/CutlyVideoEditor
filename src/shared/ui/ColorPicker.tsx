import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { colors, radius } from '@core/theme';

// Shared colour picker (Background + Text tools): swatches + custom (hue bar, shade bar, hex code).

export default function ColorPicker({ swatches, value, onChange }: { swatches: string[]; value: string | null; onChange: (hex: string) => void }) {
  const [hue, setHue] = useState(25);
  const [shade, setShade] = useState(0.5); // 0 = white … 0.5 = pure colour … 1 = black
  const [hex, setHex] = useState(value ?? '');
  const custom = hsvToHex(hue, Math.min(1, shade * 2), Math.min(1, 2 - shade * 2));

  const pickCustom = (h: number, s: number) => {
    setHue(h);
    setShade(s);
    const c = hsvToHex(h, Math.min(1, s * 2), Math.min(1, 2 - s * 2));
    setHex(c);
    onChange(c);
  };

  return (
    <View style={styles.colorTab}>
      <View style={styles.swatches}>
        {swatches.map((c) => (
          <Pressable key={c} onPress={() => { setHex(c); onChange(c); }} style={[styles.swatch, { backgroundColor: c }, value === c && styles.swatchOn]} />
        ))}
      </View>
      <Bar gradient="linear-gradient(to right, #FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)" value={hue / 360} onChange={(v) => pickCustom(v * 360, shade)} />
      <Bar gradient={`linear-gradient(to right, #FFFFFF, ${hsvToHex(hue, 1, 1)}, #000000)`} value={shade} onChange={(v) => pickCustom(hue, v)} />
      <View style={styles.hexRow}>
        <View style={[styles.preview, { backgroundColor: value ?? custom }]} />
        <TextInput
          value={hex}
          onChangeText={(t) => {
            setHex(t);
            const v = t.startsWith('#') ? t : `#${t}`;
            if (/^#[0-9a-fA-F]{6}$/.test(v)) onChange(v.toUpperCase());
          }}
          autoCapitalize="characters"
          maxLength={7}
          placeholder="#RRGGBB"
          placeholderTextColor={colors.muted}
          style={styles.hexInput}
        />
      </View>
    </View>
  );
}

/** A 0..1 slider drawn as a gradient bar. */
export function Bar({ gradient, value, onChange, onEnd }: { gradient: string; value: number; onChange: (v: number) => void; onEnd?: (v: number) => void }) {
  const width = useRef(1);
  const cb = useRef(onChange);
  cb.current = onChange;
  const endCb = useRef(onEnd);
  endCb.current = onEnd;
  const last = useRef(value);
  const pan = useMemo(() => {
    const at = (x: number) => {
      last.current = Math.min(1, Math.max(0, x / width.current));
      cb.current(last.current);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => at(e.nativeEvent.locationX),
      onPanResponderMove: (e) => at(e.nativeEvent.locationX),
      onPanResponderRelease: () => endCb.current?.(last.current),
      onPanResponderTerminate: () => endCb.current?.(last.current),
    });
  }, []);
  return (
    <View
      style={[styles.bar, { experimental_backgroundImage: gradient }]}
      onLayout={(e) => (width.current = e.nativeEvent.layout.width || 1)}
      {...pan.panHandlers}>
      <View pointerEvents="none" style={[styles.knob, { left: `${value * 100}%` }]} />
    </View>
  );
}

export function hsvToHex(h: number, s: number, v: number): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return '#' + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}


const styles = StyleSheet.create({
  colorTab: { gap: 10 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: colors.border },
  swatchOn: { borderWidth: 3, borderColor: colors.accent },
  bar: { height: 22, borderRadius: 11, justifyContent: 'center' },
  knob: { position: 'absolute', width: 18, height: 18, marginLeft: -9, borderRadius: 9, borderWidth: 3, borderColor: colors.text },
  hexRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  preview: { width: 30, height: 30, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  hexInput: { flex: 1, height: 38, borderRadius: radius.sm, backgroundColor: colors.surface3, color: colors.text, paddingHorizontal: 10, fontVariant: ['tabular-nums'] },
});
