import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { GestureDetector, usePanGesture, usePinchGesture, useRotationGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useProject } from '@core/project/projectStore';
import type { TextItem } from '@core/project/types';
import { colors } from '@core/theme';
import { fontFamily } from '@shared/fonts/fonts';

const SIZE_MIN = 24;
const SIZE_MAX = 240;
const HANDLE = 30;

/**
 * Touch layer over the preview for text items. The text itself is drawn natively in the video
 * (same as export); here we only place invisible boxes on top of it:
 *  - tap a text visible at the playhead → select it; tap the selected text again → type
 *  - while typing, the words are drawn here live (the native copy is hidden meanwhile)
 *  - selected text: drag = move, pinch = resize, two-finger twist = rotate (saved on release)
 *  - corner handles: ✕ delete · ✎ edit style · ⧉ duplicate · ↻ drag to rotate + resize
 */
export default function TextOnPreview({ positionMs, selectedId, draft, onEdit }: { positionMs: number; selectedId: string | null; draft?: { id: string; text: string } | null; onEdit: () => void }) {
  const texts = useProject((s) => s.project.tracks.text);
  const [frame, setFrame] = useState({ w: 0, h: 0 });

  const shown = texts.filter((t) => !t.hidden && (t.id === selectedId || (positionMs >= t.startMs && positionMs <= t.endMs)));
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill} onLayout={(e) => setFrame({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {frame.w > 0 && shown.map((t) => <TextBox key={t.id} item={t} frameW={frame.w} frameH={frame.h} selected={t.id === selectedId} typed={draft?.id === t.id ? draft.text : undefined} onEdit={onEdit} />)}
    </View>
  );
}

function TextBox({ item, frameW, frameH, selected, typed, onEdit }: { item: TextItem; frameW: number; frameH: number; selected: boolean; typed?: string; onEdit: () => void }) {
  const { select, updateText, upsertText, deleteSelection } = useProject.getState();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [dragging, setDragging] = useState(false);

  // sizes in the JSON are px at a 1080 short side
  const k = Math.min(frameW, frameH) / 1080;
  const fontSize = Math.max(4, item.sizePx * k);
  const hasBox = !!item.style?.background;
  const cx = ((item.x + 1) / 2) * frameW;
  const cy = ((1 - item.y) / 2) * frameH;
  const baseRotation = item.rotation ?? 0;

  // live gesture values (relative to the saved item)
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const sc = useSharedValue(1);
  const rot = useSharedValue(0);
  const active = useSharedValue(0);
  // rotate handle: vector from the centre to the handle when the drag started
  const v0x = useSharedValue(1);
  const v0y = useSharedValue(1);

  const begin = () => setDragging(true);
  const commit = (dx: number, dy: number, s: number, r: number) => {
    setDragging(false);
    const rotation = Math.round(((((baseRotation + r) % 360) + 540) % 360) - 180);
    updateText(item.id, {
      x: Math.max(-1, Math.min(1, item.x + (dx / frameW) * 2)),
      y: Math.max(-1, Math.min(1, item.y - (dy / frameH) * 2)),
      sizePx: Math.round(Math.max(SIZE_MIN, Math.min(SIZE_MAX, item.sizePx * s))),
      rotation,
    });
    tx.value = 0;
    ty.value = 0;
    sc.value = 1;
    rot.value = 0;
  };

  const start = () => {
    'worklet';
    if (active.value === 0) scheduleOnRN(begin);
    active.value += 1;
  };
  const end = () => {
    'worklet';
    active.value = Math.max(0, active.value - 1);
    if (active.value === 0) scheduleOnRN(commit, tx.value, ty.value, sc.value, rot.value);
  };

  const pan = usePanGesture({
    enabled: selected,
    onActivate: start,
    onUpdate: (e) => {
      tx.value = e.translationX;
      ty.value = e.translationY;
    },
    onDeactivate: end,
  });
  const pinch = usePinchGesture({
    enabled: selected,
    onActivate: start,
    onUpdate: (e) => {
      sc.value = e.scale;
    },
    onDeactivate: end,
  });
  const twist = useRotationGesture({
    enabled: selected,
    onActivate: start,
    onUpdate: (e) => {
      rot.value = (e.rotation * 180) / Math.PI;
    },
    onDeactivate: end,
  });
  const tap = useTapGesture({
    onActivate: () => {
      if (selected) scheduleOnRN(onEdit);
      else scheduleOnRN(select, { kind: 'text', id: item.id });
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch, twist, tap);

  // One finger on the bottom-right handle: angle + distance from the centre = rotate + resize.
  const halfW = box.w / 2;
  const halfH = box.h / 2;
  const turn = usePanGesture({
    onActivate: () => {
      const a = (baseRotation * Math.PI) / 180;
      v0x.value = halfW * Math.cos(a) - halfH * Math.sin(a);
      v0y.value = halfW * Math.sin(a) + halfH * Math.cos(a);
      start();
    },
    onUpdate: (e) => {
      const vx = v0x.value + e.translationX;
      const vy = v0y.value + e.translationY;
      const len0 = Math.max(1, Math.hypot(v0x.value, v0y.value));
      sc.value = Math.max(0.2, Math.hypot(vx, vy) / len0);
      rot.value = ((Math.atan2(vy, vx) - Math.atan2(v0y.value, v0x.value)) * 180) / Math.PI;
    },
    onDeactivate: end,
  });

  const live = useAnimatedStyle(() => ({
    transform: [
      { translateX: tx.value },
      { translateY: ty.value },
      { rotate: `${baseRotation + rot.value}deg` },
      { scale: sc.value },
    ],
  }));

  const duplicate = () => {
    upsertText({ ...item, id: undefined, x: Math.min(1, item.x + 0.08), y: Math.max(-1, item.y - 0.08) });
    const list = useProject.getState().project.tracks.text;
    select({ kind: 'text', id: list[list.length - 1].id });
  };

  return (
    <Animated.View
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={[styles.wrap, { left: cx - box.w / 2, top: cy - box.h / 2, opacity: box.w ? 1 : 0 }, live]}>
      <GestureDetector gesture={gesture}>
        <View style={[styles.box, hasBox && { paddingHorizontal: fontSize * 0.4, paddingVertical: fontSize * 0.2 }, hasBox && typed !== undefined && { backgroundColor: item.style!.background!.color }, selected && styles.selected]}>
          {/* Invisible copy that gives the box the text's size; shown as a live "ghost" while dragging,
              because the video preview only redraws the text when the gesture ends. */}
          <Text
            style={{
              fontSize,
              fontFamily: fontFamily(item.style?.font),
            letterSpacing: (item.style?.letterSpacing ?? 0) * fontSize,
              textAlign: item.style?.align ?? 'center',
              color: dragging || typed !== undefined ? item.color : 'transparent',
            }}>
            {typed ?? item.text}
          </Text>
        </View>
      </GestureDetector>
      {selected && !dragging && (
        <>
          <Handle style={styles.tl} icon="close" onPress={deleteSelection} />
          <Handle style={styles.tr} icon="pencil-outline" onPress={onEdit} />
          <Handle style={styles.bl} icon="content-copy" onPress={duplicate} />
          <GestureDetector gesture={turn}>
            <View style={[styles.handle, styles.br]}>
              <Icon name="rotate-right" size={17} color={colors.text} />
            </View>
          </GestureDetector>
        </>
      )}
    </Animated.View>
  );
}

function Handle({ style, icon, onPress }: { style: object; icon: string; onPress: () => void }) {
  return (
    <Pressable style={[styles.handle, style]} onPress={onPress} hitSlop={6}>
      <Icon name={icon} size={17} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // The wrapper is padded by half a handle so the corner handles stay inside its bounds
  // (Android does not deliver touches outside a parent view).
  wrap: { position: 'absolute', padding: HANDLE / 2 },
  box: { padding: 4 },
  selected: { borderWidth: 1.5, borderColor: colors.text, borderRadius: 2 },
  handle: { position: 'absolute', width: HANDLE, height: HANDLE, borderRadius: HANDLE / 2, backgroundColor: 'rgba(20,22,26,0.92)', alignItems: 'center', justifyContent: 'center' },
  tl: { left: 0, top: 0 },
  tr: { right: 0, top: 0 },
  bl: { left: 0, bottom: 0 },
  br: { right: 0, bottom: 0 },
});
