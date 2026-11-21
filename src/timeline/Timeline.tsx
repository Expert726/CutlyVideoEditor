import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useProject } from '../store/projectStore';
import { clipOffsets } from '../store/projectEdits';
import { clipLengthMs, projectLengthMs } from '../types/project';
import { colors } from '../theme';
import ClipBlock from './ClipBlock';
import LaneBlock from './LaneBlock';
import Ruler from './Ruler';
import { useThumbnails } from './useThumbnails';
import { CLIP_H, LANE_H, RULER_H, ZOOM_DEFAULT, ZOOM_MAX, ZOOM_MIN, clamp } from './timelineMath';

const SEEK_THROTTLE_MS = 40;
const GAP = 6;

interface Props {
  /** Preview position: the timeline follows it while not being dragged. */
  positionMs: number;
  onSeek: (ms: number) => void;
  onScrubStart: () => void;
  onScrubEnd: (ms: number) => void;
  /** A trim / timing drag started or ended (the editor freezes the preview meanwhile). */
  onEditStart: () => void;
  onEditEnd: () => void;
  /** Empty-lane buttons and the left column (Mute clip / Cover). */
  onAddText: () => void;
  onAddAudio: () => void;
  onMute: () => void;
  isMuted: boolean;
  onCover: () => void;
}

/**
 * The timeline: the playhead is fixed in the centre and the tracks scroll under it.
 * It only edits the project through the zustand store.
 */
export default function Timeline({ positionMs, onSeek, onScrubStart, onScrubEnd, onEditStart, onEditEnd, onAddText, onAddAudio, onMute, isMuted, onCover }: Props) {
  const project = useProject((s) => s.project);
  const selection = useProject((s) => s.selection);
  const { select, checkpoint, trimClip, setTextTiming, setStickerTiming, moveClip } = useProject.getState();

  const clips = project.tracks.video;
  const hasStickers = project.tracks.stickers.length > 0;
  const first = clips[0];
  const firstThumbs = useThumbnails(first?.uri ?? '', first?.kind ?? 'video', first?.sourceDurationMs ?? 0);
  const coverThumb = first ? (first.kind === 'image' ? first.uri : firstThumbs[0]) : undefined;
  const offsets = useMemo(() => clipOffsets(clips), [clips]);
  const totalMs = projectLengthMs(project);

  const [width, setWidth] = useState(0);
  const pxPerMs = useSharedValue(ZOOM_DEFAULT);
  const timeMs = useSharedValue(0); // time under the playhead
  const total = useSharedValue(totalMs);
  const scrolling = useSharedValue(false);
  const startTime = useSharedValue(0);
  const startZoom = useSharedValue(ZOOM_DEFAULT);

  useEffect(() => {
    total.value = totalMs;
    if (timeMs.value > totalMs) timeMs.value = totalMs;
  }, [totalMs, total, timeMs]);

  // Follow the preview (onPosition ~ every 100 ms) smoothly, unless the user is scrolling.
  useEffect(() => {
    if (!scrolling.value) timeMs.value = withTiming(positionMs, { duration: 120, easing: Easing.linear });
  }, [positionMs, scrolling, timeMs]);

  // ---- scroll = seek, pinch = zoom ----
  const lastSeek = useRef(0);
  const seekThrottled = useCallback(
    (ms: number) => {
      const now = Date.now();
      if (now - lastSeek.current >= SEEK_THROTTLE_MS) {
        lastSeek.current = now;
        onSeek(ms);
      }
    },
    [onSeek],
  );

  const scroll = usePanGesture({
    activeOffsetX: [-8, 8],
    onActivate: () => {
      scrolling.value = true;
      startTime.value = timeMs.value;
      scheduleOnRN(onScrubStart);
    },
    onUpdate: (e) => {
      const t = clamp(startTime.value - e.translationX / pxPerMs.value, 0, total.value);
      timeMs.value = t;
      scheduleOnRN(seekThrottled, t);
    },
    onDeactivate: () => {
      scrolling.value = false;
      scheduleOnRN(onScrubEnd, timeMs.value);
    },
  });
  const pinch = usePinchGesture({
    onActivate: () => {
      startZoom.value = pxPerMs.value;
    },
    onUpdate: (e) => {
      pxPerMs.value = clamp(startZoom.value * e.scale, ZOOM_MIN, ZOOM_MAX);
    },
  });
  const gesture = useSimultaneousGestures(scroll, pinch);

  const contentStyle = useAnimatedStyle(() => ({
    width: LEFT_W + total.value * pxPerMs.value + 1,
    transform: [{ translateX: width / 2 - LEFT_W - timeMs.value * pxPerMs.value }],
  }));

  // ---- edits (all through the store) ----
  const toggle = (kind: 'clip' | 'text' | 'sticker' | 'audio') => (id: string) => {
    const cur = useProject.getState().selection;
    select(cur?.kind === kind && cur.id === id ? null : { kind, id });
  };
  const editStart = () => {
    checkpoint(); // the whole drag = one undo step
    onEditStart();
  };
  const onReorder = (from: number, dropMs: number) => {
    const list = useProject.getState().project.tracks.video;
    const offs = clipOffsets(list);
    let to = 0;
    list.forEach((c, i) => {
      if (i !== from && offs[i] + clipLengthMs(c) / 2 < dropMs) to++;
    });
    moveClip(from, to);
  };

  return (
    <GestureDetector gesture={gesture}>
      <View style={[styles.root, { height: hasStickers ? HEIGHT_STICKERS : HEIGHT }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Animated.View style={[styles.content, contentStyle]}>
          {/* Left column: sits just before 0:00 and scrolls with the tracks, like CapCut. */}
          <View pointerEvents="box-none" style={styles.left}>
            <View style={[styles.leftRow, { top: RULER_H + GAP, height: CLIP_H }]}>
              <Pressable style={styles.mute} onPress={onMute} hitSlop={4}>
                <Icon name={isMuted ? 'volume-off' : 'volume-high'} size={22} color={isMuted ? colors.accent : colors.text} />
                <Text style={[styles.leftTxt, isMuted && styles.muteOn]}>{isMuted ? 'Unmute\nclip' : 'Mute\nclip'}</Text>
              </Pressable>
              <Pressable style={styles.cover} onPress={onCover}>
                {coverThumb ? <Image source={{ uri: coverThumb }} style={StyleSheet.absoluteFill} /> : null}
                <View style={styles.coverShade} />
                <Icon name="pencil-outline" size={18} color={colors.text} />
                <Text style={styles.coverTxt}>Cover</Text>
              </Pressable>
            </View>
            <View style={[styles.laneIcon, { top: AUDIO_TOP }]}><Icon name="music-note-outline" size={18} color={colors.muted} /></View>
            <View style={[styles.laneIcon, { top: TEXT_TOP }]}><Icon name="format-text" size={18} color={colors.muted} /></View>
            {hasStickers && <View style={[styles.laneIcon, { top: STICKER_TOP }]}><Icon name="sticker-emoji" size={18} color={colors.muted} /></View>}
          </View>
          <View style={styles.tracks}>
          <Ruler pxPerMs={pxPerMs} totalMs={totalMs} />

          <View style={styles.clipLane}>
            {clips.map((c, i) => (
              <ClipBlock
                key={c.id}
                clip={c}
                index={i}
                offsetMs={offsets[i]}
                selected={selection?.kind === 'clip' && selection.id === c.id}
                pxPerMs={pxPerMs}
                onSelect={toggle('clip')}
                onGestureStart={editStart}
                onTrim={(id, s, e) => trimClip(id, s, e, false)}
                onGestureEnd={onEditEnd}
                onReorder={onReorder}
              />
            ))}
          </View>

          <View style={styles.lane}>
            {project.tracks.audio.length === 0 && <AddLane label="Add audio" widthMs={totalMs} pxPerMs={pxPerMs} onPress={onAddAudio} />}
            {project.tracks.audio.map((a) => (
              <LaneBlock
                key={a.id}
                id={a.id}
                label="♪ Music"
                startMs={a.startMs}
                endMs={Math.max(a.startMs + 500, totalMs)}
                color={colors.audioTrack}
                selected={selection?.kind === 'audio' && selection.id === a.id}
                pxPerMs={pxPerMs}
                onSelect={toggle('audio')}
              />
            ))}
          </View>
          <View style={styles.lane}>
            {project.tracks.text.length === 0 && <AddLane label="Add text" widthMs={totalMs} pxPerMs={pxPerMs} onPress={onAddText} />}
            {project.tracks.text.map((t) => (
              <LaneBlock
                key={t.id}
                id={t.id}
                label={t.text}
                startMs={t.startMs}
                endMs={t.endMs}
                color={colors.textTrack}
                selected={selection?.kind === 'text' && selection.id === t.id}
                pxPerMs={pxPerMs}
                onSelect={toggle('text')}
                onTiming={(id, s, e) => setTextTiming(id, s, e, false)}
                onGestureStart={editStart}
                onGestureEnd={onEditEnd}
              />
            ))}
          </View>

          {hasStickers && (
          <View style={styles.lane}>
            {project.tracks.stickers.map((s) => (
              <LaneBlock
                key={s.id} id={s.id} label="Sticker" startMs={s.startMs} endMs={s.endMs} color={colors.stickerTrack}
                selected={selection?.kind === 'sticker' && selection.id === s.id} pxPerMs={pxPerMs}
                onSelect={toggle('sticker')} onTiming={(id, start, end) => setStickerTiming(id, start, end, false)}
                onGestureStart={editStart} onGestureEnd={onEditEnd}
              />
            ))}
          </View>

          )}
          </View>
        </Animated.View>

        <View pointerEvents="none" style={[styles.playhead, { left: width / 2 - 1 }]}>
          <View style={styles.playheadKnob} />
        </View>
      </View>
    </GestureDetector>
  );
}

const AUDIO_TOP = RULER_H + CLIP_H + GAP * 2;
const TEXT_TOP = AUDIO_TOP + LANE_H + GAP;
const STICKER_TOP = TEXT_TOP + LANE_H + GAP;
const HEIGHT = TEXT_TOP + LANE_H + GAP * 2;
const HEIGHT_STICKERS = STICKER_TOP + LANE_H + GAP * 2;
export const TIMELINE_HEIGHT = HEIGHT;
const LEFT_W = 132;

/** "+ Add text" style placeholder bar on an empty lane, as long as the video. */
function AddLane({ label, widthMs, pxPerMs, onPress }: { label: string; widthMs: number; pxPerMs: { value: number }; onPress: () => void }) {
  const style = useAnimatedStyle(() => ({ width: Math.max(120, widthMs * pxPerMs.value) }));
  return (
    <Animated.View style={[styles.addLane, style]}>
      <Pressable style={styles.addLaneHit} onPress={onPress}>
        <Icon name="plus" size={18} color={colors.muted} />
        <Text style={styles.addLaneTxt}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden', backgroundColor: colors.bg },
  content: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  clipLane: { height: CLIP_H, marginTop: GAP },
  lane: { height: LANE_H, marginTop: GAP },
  addLane: { height: LANE_H, borderRadius: 4, backgroundColor: colors.surface },
  addLaneHit: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12 },
  addLaneTxt: { color: colors.muted, fontSize: 14 },
  left: { position: 'absolute', left: 0, top: 0, bottom: 0, width: LEFT_W },
  tracks: { position: 'absolute', left: LEFT_W, top: 0, bottom: 0, right: 0 },
  leftRow: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 10, paddingRight: 8 },
  mute: { alignItems: 'center', gap: 2 },
  leftTxt: { color: colors.text, fontSize: 10, textAlign: 'center' },
  muteOn: { color: colors.accent },
  cover: { width: CLIP_H + 6, height: CLIP_H, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center' },
  coverShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.45)' },
  coverTxt: { color: colors.text, fontSize: 11 },
  laneIcon: { position: 'absolute', right: 8, width: LANE_H + 6, height: LANE_H, borderRadius: 6, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  playhead: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: colors.text, zIndex: 20 },
  playheadKnob: { position: 'absolute', top: 0, left: -4, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.text },
});
