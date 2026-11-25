import React, { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { launchImageLibrary } from 'react-native-image-picker';
import { useProject } from '@core/project/projectStore';
import ColorPicker from '@shared/ui/ColorPicker';
import { importBackgroundImage } from '@core/engine/VideoEngine';
import { useThumbnails } from '@shared/media/useThumbnails';
import { Sheet } from '@shared/ui/sheet';
import type { BlurLevel, Clip, ClipBackground } from '@core/project/types';
import { colors } from '@core/theme';

// Background tool (Phase 2c tool 7): what fills the canvas around a clip that doesn't fill it.
// Rendered natively by ClipCanvasEffect (same for preview + export).
// Three sheets, opened from the Background sub-menu: colour · image · blur.

export type BackgroundMode = 'color' | 'image' | 'blur';

const SWATCHES = [
  '#FFFFFF', '#BDBDBD', '#7A7A7A', '#3A3A3A', '#000000',
  '#FFC83D', '#FF8A3D', '#FF5A5A', '#FF719A', '#C86BFA',
  '#8B7CFF', '#3D8BFF', '#4FD1C5', '#38EF7D', '#11998E', '#1A2A6C',
];
const PATTERNS = Array.from({ length: 10 }, (_, i) => `asset:///backgrounds/pattern-${String(i + 1).padStart(2, '0')}.jpg`);
/** Preview blur per level for the tiles (RN blurRadius, not the export radius). */
const TILE_BLUR = [2, 4, 7, 11, 16];

interface Props {
  mode: BackgroundMode;
  clip: Clip;
  /** Canvas width / height. */
  canvasAspect: number;
  onClose: () => void;
}

export default function BackgroundSheet({ mode: initialMode, clip, canvasAspect, onClose }: Props) {
  const [mode, setMode] = useState<BackgroundMode>(initialMode);
  const { setClipBackground, applyBackgroundToAll } = useProject.getState();
  const current: ClipBackground = clip.background ?? { type: 'black' };
  const set = (bg: ClipBackground) => setClipBackground(clip.id, bg);
  const hint = clipFillsCanvas(clip, canvasAspect) ? 'Zoom out the clip to see the background' : undefined;
  const title = mode === 'color' ? 'Colour' : mode === 'image' ? 'Image' : 'Blur';

  return (
    <Sheet title={title} hint={hint} onDone={onClose} onApplyAll={() => applyBackgroundToAll(current)}>
      <View style={styles.tabs}>
        {(['blur', 'color', 'image'] as BackgroundMode[]).map((m) => (
          <Pressable key={m} onPress={() => setMode(m)} style={[styles.tabBtn, mode === m && styles.tabBtnOn]}>
            <Text style={[styles.tabTxt, mode === m && styles.tabTxtOn]}>{m === 'blur' ? 'Blur' : m === 'color' ? 'Colour' : 'Image'}</Text>
          </Pressable>
        ))}
      </View>
      {mode === 'color' && <ColorRow current={current} set={set} />}
      {mode === 'image' && <ImageGrid current={current} set={set} />}
      {mode === 'blur' && <BlurRow clip={clip} current={current} set={set} />}
    </Sheet>
  );
}

type SetBg = (bg: ClipBackground) => void;

function None({ on, onPress, size = 52, round }: { on: boolean; onPress: () => void; size?: number; round?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[styles.none, { width: size, height: size, borderRadius: round ? size / 2 : 10 }, on && styles.selected]}>
      <Icon name="cancel" size={size * 0.45} color={colors.muted} />
    </Pressable>
  );
}

function ColorRow({ current, set }: { current: ClipBackground; set: SetBg }) {
  const [custom, setCustom] = useState(false);
  const value = current.type === 'color' ? current.color ?? null : null;
  return (
    <View style={styles.gap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <None round on={current.type === 'black'} onPress={() => set({ type: 'black' })} />
        <Pressable
          onPress={() => setCustom((v) => !v)}
          style={[styles.circle, styles.rainbow, custom && styles.selected]}
        />
        <View style={styles.divider} />
        {SWATCHES.map((c) => (
          <Pressable key={c} onPress={() => set({ type: 'color', color: c })} style={[styles.circle, { backgroundColor: c }, value === c && styles.selected]} />
        ))}
      </ScrollView>
      {custom && <ColorPicker swatches={[]} value={value} onChange={(c) => set({ type: 'color', color: c })} />}
    </View>
  );
}

function ImageGrid({ current, set }: { current: ClipBackground; set: SetBg }) {
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const own = current.type === 'image' && current.imageUri?.startsWith('file://') ? current.imageUri : null;

  const pickPhoto = async () => {
    setError('');
    const res = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 });
    const uri = res.assets?.[0]?.uri;
    if (res.didCancel || !uri) return;
    setImporting(true);
    try {
      set({ type: 'image', imageUri: await importBackgroundImage(uri) });
    } catch (e: any) {
      setError("Couldn't read that photo. Try another one.");
      console.warn('[background]', e?.message ?? e);
    } finally {
      setImporting(false);
    }
  };

  return (
    <View style={styles.gap}>
      <View style={styles.grid}>
        <None size={GRID} on={current.type === 'black'} onPress={() => set({ type: 'black' })} />
        <Pressable style={[styles.gridTile, styles.none]} onPress={pickPhoto} disabled={importing}>
          {importing ? <ActivityIndicator color={colors.accent} /> : <Icon name="image-plus" size={28} color={colors.text} />}
        </Pressable>
        {own && <Image source={{ uri: own }} style={[styles.gridTile, styles.selected]} />}
        {PATTERNS.map((uri) => (
          <Pressable key={uri} onPress={() => set({ type: 'image', imageUri: uri })}>
            <Image source={{ uri }} style={[styles.gridTile, current.imageUri === uri && styles.selected]} />
          </Pressable>
        ))}
      </View>
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

function BlurRow({ clip, current, set }: { clip: Clip; current: ClipBackground; set: SetBg }) {
  const thumbs = useThumbnails(clip.uri, clip.kind, clip.sourceDurationMs);
  const src = clip.kind === 'image' ? clip.uri : thumbs[Math.min(thumbs.length - 1, Math.floor(clip.startMs / 1000))];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      <None size={64} on={current.type === 'black'} onPress={() => set({ type: 'black' })} />
      {([1, 2, 3, 4, 5] as BlurLevel[]).map((lv) => {
        const on = current.type === 'blur' && (current.blur ?? 3) === lv;
        return (
          <Pressable key={lv} onPress={() => set({ type: 'blur', blur: lv })} style={[styles.blurTile, on && styles.selected]}>
            {src ? <Image source={{ uri: src }} blurRadius={TILE_BLUR[lv - 1]} style={StyleSheet.absoluteFill} /> : null}
            <Text style={styles.blurNum}>{lv}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/**
 * True when the clip (Fit → scale → rotate → move) covers the whole canvas, so no background shows.
 * Same maths as ClipCanvasShaderProgram.clipCoversFrame.
 */
export function clipFillsCanvas(clip: Clip, canvasAspect: number): boolean {
  // Unknown source shape: don't claim it covers the frame (no false "zoom out" hint).
  if (!clip.sourceAspectRatio) return false;
  const src = clip.sourceAspectRatio;
  const t = clip.transform ?? { scale: 1, x: 0, y: 0, rotation: 0 };
  // canvas = canvasAspect x 1
  const fw = src > canvasAspect ? canvasAspect : src;
  const fh = src > canvasAspect ? canvasAspect / src : 1;
  const turned = t.rotation === 90 || t.rotation === 270;
  const halfX = (t.scale * (turned ? fh : fw)) / canvasAspect;
  const halfY = t.scale * (turned ? fw : fh);
  return halfX - Math.abs(t.x) >= 0.998 && halfY - Math.abs(t.y) >= 0.998;
}

const GRID = 62;

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', backgroundColor: colors.surface3, borderRadius: 999, padding: 3, marginBottom: 12 },
  tabBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 36, borderRadius: 999 },
  tabBtnOn: { backgroundColor: colors.accent },
  tabTxt: { color: colors.muted, fontWeight: '600' },
  tabTxtOn: { color: colors.onAccent },
  gap: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  none: { backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  selected: { borderWidth: 2.5, borderColor: colors.text },
  circle: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, borderColor: colors.border },
  rainbow: { experimental_backgroundImage: 'linear-gradient(135deg, #FF5A5A, #FFC83D, #38EF7D, #3D8BFF, #C86BFA)' },
  divider: { width: StyleSheet.hairlineWidth, height: 36, backgroundColor: colors.border },
  gridTile: { width: GRID, height: GRID, borderRadius: 10, borderWidth: 2, borderColor: 'transparent' },
  blurTile: { width: 64, height: 64, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.surface3, borderWidth: 2, borderColor: 'transparent', alignItems: 'flex-end', justifyContent: 'flex-end' },
  blurNum: { color: colors.text, fontSize: 11, fontWeight: '700', margin: 4, textShadowColor: '#000', textShadowRadius: 3 },
  error: { color: colors.danger, fontSize: 12 },
});
