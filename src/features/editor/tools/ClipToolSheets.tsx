import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useProject } from '@core/project/projectStore';
import { AUDIO_EFFECT_IDS, type AudioEffectId, type AudioItem, type Clip, type OverlayItem } from '@core/project/types';
import { Sheet } from '@shared/ui/sheet';
import Slider from '@shared/ui/Slider';
import { colors } from '@core/theme';

// Small clip / audio tools. Everything is rendered by the engine (CompositionBuilder), so the
// preview and the export match.

export function OpacitySheet({ clip, onClose }: { clip: Clip; onClose: () => void }) {
  const setClipFields = useProject((s) => s.setClipFields);
  return (
    <Sheet title="Opacity" onDone={onClose}>
      <Slider min={0} max={100} value={Math.round((clip.opacity ?? 1) * 100)} format={(v) => `${v}%`} minLabel="0" maxLabel="100"
        onCommit={(v) => setClipFields(clip.id, { opacity: v >= 100 ? undefined : v / 100 })} />
    </Sheet>
  );
}

export function MotionBlurSheet({ clip, onClose }: { clip: Clip; onClose: () => void }) {
  const setClipFields = useProject((s) => s.setClipFields);
  return (
    <Sheet title="Motion blur" onDone={onClose}>
      <Slider min={0} max={100} value={Math.round((clip.motionBlur ?? 0) * 100)} format={(v) => (v === 0 ? 'Off' : `${v}`)} minLabel="0" maxLabel="100"
        onCommit={(v) => setClipFields(clip.id, { motionBlur: v <= 0 ? undefined : v / 100 })} />
      <Text style={styles.note}>Moving parts leave a short trail. Strongest on fast motion.</Text>
    </Sheet>
  );
}

const FX: Record<AudioEffectId, { label: string; icon: string }> = {
  deep: { label: 'Deep', icon: 'arrow-down-circle-outline' },
  chipmunk: { label: 'Chipmunk', icon: 'arrow-up-circle-outline' },
  robot: { label: 'Robot', icon: 'hardware-chip-outline' },
  echo: { label: 'Echo', icon: 'radio-outline' },
  telephone: { label: 'Telephone', icon: 'call-outline' },
  megaphone: { label: 'Megaphone', icon: 'megaphone-outline' },
};

export function AudioEffectSheet({ clip, onClose }: { clip: Clip; onClose: () => void }) {
  const setClipFields = useProject((s) => s.setClipFields);
  const current = clip.audioEffect;
  return (
    <Sheet title="Audio effects" onDone={onClose}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <FxTile label="None" icon="ban-outline" on={!current} onPress={() => setClipFields(clip.id, { audioEffect: undefined })} />
        {AUDIO_EFFECT_IDS.map((id) => (
          <FxTile key={id} label={FX[id].label} icon={FX[id].icon} on={current === id} onPress={() => setClipFields(clip.id, { audioEffect: id })} />
        ))}
      </ScrollView>
    </Sheet>
  );
}

function FxTile({ label, icon, on, onPress }: { label: string; icon: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.cell}>
      <View style={[styles.tile, on && styles.tileOn]}>
        <Icon name={icon} size={26} color={on ? colors.accent : colors.text} />
      </View>
      <Text style={[styles.label, on && styles.labelOn]}>{label}</Text>
    </Pressable>
  );
}

/** Selected audio item: volume and fades. */
export function AudioItemSheet({ item, mode, onClose }: { item: AudioItem; mode: 'volume' | 'fade'; onClose: () => void }) {
  const updateAudio = useProject((s) => s.updateAudio);
  const length = Math.max(0, (item.sourceEndMs ?? 0) - (item.sourceStartMs ?? 0));
  const maxFade = Math.max(100, Math.min(10_000, Math.floor(length / 2 / 100) * 100));
  if (mode === 'volume') {
    return (
      <Sheet title="Volume" onDone={onClose}>
        <Slider min={0} max={1000} value={Math.round(item.volume * 100)} minLabel="0" maxLabel="1000" onCommit={(v) => updateAudio(item.id, { volume: v / 100 })} />
      </Sheet>
    );
  }
  const sec = (v: number) => `${(v / 1000).toFixed(1)}s`;
  return (
    <Sheet title="Fade" onDone={onClose}>
      <Text style={styles.heading}>Fade in</Text>
      <Slider min={0} max={maxFade} step={100} value={Math.min(item.fadeInMs ?? 0, maxFade)} format={sec} onCommit={(v) => updateAudio(item.id, { fadeInMs: v || undefined })} />
      <Text style={styles.heading}>Fade out</Text>
      <Slider min={0} max={maxFade} step={100} value={Math.min(item.fadeOutMs ?? 0, maxFade)} format={sec} onCommit={(v) => updateAudio(item.id, { fadeOutMs: v || undefined })} />
    </Sheet>
  );
}

/** Selected video overlay: volume or opacity. */
export function OverlaySheet({ item, mode, onClose }: { item: OverlayItem; mode: 'volume' | 'opacity'; onClose: () => void }) {
  const updateOverlay = useProject((s) => s.updateOverlay);
  return mode === 'volume' ? (
    <Sheet title="Volume" onDone={onClose}>
      <Slider min={0} max={1000} value={Math.round((item.volume ?? 1) * 100)} minLabel="0" maxLabel="1000" onCommit={(v) => updateOverlay(item.id, { volume: v === 100 ? undefined : v / 100 })} />
    </Sheet>
  ) : (
    <Sheet title="Opacity" onDone={onClose}>
      <Slider min={0} max={100} value={Math.round((item.opacity ?? 1) * 100)} format={(v) => `${v}%`} minLabel="0" maxLabel="100" onCommit={(v) => updateOverlay(item.id, { opacity: v >= 100 ? undefined : v / 100 })} />
    </Sheet>
  );
}

/** Full-screen progress while a clip is reversed. */
export function ReverseProgress({ progress, onCancel }: { progress: number; onCancel: () => void }) {
  return (
    <View style={styles.overlay}>
      <View style={styles.card}>
        <ActivityIndicator color={colors.accent} />
        <Text style={styles.cardTitle}>Reversing clip… {progress}%</Text>
        <View style={styles.bar}><View style={[styles.fill, { width: `${progress}%` }]} /></View>
        <Text style={styles.note}>The reversed clip has no sound.</Text>
        <Pressable onPress={onCancel} hitSlop={8}><Text style={styles.cancel}>Cancel</Text></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { color: colors.muted, fontSize: 12, marginTop: 10 },
  heading: { color: colors.text, fontSize: 14, marginTop: 6 },
  row: { gap: 14, paddingVertical: 4 },
  cell: { alignItems: 'center', gap: 6, width: 64 },
  tile: { width: 60, height: 60, borderRadius: 10, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  tileOn: { borderColor: colors.text },
  label: { color: colors.muted, fontSize: 12 },
  labelOn: { color: colors.text },
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 100, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  card: { width: '78%', backgroundColor: colors.surface, borderRadius: 16, padding: 20, gap: 12, alignItems: 'center' },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  bar: { alignSelf: 'stretch', height: 6, borderRadius: 3, backgroundColor: colors.surface3, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: colors.accent },
  cancel: { color: colors.danger, fontSize: 15, fontWeight: '600', padding: 6 },
});
