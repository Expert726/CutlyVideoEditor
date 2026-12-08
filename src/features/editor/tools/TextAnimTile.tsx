import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import type { TextAnimId, TextLoopId } from '@core/project/types';
import { colors, radius } from '@core/theme';

// A text-animation choice shown as the animation itself: "Abc" playing it on a loop (CapCut style).
// JS approximation of android/.../engine/text/TextAnimation.kt — the preview / export are exact.
// Native-driver transforms + opacity only, so a row of tiles stays cheap on low-end phones.

const W = 68;
const H = 54;
const WORD = 'Abc';

type Props = {
  label: string;
  on: boolean;
  onPress: () => void;
} & ({ kind: 'in' | 'out'; id: TextAnimId } | { kind: 'loop'; id: TextLoopId } | { kind: 'none' });

export default function TextAnimTile(props: Props) {
  const { label, on, onPress } = props;
  // in / out: 0 = hidden state, 1 = resting text. loop: 0 → 1 repeating.
  const start = props.kind === 'out' ? 1 : 0;
  const p = useRef(new Animated.Value(start)).current;
  const key = props.kind === 'none' ? 'none' : `${props.kind}:${props.id}`;

  useEffect(() => {
    if (props.kind === 'none') return;
    p.setValue(start);
    const t = (toValue: number, duration: number, easing = Easing.out(Easing.cubic)) => Animated.timing(p, { toValue, duration, easing, useNativeDriver: true });
    const anim =
      props.kind === 'in'
        ? Animated.sequence([Animated.delay(250), t(1, 650), Animated.delay(900), t(0, 0)])
        : props.kind === 'out'
          ? Animated.sequence([Animated.delay(900), t(0, 550, Easing.in(Easing.cubic)), Animated.delay(350), t(1, 0)])
          : Animated.sequence([t(1, props.id === 'shake' ? 450 : 1300, Easing.linear), t(0, 0)]);
    const loop = Animated.loop(anim);
    loop.start();
    return () => loop.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <Pressable onPress={onPress} style={styles.wrap} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }}>
      <View style={[styles.tile, on && styles.tileOn]}>
        {props.kind === 'none' ? (
          <Icon name="ban-outline" size={22} color={colors.muted} />
        ) : (
          <Word kind={props.kind} id={props.id} p={p} />
        )}
      </View>
      <Text numberOfLines={1} style={[styles.label, on && styles.labelOn]}>{label}</Text>
    </Pressable>
  );
}

function Word({ kind, id, p }: { kind: 'in' | 'out' | 'loop'; id: TextAnimId | TextLoopId; p: Animated.Value }) {
  const ip = (input: number[], output: number[] | string[]) => p.interpolate({ inputRange: input, outputRange: output as number[] });
  if (kind === 'loop') {
    const style =
      id === 'pulse' ? { transform: [{ scale: ip([0, 0.5, 1], [1, 1.2, 1]) }] }
      : id === 'float' ? { transform: [{ translateY: ip([0, 0.5, 1], [3, -5, 3]) }] }
      : id === 'wobble' ? { transform: [{ rotate: ip([0, 0.25, 0.5, 0.75, 1], ['0deg', '9deg', '0deg', '-9deg', '0deg']) }] }
      : id === 'shake' ? { transform: [{ translateX: ip([0, 0.25, 0.5, 0.75, 1], [0, 4, 0, -4, 0]) }] }
      : { opacity: ip([0, 0.5, 1], [1, 0.4, 1]), transform: [{ scale: ip([0, 0.5, 1], [1, 0.93, 1]) }] }; // breathe
    return <Animated.Text style={[styles.word, style]}>{WORD}</Animated.Text>;
  }
  // in / out share the mapping: 0 = off-screen / invisible state, 1 = resting.
  if (id === 'typewriter') {
    return (
      <View style={styles.letters}>
        {WORD.split('').map((ch, i) => (
          <Animated.Text key={i} style={[styles.word, { opacity: ip([0, (i + 0.5) / WORD.length - 0.01, (i + 0.5) / WORD.length, 1], [0, 0, 1, 1]) }]}>{ch}</Animated.Text>
        ))}
      </View>
    );
  }
  if (id === 'wipe') {
    return (
      <View style={styles.wipeBox}>
        <Text style={styles.word}>{WORD}</Text>
        <Animated.View style={[styles.cover, { transform: [{ translateX: ip([0, 1], [0, W]) }] }]} />
      </View>
    );
  }
  const fade = ip([0, 0.35, 1], [0, 1, 1]);
  const style =
    id === 'fade' ? { opacity: p }
    : id === 'pop' ? { opacity: fade, transform: [{ scale: ip([0, 0.7, 1], [0.3, 1.18, 1]) }] }
    : id === 'drop' ? { opacity: fade, transform: [{ translateY: ip([0, 0.7, 1], [-22, 4, 0]) }] }
    : id === 'slideUp' ? { opacity: fade, transform: [{ translateY: ip([0, 1], [20, 0]) }] }
    : id === 'slideDown' ? { opacity: fade, transform: [{ translateY: ip([0, 1], [-20, 0]) }] }
    : id === 'slideLeft' ? { opacity: fade, transform: [{ translateX: ip([0, 1], [28, 0]) }] }
    : id === 'slideRight' ? { opacity: fade, transform: [{ translateX: ip([0, 1], [-28, 0]) }] }
    : id === 'zoomOut' ? { opacity: fade, transform: [{ scale: ip([0, 1], [2.2, 1]) }] }
    : { opacity: fade, transform: [{ rotate: ip([0, 1], ['-120deg', '0deg']) }, { scale: ip([0, 1], [0.4, 1]) }] }; // rotateIn
  return <Animated.Text style={[styles.word, style]}>{WORD}</Animated.Text>;
}

const styles = StyleSheet.create({
  wrap: { width: W, alignItems: 'center', gap: 4 },
  tile: { width: W, height: H, borderRadius: radius.sm, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 2, borderColor: 'transparent' },
  tileOn: { borderColor: colors.accent },
  word: { color: colors.text, fontSize: 18, fontWeight: '800' },
  letters: { flexDirection: 'row' },
  wipeBox: { width: W, height: H, alignItems: 'center', justifyContent: 'center' },
  cover: { position: 'absolute', left: 0, top: 0, width: W, height: H, backgroundColor: colors.surface3 },
  label: { color: colors.muted, fontSize: 11 },
  labelOn: { color: colors.accent, fontWeight: '700' },
});
