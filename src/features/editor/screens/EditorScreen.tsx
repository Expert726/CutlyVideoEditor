import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Pressable, StyleSheet, Text, ToastAndroid, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { GestureDetector, usePanGesture, usePinchGesture, useRotationGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSharedValue } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@core/navigation/routes';
import { useProject } from '@core/project/projectStore';
import { clipLengthMs, exportHeightLabel, projectLengthMs, type Clip, type ClipTransform, type OverlayItem, type Project, type Ratio, type StickerItem } from '@core/project/types';
import { clipOffsets } from '@core/project/projectEdits';
import CutlyPreview, { type PreviewHandle, type PreviewStatus } from '@core/engine/CutlyPreview';
import Timeline from '../timeline/Timeline';
import BackgroundSheet from '../tools/BackgroundSheet';
import TextSheet from '../tools/TextSheet';
import TextOnPreview from '../tools/TextOnPreview';
import VolumeSheet from '../tools/VolumeSheet';
import MusicSheet from '@shared/content/MusicSheet';
import SaveTemplateSheet from '../tools/SaveTemplateSheet';
import { useDesigner } from '@core/settings/designerMode';
import MissingMediaSheet from '../tools/MissingMediaSheet';
import { useMissingMedia } from '../store/missingMedia';
import AnimationSheet from '../tools/AnimationSheet';
import { AudioEffectSheet, AudioItemSheet, MotionBlurSheet, OpacitySheet, OverlaySheet, ReverseProgress } from '../tools/ClipToolSheets';
import { cancelReverse, checkMedia, grabFrame, pickAudio, reverseClip } from '@core/engine/VideoEngine';
import FilterSheet from '../tools/FilterSheet';
import ResizeSheet from '../tools/ResizeSheet';
import MaskSheet from '../tools/MaskSheet';
import StickerSheet from '../tools/StickerSheet';
import { ToolBar, type ToolItem } from '@shared/ui/sheet';
import { DurationSheet, ExportSettings, RatioSheet, SpeedSheet } from '../tools/sheets';
import { pickMedia } from '@shared/media/pickMedia';
import { useAutoSave } from '@core/project/useAutoSave';
import { showAlert } from '@shared/ui/AppAlert';
// import { requireOnline } from '@shared/net/online'; // used again when AI tools return
import { colors, radius } from '@core/theme';

/** 3200 -> "00:03" */
const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const RATIO: Record<Exclude<Ratio, 'original'>, number> = { '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5, '16:9': 16 / 9, '3:4': 3 / 4 };

/**
 * Zoom required to cover the canvas after the clip's Fit presentation.
 *
 * A 90° turn swaps the fitted width and height.  The old calculation only
 * considered the source/canvas aspects, so Fill was wrong after Rotate.
 */
export function fillScale(sourceAspect: number | undefined, canvasAspect: number, rotation: ClipTransform['rotation'] = 0): number {
  if (!sourceAspect || sourceAspect <= 0 || !Number.isFinite(sourceAspect) || canvasAspect <= 0) return 1;

  // Work in a canvas whose height is 1 and width is canvasAspect.
  const fitWidth = sourceAspect > canvasAspect ? canvasAspect : sourceAspect;
  const fitHeight = sourceAspect > canvasAspect ? canvasAspect / sourceAspect : 1;
  const turned = rotation === 90 || rotation === 270;
  const width = turned ? fitHeight : fitWidth;
  const height = turned ? fitWidth : fitHeight;
  return Math.max(canvasAspect / width, 1 / height);
}

type Menu = 'main' | 'background' | 'transform' | 'audio' | 'beats';
type Panel = null | 'saveTemplate' | 'music' | 'overlayVolume' | 'overlayOpacity' | 'opacity' | 'motionBlur' | 'audioFx' | 'audioVolume' | 'audioFade' | 'volume' | 'animation' | 'effects' | 'transform' | 'adjust' | 'mask' | 'stickers' | 'ratio' | 'bgColor' | 'bgImage' | 'bgBlur' | 'speed' | 'duration' | 'textStyle' | 'export';

// Editor (UI canvas "3 · Editor"): top bar, preview, transport, timeline, bottom tool bar.
// The tool bar changes with the selection (clip / text / sticker); sheets replace it while open.
export default function EditorScreen() {
  useAutoSave(); // drafts: every edit is saved (src/drafts)
  const designer = useDesigner((st) => st.enabled);
  // ---- missing media: checked when a project opens (deleted / moved files) ----
  const missing = useMissingMedia((st) => st.uris);
  const [missingDismissed, setMissingDismissed] = useState(false);
  const projectId = useProject((st) => st.project.id);
  useEffect(() => {
    const p = useProject.getState().project;
    const uris = [
      ...p.tracks.video.map((c) => c.uri),
      ...p.tracks.audio.map((a) => a.uri),
      ...(p.tracks.overlays ?? []).map((o) => o.uri),
    ].filter((u) => !u.startsWith('asset:'));
    setMissingDismissed(false);
    useMissingMedia.getState().set([]);
    if (uris.length) checkMedia([...new Set(uris)]).then((m) => useMissingMedia.getState().set(m)).catch(() => {});
  }, [projectId]);
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const focused = useIsFocused();
  const project = useProject((s) => s.project);
  const selection = useProject((s) => s.selection);
  const canUndo = useProject((s) => s.past.length > 0);
  const canRedo = useProject((s) => s.future.length > 0);
  const { undo, redo, splitAt, deleteSelection, upsertSticker, select, setClipTransform, checkpoint, addClips } = useProject.getState();
  const total = projectLengthMs(project);

  const preview = useRef<PreviewHandle>(null);
  const [status, setStatus] = useState<PreviewStatus>({ positionMs: 0, durationMs: total, playing: false });
  const lastPos = useRef(0);

  // While a trim / timing handle is dragged the preview keeps the project from the drag start,
  // so it is rebuilt once at the end instead of on every finger move.
  const [frozen, setFrozen] = useState<Project | null>(null);
  // Typing a text: the words are drawn live over the video by TextOnPreview, so the native copy
  // is hidden until the typing ends (one preview rebuild at the start and one at the end, not per key).
  const [draft, setDraft] = useState<{ id: string; text: string } | null>(null);
  const draftId = draft?.id;
  const previewProject = useMemo(() => {
    const base = frozen ?? project;
    if (!draftId) return base;
    return { ...base, tracks: { ...base.tracks, text: base.tracks.text.map((t) => (t.id === draftId ? { ...t, hidden: true } : t)) } };
  }, [frozen, project, draftId]);

  // The preview is unmounted while another screen (Export) is on top: that releases the player,
  // so the export gets all of the phone's video decoders. Coming back restores the position.
  useEffect(() => {
    if (focused && lastPos.current > 0) preview.current?.seekTo(lastPos.current);
  }, [focused]);

  const onStatus = useCallback((s: PreviewStatus) => {
    lastPos.current = s.positionMs;
    setStatus(s);
  }, []);

  // ---- timeline <-> preview ----
  const onScrubStart = useCallback(() => {
    preview.current?.pause();
    preview.current?.setScrubbing(true);
  }, []);
  const onSeek = useCallback((ms: number) => preview.current?.seekTo(ms), []);
  const onScrubEnd = useCallback((ms: number) => {
    preview.current?.seekTo(ms);
    preview.current?.setScrubbing(false);
  }, []);
  const onEditStart = useCallback(() => {
    preview.current?.pause();
    setFrozen(useProject.getState().project);
  }, []);
  const onEditEnd = useCallback(() => setFrozen(null), []);

  // ---- what is selected / targeted ----
  const hasClips = project.tracks.video.length > 0;
  const selectedClip = selection?.kind === 'clip' ? project.tracks.video.find((c) => c.id === selection.id) : undefined;
  const selectedText = selection?.kind === 'text' ? project.tracks.text.find((t) => t.id === selection.id) : undefined;
  const selectedOverlay = selection?.kind === 'overlay' ? project.tracks.overlays?.find((o) => o.id === selection.id) : undefined;
  const selectedAudio = selection?.kind === 'audio' ? project.tracks.audio.find((a) => a.id === selection.id) : undefined;
  const selectedSticker = selection?.kind === 'sticker' ? project.tracks.stickers.find((s) => s.id === selection.id) : undefined;
  // Tools like Background work on the selected clip, else on the clip under the playhead.
  const clipAtPlayhead = useMemo(() => {
    const clips = project.tracks.video;
    const offs = clipOffsets(clips);
    const i = clips.findIndex((c, k) => status.positionMs < offs[k] + clipLengthMs(c));
    return clips[i < 0 ? clips.length - 1 : i];
  }, [project.tracks.video, status.positionMs]);
  const targetClip = selectedClip ?? clipAtPlayhead;
  const firstAspect = project.tracks.video[0]?.sourceAspectRatio ?? 9 / 16;
  const canvasAspect = project.ratio === 'original' ? firstAspect : RATIO[project.ratio];

  // ---- menus + sheets ----
  const [menu, setMenu] = useState<Menu>('main');
  const [panel, setPanel] = useState<Panel>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [reversing, setReversing] = useState<number | null>(null); // Reverse progress 0..100
  // Keyboard up (typing text): hide transport + timeline so the preview keeps its room.
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  // Text tool open (font / colour / style / animate): the timeline isn't needed, the preview gets its room.
  const hideTimeline = keyboard || panel === 'textStyle';
  const [typeNow, setTypeNow] = useState(false); // open the text sheet with the keyboard
  const [stage, setStage] = useState({ w: 0, h: 0 });
  // Largest canvas-shaped box that fits the stage.
  const box = stage.w / stage.h > canvasAspect ? { width: stage.h * canvasAspect, height: stage.h } : { width: stage.w, height: stage.w / canvasAspect };
  // A paused player doesn't redraw when its view is resized (sheet opened / closed): seek in place
  // so the frame is drawn again at the new size.
  useEffect(() => {
    const t = setTimeout(() => preview.current?.seekTo(lastPos.current), 60);
    return () => clearTimeout(t);
  }, [box.width, box.height]);
  // A new selection closes whatever sheet was open (except text style for the same text).
  const selKey = selection ? `${selection.kind}:${selection.id}` : '';
  useEffect(() => {
    // Adding a text selects it: keep its text sheet open.
    setPanel((p) => (p === 'export' || p === 'ratio' || (p === 'textStyle' && selKey.startsWith('text:')) || (p !== null && ['effects', 'adjust', 'mask', 'transform'].includes(p) && selKey.startsWith('clip:')) ? p : null));
    setMenu('main');
  }, [selKey]);
  const open = (p: Panel) => {
    preview.current?.pause();
    setPanel(p);
  };
  const openForPlayhead = (p: Extract<Panel, 'effects' | 'adjust' | 'mask' | 'transform'>) => {
    if (!clipAtPlayhead) return;
    select({ kind: 'clip', id: clipAtPlayhead.id });
    open(p);
  };

  const fit = (c: Clip) => setClipTransform(c.id, { scale: 1, x: 0, y: 0 });
  const fill = (c: Clip) => {
    setClipTransform(c.id, {
      scale: fillScale(c.sourceAspectRatio, canvasAspect, c.transform?.rotation),
      x: 0,
      y: 0,
    });
  };
  const rotate = (c: Clip) => setClipTransform(c.id, { rotation: ((c.transform?.rotation ?? 0) + 90) % 360 });
  const mirror = (c: Clip) => setClipTransform(c.id, { flipX: !c.transform?.flipX });
  const addText = () => {
    preview.current?.pause();
    setTypeNow(true);
    setPanel('textStyle');
    useProject.getState().addText(status.positionMs);
  };
  const editText = () => {
    setTypeNow(true);
    open('textStyle');
  };
  const addSticker = () => {
    const startMs = Math.min(status.positionMs, Math.max(0, total - 500));
    upsertSticker({ src: 'asset:///stickers/emoji/sparkle-star.png', startMs, endMs: Math.min(total, startMs + 3000), x: 0, y: 0, scale: 0.3, rotation: 0, opacity: 1 });
  };
  const addEmojiSticker = (text: string) => {
    const startMs = Math.min(status.positionMs, Math.max(0, total - 500));
    useProject.getState().upsertText({
      text, startMs, endMs: Math.min(total, startMs + 3000), x: 0, y: 0, sizePx: 150, color: '#FFFFFF', rotation: 0,
      style: { font: 'default', align: 'center', stroke: null, background: null, shadow: { color: '#000000', blurPx: 4, dx: 0, dy: 2 } },
    });
  };
  const toast = (m: string) => ToastAndroid.show(m, ToastAndroid.SHORT);
  // ---- audio ----
  const addMusic = async () => {
    preview.current?.pause();
    try {
      const a = await pickAudio();
      if (!a) return;
      const startMs = Math.min(Math.round(status.positionMs), Math.max(0, total - 500));
      useProject.getState().addAudio({ uri: a.uri, name: a.name, startMs, volume: 1, sourceStartMs: 0, sourceEndMs: Math.min(a.durationMs, total - startMs) });
    } catch (e: any) {
      toast(e?.message ?? "Couldn't add that audio");
    }
  };
  const extract = (c: Clip) => {
    if (c.audioDetached) return toast('This clip\'s audio is already separate');
    if ((c.speed ?? 1) !== 1) return toast('Set speed to 1× before extracting audio');
    useProject.getState().extractAudio(c.id);
  };
  // ---- freeze / reverse ----
  const sourceMsAt = (c: Clip) => {
    const idx = project.tracks.video.findIndex((x) => x.id === c.id);
    const local = Math.min(Math.max(0, status.positionMs - clipOffsets(project.tracks.video)[idx]), clipLengthMs(c));
    return Math.round(c.startMs + local * (c.speed ?? 1));
  };
  const freeze = async (c: Clip) => {
    preview.current?.pause();
    try {
      const f = await grabFrame(c.uri, sourceMsAt(c));
      useProject.getState().freezeFrame(c.id, status.positionMs, f.uri, f.aspect);
    } catch (e: any) {
      toast(e?.message ?? "Couldn't grab that frame");
    }
  };
  const reverse = async (c: Clip) => {
    preview.current?.pause();
    setReversing(0);
    try {
      const r = await reverseClip(c.uri, c.startMs, c.endMs, setReversing);
      useProject.getState().replaceClip(c.id, { kind: 'video', uri: r.uri, startMs: 0, endMs: r.durationMs, sourceDurationMs: r.durationMs, sourceAspectRatio: r.aspect });
    } catch (e: any) {
      if (e?.code !== 'CANCELLED') toast(e?.message ?? "Couldn't reverse this clip");
    } finally {
      setReversing(null);
    }
  };

  const addOverlay = async () => {
    preview.current?.pause();
    const [m] = await pickMedia();
    if (!m) return;
    const startMs = Math.min(status.positionMs, Math.max(0, total - 500));
    if (m.kind === 'image') {
      // Photo overlay = a bitmap layer (sticker), dragged / pinched / rotated on the preview.
      upsertSticker({ src: m.uri, startMs, endMs: Math.min(total, startMs + 3000), x: 0, y: 0, scale: 0.65, rotation: 0, opacity: 1 });
      return;
    }
    // Video overlay = picture-in-picture layer, half the frame wide, centred, from the playhead.
    const len = Math.min(m.sourceDurationMs || m.endMs, total - startMs);
    if (len < 300) return toast('Move the playhead earlier to add a video overlay');
    useProject.getState().addOverlayVideo({
      kind: 'video', uri: m.uri, startMs, sourceStartMs: 0, sourceEndMs: len, sourceDurationMs: m.sourceDurationMs,
      sourceAspectRatio: m.sourceAspectRatio, x: 0, y: 0, scale: 0.5,
    });
  };

  const addMedia = async () => {
    preview.current?.pause();
    const clips = await pickMedia();
    if (clips.length) addClips(clips);
  };
  const split = () => splitAt(status.positionMs);

  let toolbar: { items: ToolItem[]; onBack?: () => void };
  if (menu === 'background') {
    toolbar = {
      onBack: () => setMenu('main'),
      items: [
        { key: 'color', label: 'Colour', icon: 'color-fill-outline', onPress: () => open('bgColor'), active: targetClip?.background?.type === 'color' },
        { key: 'image', label: 'Image', icon: 'image-outline', onPress: () => open('bgImage'), active: targetClip?.background?.type === 'image' },
        { key: 'blur', label: 'Blur', icon: 'water-outline', onPress: () => open('bgBlur'), active: targetClip?.background?.type === 'blur' },
      ],
    };
  } else if (menu === 'beats') {
    const beats = project.beats ?? [];
    const onBeat = beats.some((b) => Math.abs(b - status.positionMs) <= 150);
    toolbar = {
      onBack: () => setMenu('main'),
      items: [
        { key: 'beat', label: onBeat ? 'Remove beat' : 'Add beat', icon: onBeat ? 'remove-circle-outline' : 'add-circle-outline', onPress: () => useProject.getState().toggleBeat(status.positionMs) },
        { key: 'clear', label: 'Clear beats', icon: 'trash-bin-outline', disabled: beats.length === 0, onPress: () => useProject.getState().clearBeats() },
      ],
    };
  } else if (menu === 'audio' && !selection) {
    toolbar = {
      onBack: () => setMenu('main'),
      items: [
        { key: 'music', label: 'Add audio', icon: 'musical-notes-outline', onPress: () => open('music') },
        { key: 'extract', label: 'Extract audio', icon: 'git-commit-outline', disabled: !clipAtPlayhead || clipAtPlayhead.kind !== 'video', onPress: () => clipAtPlayhead && extract(clipAtPlayhead) },
        { key: 'beats', label: 'Beats', icon: 'flag-outline', disabled: !hasClips, onPress: () => setMenu('beats') },
      ],
    };
  } else if (selectedAudio) {
    toolbar = {
      onBack: () => select(null),
      items: [
        { key: 'volume', label: 'Volume', icon: 'volume-medium-outline', onPress: () => open('audioVolume'), active: selectedAudio.volume !== 1 },
        { key: 'fade', label: 'Fade', icon: 'trending-up-outline', onPress: () => open('audioFade'), active: !!(selectedAudio.fadeInMs || selectedAudio.fadeOutMs) },
        { key: 'delete', label: 'Delete', icon: 'trash-outline', danger: true, onPress: deleteSelection },
      ],
    };
  } else if (menu === 'transform' && selectedClip) {
    toolbar = {
      onBack: () => setMenu('main'),
      items: [
        { key: 'rotate', label: 'Rotate', icon: 'refresh-outline', onPress: () => rotate(selectedClip) },
        { key: 'mirror', label: 'Mirror', icon: 'flip-horizontal', onPress: () => mirror(selectedClip), active: !!selectedClip.transform?.flipX },
        { key: 'advanced', label: 'Advanced', icon: 'tune-variant', onPress: () => open('transform') },
      ],
    };
  } else if (selectedClip) {
    const isPhoto = selectedClip.kind === 'image';
    // AI tools are hidden for now; to bring one back, restore this helper and its line below.
    // const soon = (what: string) => () => ToastAndroid.show(`${what}: coming soon`, ToastAndroid.SHORT);
    // const ai = (key: string, label: string, icon: string): ToolItem => ({ key, label, icon, badge: 'AI', onPress: () => requireOnline(label, soon(label)) });
    const replace = async () => {
      preview.current?.pause();
      const [media] = await pickMedia();
      if (media) useProject.getState().replaceClip(selectedClip.id, media);
    };
    const all: (ToolItem | false)[] = [
      { key: 'split', label: 'Split', icon: 'cut-outline', onPress: split },
      !isPhoto && { key: 'volume', label: 'Volume', icon: 'volume-medium-outline', onPress: () => open('volume'), active: (selectedClip.volume ?? 1) !== 1 },
      { key: 'animations', label: 'Animations', icon: 'play-circle-outline', onPress: () => open('animation'), active: !!selectedClip.animation },
      { key: 'effects', label: 'Effects', icon: 'sparkles-outline', onPress: () => open('effects'), active: !!selectedClip.effect },
      { key: 'delete', label: 'Delete', icon: 'trash-outline', danger: true, onPress: () => showAlert('Delete clip?', 'You can bring it back with Undo.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: deleteSelection }]) },
      isPhoto
        ? { key: 'duration', label: 'Duration', icon: 'timer-outline', onPress: () => open('duration') }
        : { key: 'speed', label: 'Speed', icon: 'speedometer-outline', onPress: () => open('speed'), active: (selectedClip.speed ?? 1) !== 1 },
      { key: 'beats', label: 'Beats', icon: 'flag-outline', onPress: () => setMenu('beats'), active: !!project.beats?.length },
      // AI (online), hidden for now: ai('aivideo', 'AI video', 'videocam-outline'),
      { key: 'crop', label: 'Crop', icon: 'crop-outline', onPress: () => open('transform') },
      { key: 'duplicate', label: 'Duplicate', icon: 'copy-outline', onPress: () => useProject.getState().duplicateClip(selectedClip.id) },
      { key: 'replace', label: 'Replace', icon: 'repeat-outline', onPress: replace },
      { key: 'overlay', label: 'Overlay', icon: 'layers-outline', onPress: addOverlay },
      { key: 'adjust', label: 'Adjust', icon: 'options-outline', onPress: () => open('adjust'), active: !!selectedClip.adjust },
      { key: 'filters', label: 'Filters', icon: 'color-filter-outline', onPress: () => open('effects'), active: !!selectedClip.effect },
      { key: 'retouch', label: 'Retouch', icon: 'person-outline', onPress: () => open('adjust') },
      // AI (online), hidden for now: ai('quality', 'Video quality', 'tv-outline'),
      // AI (online), hidden for now: ai('removebg', 'Remove BG', 'person-remove-outline'),
      // AI (online), hidden for now: ai('airemove', 'AI remove', 'brush-outline'),
      // AI (online), hidden for now: ai('aiexpand', 'AI expand', 'expand-outline'),
      // AI (online), hidden for now: ai('airemix', 'AI remix', 'color-wand-outline'),
      // AI (online), hidden for now: ai('aiextend', 'AI extend', 'arrow-forward-circle-outline'),
      // AI (online), hidden for now: ai('eye', 'Eye contact', 'eye-outline'),
      // AI (online), hidden for now: ai('relight', 'Relight', 'bulb-outline'),
      { key: 'opacity', label: 'Opacity', icon: 'water-outline', onPress: () => open('opacity'), active: (selectedClip.opacity ?? 1) < 1 },
      { key: 'motionblur', label: 'Motion blur', icon: 'walk-outline', onPress: () => open('motionBlur'), active: !!selectedClip.motionBlur },
      // AI (online), hidden for now: ai('lipsync', 'Lip sync', 'happy-outline'),
      { key: 'transform', label: 'Transform', icon: 'crop-outline', onPress: () => setMenu('transform'), active: !!selectedClip.transform && (selectedClip.transform.rotation !== 0 || selectedClip.transform.scale !== 1 || selectedClip.transform.x !== 0 || selectedClip.transform.y !== 0 || !!selectedClip.transform.flipX) },
      { key: 'bg', label: 'Background', icon: 'grid-outline', onPress: () => setMenu('background'), active: !!selectedClip.background },
      // AI (online), hidden for now: ai('reframe', 'Auto reframe', 'scan-outline'),
      // Needs motion analysis, hidden for now: later('stabilize', 'Stabilize', 'hand-left-outline'),
      // Needs motion analysis, hidden for now: later('tracking', 'Camera tracking', 'locate-outline'),
      !isPhoto && { key: 'extract', label: 'Extract audio', icon: 'musical-notes-outline', onPress: () => extract(selectedClip), active: !!selectedClip.audioDetached },
      // AI (online), hidden for now: !isPhoto && ai('isolate', 'Isolate voice', 'mic-outline'),
      !isPhoto && { key: 'noise', label: 'Reduce noise', icon: 'pulse-outline', active: !!selectedClip.denoise, onPress: () => { useProject.getState().setClipFields(selectedClip.id, { denoise: selectedClip.denoise ? undefined : true }); toast(selectedClip.denoise ? 'Noise reduction off' : 'Noise reduction on'); } },
      !isPhoto && { key: 'audiofx', label: 'Audio effects', icon: 'radio-outline', onPress: () => open('audioFx'), active: !!selectedClip.audioEffect },
      // AI (online), hidden for now: !isPhoto && ai('enhance', 'Enhance voice', 'mic-circle-outline'),
      // AI (online), hidden for now: !isPhoto && ai('translate', 'Video translator', 'language-outline'),
      !isPhoto && { key: 'freeze', label: 'Freeze', icon: 'snow-outline', onPress: () => freeze(selectedClip) },
      !isPhoto && { key: 'reverse', label: 'Reverse', icon: 'play-back-outline', onPress: () => reverse(selectedClip) },
      { key: 'mask', label: 'Mask', icon: 'ellipse-outline', onPress: () => open('mask'), active: !!selectedClip.mask },
      !isPhoto && { key: 'unlink', label: 'Unlink', icon: 'unlink-outline', onPress: () => extract(selectedClip), active: !!selectedClip.audioDetached },
    ];
    if (designer) {
      // Designer mode: mark clips users replace when they use this as a template.
      all.unshift({
        key: 'slot', label: selectedClip.slot ? 'Remove slot' : 'Make slot', icon: 'albums-outline', active: !!selectedClip.slot,
        onPress: () => useProject.getState().setClipFields(selectedClip.id, {
          slot: selectedClip.slot ? undefined : { index: 0, kind: selectedClip.kind === 'image' ? 'photo' : 'video', lengthMs: Math.round(clipLengthMs(selectedClip)) },
        }),
      });
    }
    toolbar = { onBack: () => select(null), items: all.filter((t): t is ToolItem => !!t) };
  } else if (selectedText) {
    toolbar = {
      onBack: () => select(null),
      items: [
        { key: 'add', label: 'Add text', icon: 'text-outline', onPress: addText },
        { key: 'edit', label: 'Edit', icon: 'create-outline', onPress: editText },
        { key: 'style', label: 'Style', icon: 'reader-outline', onPress: () => { setTypeNow(false); open('textStyle'); } },
        ...(designer
          ? [{ key: 'editable', label: selectedText.editable ? 'Editable ✓' : 'Editable by user', icon: 'create-outline', active: !!selectedText.editable,
              onPress: () => useProject.getState().updateText(selectedText.id, { editable: selectedText.editable ? undefined : true }) }]
          : []),
        { key: 'delete', label: 'Delete', icon: 'trash-outline', danger: true, onPress: deleteSelection },
      ],
    };
  } else if (selectedOverlay) {
    toolbar = {
      onBack: () => select(null),
      items: [
        { key: 'volume', label: 'Volume', icon: 'volume-medium-outline', onPress: () => open('overlayVolume'), active: (selectedOverlay.volume ?? 1) !== 1 },
        { key: 'opacity', label: 'Opacity', icon: 'water-outline', onPress: () => open('overlayOpacity'), active: (selectedOverlay.opacity ?? 1) < 1 },
        { key: 'center', label: 'Centre', icon: 'locate-outline', onPress: () => useProject.getState().updateOverlay(selectedOverlay.id, { x: 0, y: 0 }) },
        { key: 'delete', label: 'Delete', icon: 'trash-outline', danger: true, onPress: deleteSelection },
      ],
    };
  } else if (selectedSticker) {
    toolbar = {
      onBack: () => select(null),
      items: [{ key: 'delete', label: 'Delete', icon: 'trash-outline', danger: true, onPress: deleteSelection }],
    };
  } else {
    toolbar = {
      items: [
        { key: 'edit', label: 'Edit', icon: 'cut-outline', disabled: !clipAtPlayhead, onPress: () => clipAtPlayhead && select({ kind: 'clip', id: clipAtPlayhead.id }) },
        { key: 'audio', label: 'Audio', icon: 'musical-note-outline', onPress: () => setMenu('audio') },
        { key: 'text', label: 'Text', icon: 'text-outline', disabled: !hasClips, onPress: addText },
        { key: 'effects', label: 'Effects', icon: 'sparkles-outline', disabled: !clipAtPlayhead, onPress: () => openForPlayhead('effects') },
        { key: 'overlay', label: 'Overlay', icon: 'images-outline', disabled: !hasClips, onPress: addOverlay },
        // Speech-to-text (AI), hidden for now: { key: 'captions', label: 'Captions', icon: 'chatbox-ellipses-outline', onPress: soon('Captions') },
        { key: 'filters', label: 'Filters', icon: 'color-filter-outline', disabled: !clipAtPlayhead, onPress: () => openForPlayhead('effects') },
        { key: 'adjust', label: 'Adjust', icon: 'options-outline', disabled: !clipAtPlayhead, onPress: () => openForPlayhead('adjust') },
        { key: 'sticker', label: 'Stickers', icon: 'happy-outline', disabled: !hasClips, onPress: () => open('stickers') },
        // AI (online), hidden for now: { key: 'genmedia', label: 'Generate media', icon: 'folder-open-outline', badge: 'AI', onPress: () => requireOnline('Generate media', soon('Generate media')) },
        // AI (online), hidden for now: { key: 'avatar', label: 'AI avatar', icon: 'person-circle-outline', badge: 'AI', onPress: () => requireOnline('AI avatar', soon('AI avatar')) },
        { key: 'ratio', label: 'Aspect ratio', icon: 'square-outline', disabled: !hasClips, onPress: () => open('ratio') },
        { key: 'bg', label: 'Background', icon: 'grid-outline', disabled: !hasClips, onPress: () => setMenu('background') },
        ...(designer ? [{ key: 'savetpl', label: 'Save as template', icon: 'cloud-upload-outline', disabled: !hasClips, onPress: () => open('saveTemplate') }] : []),
      ],
    };
  }

  const closePanel = () => setPanel(null);
  // ✕ on every tool sheet: undo everything changed since the sheet opened, then close it.
  const panelStartPast = useRef(0);
  useEffect(() => {
    if (panel && panel !== 'export') panelStartPast.current = useProject.getState().past.length;
  }, [panel]);
  const cancelPanel = () => {
    const { undo: undoOnce } = useProject.getState();
    while (useProject.getState().past.length > panelStartPast.current) undoOnce();
    setPanel(null);
  };
  let sheet: React.ReactNode = null;
  if (panel === 'ratio') sheet = <RatioSheet onClose={closePanel} onBackground={() => { closePanel(); setMenu('background'); }} />;
  else if ((panel === 'bgColor' || panel === 'bgImage' || panel === 'bgBlur') && targetClip)
    sheet = <BackgroundSheet mode={panel === 'bgColor' ? 'color' : panel === 'bgImage' ? 'image' : 'blur'} clip={targetClip} canvasAspect={canvasAspect} onClose={closePanel} />;
  else if (panel === 'saveTemplate') sheet = <SaveTemplateSheet onClose={closePanel} />;
  else if (panel === 'music')
    sheet = (
      <MusicSheet
        positionMs={status.positionMs}
        totalMs={total}
        onPickFile={addMusic}
        onRecording={(r) => (r ? preview.current?.play() : preview.current?.pause())}
        onClose={closePanel}
      />
    );
  else if ((panel === 'overlayVolume' || panel === 'overlayOpacity') && selectedOverlay) sheet = <OverlaySheet item={selectedOverlay} mode={panel === 'overlayVolume' ? 'volume' : 'opacity'} onClose={closePanel} />;
  else if (panel === 'opacity' && selectedClip) sheet = <OpacitySheet clip={selectedClip} onClose={closePanel} />;
  else if (panel === 'motionBlur' && selectedClip) sheet = <MotionBlurSheet clip={selectedClip} onClose={closePanel} />;
  else if (panel === 'audioFx' && selectedClip) sheet = <AudioEffectSheet clip={selectedClip} onClose={closePanel} />;
  else if ((panel === 'audioVolume' || panel === 'audioFade') && selectedAudio) sheet = <AudioItemSheet item={selectedAudio} mode={panel === 'audioVolume' ? 'volume' : 'fade'} onClose={closePanel} />;
  else if (panel === 'volume' && selectedClip) sheet = <VolumeSheet clip={selectedClip} onClose={closePanel} />;
  else if (panel === 'animation' && selectedClip) sheet = <AnimationSheet clip={selectedClip} onClose={closePanel} />;
  else if (panel === 'effects' && selectedClip) sheet = <FilterSheet key="filters" clip={selectedClip} initialTab="filters" onClose={closePanel} />;
  else if (panel === 'transform' && selectedClip) sheet = <ResizeSheet clip={selectedClip} onClose={closePanel} />;
  else if (panel === 'adjust' && selectedClip) sheet = <FilterSheet key="adjust" clip={selectedClip} initialTab="adjust" onClose={closePanel} />;
  else if (panel === 'mask' && selectedClip) sheet = <MaskSheet clip={selectedClip} onClose={closePanel} />;
  else if (panel === 'stickers')
    sheet = (
      <StickerSheet
        onAdd={addEmojiSticker}
        onAddImage={(src) => {
          const startMs = Math.min(status.positionMs, Math.max(0, total - 500));
          upsertSticker({ src, startMs, endMs: Math.min(total, startMs + 3000), x: 0, y: 0, scale: 0.4, rotation: 0, opacity: 1 });
        }}
        onClose={closePanel}
      />
    );
  else if (panel === 'speed' && selectedClip) sheet = <SpeedSheet clip={selectedClip} onClose={closePanel} />;
  else if (panel === 'duration' && selectedClip) sheet = <DurationSheet clip={selectedClip} onClose={closePanel} />;
  else if (panel === 'textStyle' && selectedText)
    sheet = <TextSheet key={`${selectedText.id}:${typeNow}`} item={selectedText} autoFocus={typeNow} onDraft={(text) => setDraft(text === null ? null : { id: selectedText.id, text })} onClose={() => { setTypeNow(false); closePanel(); }} />;

  const togglePlay = () => (status.playing ? preview.current?.pause() : preview.current?.play());

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      {/* Edge-to-edge Android doesn't resize the window for the keyboard: keep the text box above it. */}
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      {!fullscreen && panel !== 'transform' && (
        <View style={styles.top}>
          <Pressable onPress={() => nav.goBack()} hitSlop={12}><Icon name="close" size={26} color={colors.text} /></Pressable>
          <View style={styles.topRight}>
            <Pressable style={styles.resChip} onPress={() => setPanel((p) => (p === 'export' ? null : 'export'))}>
              <Text style={styles.resTxt}>{exportHeightLabel(project.export.height)}</Text>
              <Icon name={panel === 'export' ? 'menu-up' : 'menu-down'} size={20} color={colors.text} />
            </Pressable>
            <Pressable
              style={[styles.exportBtn, !hasClips && styles.dim]}
              disabled={!hasClips}
              onPress={() => {
                preview.current?.pause();
                setPanel(null);
                nav.navigate('Export');
              }}>
              <Icon name="export-variant" size={18} color={colors.onAccent} />
              <Text style={styles.exportTxt}>Export</Text>
            </Pressable>
          </View>
        </View>
      )}

      <View style={styles.stage} onLayout={(e) => setStage({ w: e.nativeEvent.layout.width - 24, h: e.nativeEvent.layout.height })}>
        <View style={[styles.previewBox, stage.h > 0 && box]}>
          {focused && hasClips && (
            <PreviewTransformGesture clip={selectedClip} sticker={selectedSticker} overlay={selectedOverlay} onStart={checkpoint} onTransform={(id, next) => setClipTransform(id, next, false)}>
              <CutlyPreview
                ref={preview}
                project={previewProject}
                style={StyleSheet.absoluteFill}
                onStatus={onStatus}
                onError={(m) => console.warn('[preview]', m)}
              />
            </PreviewTransformGesture>
          )}
          {focused && hasClips && <TextOnPreview positionMs={status.positionMs} selectedId={selectedText?.id ?? null} draft={draft} onEdit={editText} />}
          {selectedSticker && <StickerControls item={selectedSticker} />}
          {selectedClip && <View pointerEvents="none" style={styles.selectedFrame} />}
          {selectedSticker && (
            // × on the selected sticker (its centre, nudged up-left so it doesn't hide the sticker).
            <Pressable
              onPress={deleteSelection}
              hitSlop={8}
              style={[styles.stickerX, { left: `${((selectedSticker.x + 1) / 2) * 100}%`, top: `${((1 - selectedSticker.y) / 2) * 100}%` }]}>
              <Icon name="close" size={18} color={colors.text} />
            </Pressable>
          )}
          {panel === 'transform' && <CropGrid />}
        </View>
      </View>

      {fullscreen ? (
        <View style={styles.fullBar}>
          <Pressable onPress={togglePlay} hitSlop={10}><Icon name={status.playing ? 'pause' : 'play'} size={30} color={colors.text} /></Pressable>
          <Text style={styles.time}>{clock(status.positionMs)}</Text>
          <Scrubber positionMs={status.positionMs} totalMs={total} onSeek={onSeek} />
          <Text style={styles.time}>{clock(total)}</Text>
          <Pressable onPress={() => setFullscreen(false)} hitSlop={10}><Icon name="fullscreen-exit" size={28} color={colors.text} /></Pressable>
        </View>
      ) : panel === 'transform' ? (
        // Crop/resize is a focused editor mode, matching CapCut's dedicated crop screen.
        // The sheet owns navigation here, so the transport and timeline stay out of the way.
        <View style={styles.resizeBottom}>{sheet}</View>
      ) : (
        <>
          <View style={[styles.transport, keyboard && styles.hidden]}>
            <Pressable onPress={() => setFullscreen(true)} hitSlop={10}><Icon name="fullscreen" size={28} color={colors.text} /></Pressable>
            <Pressable onPress={togglePlay} hitSlop={10} style={styles.play}>
              <Icon name={status.playing ? 'pause' : 'play'} size={34} color={colors.text} />
            </Pressable>
            <View style={styles.history}>
              <Pressable onPress={undo} disabled={!canUndo} hitSlop={10}><Icon name="undo" size={26} color={colors.text} style={!canUndo && styles.dim} /></Pressable>
              <Pressable onPress={redo} disabled={!canRedo} hitSlop={10}><Icon name="redo" size={26} color={colors.text} style={!canRedo && styles.dim} /></Pressable>
            </View>
          </View>

          <Text style={[styles.clockRow, hideTimeline && styles.hidden]}>
            {clock(status.positionMs)} <Text style={styles.timeMuted}>/ {clock(total)}</Text>
          </Text>

          <View style={hideTimeline && styles.hidden}>
            <Timeline
              positionMs={status.positionMs}
              onSeek={onSeek}
              onScrubStart={onScrubStart}
              onScrubEnd={onScrubEnd}
              onEditStart={onEditStart}
              onEditEnd={onEditEnd}
              onAddText={addText}
              onAddAudio={() => open('music')}
              onMute={() => useProject.getState().toggleMuteAll()}
              isMuted={project.tracks.video.length > 0 && project.tracks.video.every((c) => c.kind === 'image' || c.volume === 0)}
              onCover={() => { useProject.getState().setCover(status.positionMs); toast(`Cover set to ${clock(status.positionMs)}`); }}
            />
            <Pressable style={styles.addClip} onPress={addMedia} hitSlop={6}>
              <Icon name="plus" size={26} color="#111" />
            </Pressable>
          </View>

          <View style={styles.bottom}>
            {sheet ?? <ToolBar items={toolbar.items} onBack={toolbar.onBack} />}
            {sheet && (
              <Pressable style={styles.cancelX} onPress={cancelPanel} hitSlop={8} accessibilityLabel="Cancel changes">
                <Icon name="close" size={20} color={colors.text} />
              </Pressable>
            )}
          </View>
        </>
      )}

      {panel === 'export' && !fullscreen && (
        <ExportSettings onClose={closePanel} onLocked={() => { closePanel(); nav.navigate('Paywall', { reason: 'export4k' }); }} />
      )}
      {reversing !== null && <ReverseProgress progress={reversing} onCancel={cancelReverse} />}
      {!missingDismissed && (() => {
        const clips = project.tracks.video;
        const missingClips = clips.filter((c) => missing.has(c.uri));
        if (missingClips.length === 0) return null;
        const first = missingClips[0];
        const others = [...project.tracks.audio, ...(project.tracks.overlays ?? [])].filter((x) => missing.has(x.uri)).length;
        return (
          <MissingMediaSheet
            clip={first}
            position={clips.indexOf(first) + 1}
            missingClips={missingClips.length}
            otherMissing={others}
            onReplace={async () => {
              const [m] = await pickMedia();
              if (!m) return;
              useProject.getState().replaceClip(first.id, m);
              if (!useProject.getState().project.tracks.video.some((c) => c.uri === first.uri)) useMissingMedia.getState().resolve(first.uri);
            }}
            onRemove={() => {
              useProject.getState().removeClip(first.id);
              if (!useProject.getState().project.tracks.video.some((c) => c.uri === first.uri)) useMissingMedia.getState().resolve(first.uri);
            }}
            onLater={() => setMissingDismissed(true)}
          />
        );
      })()}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Thin seek bar for the full-screen preview. */
function Scrubber({ positionMs, totalMs, onSeek }: { positionMs: number; totalMs: number; onSeek: (ms: number) => void }) {
  const width = useRef(1);
  const seek = (x: number) => onSeek(Math.max(0, Math.min(1, x / width.current)) * totalMs);
  const p = totalMs > 0 ? positionMs / totalMs : 0;
  return (
    <View
      style={styles.scrub}
      onLayout={(e) => (width.current = e.nativeEvent.layout.width || 1)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => seek(e.nativeEvent.locationX)}
      onResponderMove={(e) => seek(e.nativeEvent.locationX)}>
      <View style={styles.scrubTrack} />
      <View style={[styles.scrubKnob, { left: `${p * 100}%` }]} />
    </View>
  );
}

function CropGrid() {
  return <View pointerEvents="none" style={styles.cropGrid}>
    <View style={[styles.gridLine, styles.gridVertical, { left: '33.333%' }]} />
    <View style={[styles.gridLine, styles.gridVertical, { left: '66.666%' }]} />
    <View style={[styles.gridLine, styles.gridHorizontal, { top: '33.333%' }]} />
    <View style={[styles.gridLine, styles.gridHorizontal, { top: '66.666%' }]} />
  </View>;
}

/** Visible transform handles for an image overlay. The gesture layer underneath supports drag
 * and pinch too; these controls make the essential actions discoverable. */
function StickerControls({ item }: { item: StickerItem }) {
  const { upsertSticker, deleteSelection } = useProject.getState();
  const size = Math.max(70, Math.min(180, 120 * item.scale));
  const left = `${((item.x + 1) / 2) * 100}%` as const;
  const top = `${((1 - item.y) / 2) * 100}%` as const;
  const change = (patch: Partial<StickerItem>) => upsertSticker({ ...item, ...patch });
  const duplicate = () => upsertSticker({ ...item, id: undefined, x: Math.min(0.9, item.x + 0.1), y: Math.max(-0.9, item.y - 0.1) });
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <View pointerEvents="box-none" style={[styles.stickerControl, { width: size, height: size, left, top, marginLeft: -size / 2, marginTop: -size / 2, transform: [{ rotate: `${item.rotation}deg` }] }]}>
        <Pressable style={[styles.stickerHandle, styles.stickerTL]} onPress={deleteSelection} hitSlop={7}><Icon name="close" size={17} color={colors.text} /></Pressable>
        <Pressable style={[styles.stickerHandle, styles.stickerTR]} onPress={() => change({ scale: Math.min(3, item.scale + 0.1) })} hitSlop={7}><Icon name="plus" size={18} color={colors.text} /></Pressable>
        <Pressable style={[styles.stickerHandle, styles.stickerBL]} onPress={duplicate} hitSlop={7}><Icon name="content-copy" size={16} color={colors.text} /></Pressable>
        <Pressable style={[styles.stickerHandle, styles.stickerBR]} onPress={() => change({ rotation: (item.rotation + 15) % 360 })} hitSlop={7}><Icon name="rotate-right" size={17} color={colors.text} /></Pressable>
        <Pressable style={styles.shrink} onPress={() => change({ scale: Math.max(0.1, item.scale - 0.1) })} hitSlop={7}><Icon name="minus" size={18} color={colors.text} /></Pressable>
      </View>
    </View>
  );
}

function PreviewTransformGesture({ clip, sticker, overlay, onStart, onTransform, children }: { clip?: Clip; sticker?: StickerItem; overlay?: OverlayItem; onStart: () => void; onTransform: (id: string, next: Partial<ClipTransform>) => void; children: React.ReactNode }) {
  const baseScale = useSharedValue(1);
  const baseX = useSharedValue(0);
  const baseY = useSharedValue(0);
  const baseRotation = useSharedValue(0);
  const width = useSharedValue(1);
  const height = useSharedValue(1);
  // JS-side handlers. Worklets may only schedule functions defined on the RN runtime (not inline ones).
  const targetId = clip?.id ?? sticker?.id ?? overlay?.id ?? null;
  // x / y span -1..1 across the frame (engine NDC), so a full-width finger drag = 2: the item follows the finger.
  const k = 2;
  const move = (x: number, y: number) => {
    if (overlay) useProject.getState().updateOverlay(overlay.id, { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) }, false);
    else if (clip) onTransform(clip.id, { x, y });
    else if (sticker) useProject.getState().updateSticker(sticker.id, { x, y }, false);
  };
  const zoom = (scale: number) => {
    if (overlay) useProject.getState().updateOverlay(overlay.id, { scale: Math.max(0.1, Math.min(2, scale)) }, false);
    else if (clip) onTransform(clip.id, { scale });
    else if (sticker) useProject.getState().updateSticker(sticker.id, { scale }, false);
  };
  const turn = (angle: number) => {
    if (overlay) useProject.getState().updateOverlay(overlay.id, { rotation: Math.round(-angle) }, false);
    else if (sticker) useProject.getState().updateSticker(sticker.id, { rotation: angle }, false);
  };
  const t = overlay ?? (clip ? { scale: 1, x: 0, y: 0, ...clip.transform } : sticker);
  const start = { scale: t?.scale ?? 1, x: t?.x ?? 0, y: t?.y ?? 0, rotation: overlay ? -(overlay.rotation ?? 0) : sticker?.rotation ?? 0 };
  const begin = () => {
    'worklet';
    baseScale.value = start.scale;
    baseX.value = start.x;
    baseY.value = start.y;
    baseRotation.value = start.rotation;
    scheduleOnRN(onStart);
  };
  const enabled = targetId !== null;
  const pan = usePanGesture({
    enabled,
    onActivate: begin,
    onUpdate: (e) => {
      scheduleOnRN(move, baseX.value + (k * e.translationX) / width.value, baseY.value - (k * e.translationY) / height.value);
    },
  });
  const pinch = usePinchGesture({
    enabled,
    onActivate: begin,
    onUpdate: (e) => {
      scheduleOnRN(zoom, Math.min(8, Math.max(0.1, baseScale.value * e.scale)));
    },
  });
  const rotation = useRotationGesture({
    enabled: !!sticker || !!overlay,
    onActivate: begin,
    onUpdate: (e) => {
      scheduleOnRN(turn, baseRotation.value + (e.rotation * 180) / Math.PI);
    },
  });
  return <GestureDetector gesture={useSimultaneousGestures(pan, pinch, rotation)}><View style={StyleSheet.absoluteFill} onLayout={(e) => { width.value = e.nativeEvent.layout.width; height.value = e.nativeEvent.layout.height; }}>{children}</View></GestureDetector>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  root: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 56 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  resChip: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: colors.surface3, borderRadius: radius.sm, paddingLeft: 12, paddingRight: 6, height: 38 },
  resTxt: { color: colors.text, fontWeight: '700', fontSize: 15 },
  exportBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accent, paddingHorizontal: 14, height: 38, borderRadius: radius.sm },
  exportTxt: { color: colors.onAccent, fontWeight: '700', fontSize: 15 },
  dim: { opacity: 0.35 },
  hidden: { display: 'none' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  previewBox: { backgroundColor: '#000', overflow: 'hidden' },
  stickerX: { position: 'absolute', width: 32, height: 32, marginLeft: -48, marginTop: -48, borderRadius: 16, backgroundColor: 'rgba(14,25,27,0.9)', alignItems: 'center', justifyContent: 'center', zIndex: 20 },
  selectedFrame: { ...StyleSheet.absoluteFillObject, borderWidth: 2, borderColor: colors.accent },
  cropGrid: { ...StyleSheet.absoluteFillObject, borderWidth: 2, borderColor: colors.text },
  gridLine: { position: 'absolute', backgroundColor: 'rgba(236,244,244,0.72)' },
  gridVertical: { top: 0, bottom: 0, width: StyleSheet.hairlineWidth },
  gridHorizontal: { left: 0, right: 0, height: StyleSheet.hairlineWidth },
  stickerControl: { position: 'absolute', borderWidth: 1.5, borderColor: colors.accent, borderRadius: 3 },
  stickerHandle: { position: 'absolute', width: 29, height: 29, borderRadius: 15, backgroundColor: colors.surface3, borderWidth: 1, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  stickerTL: { left: -15, top: -15 },
  stickerTR: { right: -15, top: -15 },
  stickerBL: { left: -15, bottom: -15 },
  stickerBR: { right: -15, bottom: -15 },
  shrink: { position: 'absolute', left: '50%', bottom: -40, marginLeft: -15, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.surface3, borderWidth: 1, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 52 },
  play: { position: 'absolute', left: '50%', marginLeft: -17 },
  history: { flexDirection: 'row', gap: 24 },
  clockRow: { color: colors.text, fontVariant: ['tabular-nums'], fontSize: 13, paddingHorizontal: 16, paddingBottom: 4 },
  time: { color: colors.text, fontVariant: ['tabular-nums'], fontSize: 13 },
  timeMuted: { color: colors.muted },
  addClip: { position: 'absolute', right: 10, top: 28, width: 40, height: 40, borderRadius: 8, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center', zIndex: 30 },
  bottom: { marginTop: 8 },
  cancelX: { position: 'absolute', top: -52, left: 12, width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  resizeBottom: { backgroundColor: colors.surface },
  fullBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, height: 64 },
  scrub: { flex: 1, height: 30, justifyContent: 'center' },
  scrubTrack: { height: 3, borderRadius: 2, backgroundColor: colors.border },
  scrubKnob: { position: 'absolute', width: 18, height: 18, marginLeft: -9, borderRadius: 9, backgroundColor: colors.text },
});
