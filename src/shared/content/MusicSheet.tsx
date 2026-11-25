import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, PermissionsAndroid, Pressable, ScrollView, StyleSheet, Text, ToastAndroid, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useProject } from '@core/project/projectStore';
import { musicCatalog, type MusicTrack } from './catalog';
import { cancelVoiceover, downloadFile, playAudioPreview, startVoiceover, stopAudioPreview, stopVoiceover } from '@core/engine/VideoEngine';
import { requireOnline } from '@shared/net/online';
import { useOnline } from '@shared/net/useOnline';
import OfflineBanner from '@shared/ui/OfflineBanner';
import { markDownloaded, useDownloaded } from './downloaded';
import { colors, radius } from '@core/theme';

// Music tool (E3): Library (catalog, downloaded + cached on Use) · My music (file picker) ·
// Voiceover (microphone at the playhead). Everything lands on the audio track as an AudioItem.

type Tab = 'library' | 'mine' | 'voice';

interface Props {
  positionMs: number;
  totalMs: number;
  /** My music: opens the phone's file picker (same as the timeline's + Add audio). */
  onPickFile: () => void;
  /** Voiceover: play the video while recording, pause it after. */
  onRecording: (recording: boolean) => void;
  onClose: () => void;
}

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export default function MusicSheet({ positionMs, totalMs, onPickFile, onRecording, onClose }: Props) {
  const [tab, setTab] = useState<Tab>('library');
  useEffect(() => () => stopAudioPreview(), []);
  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        {(['library', 'mine', 'voice'] as Tab[]).map((k) => (
          <Pressable key={k} onPress={() => setTab(k)} style={styles.tab} hitSlop={6}>
            <Text style={[styles.tabTxt, tab === k && styles.tabOn]}>{k === 'library' ? 'Library' : k === 'mine' ? 'My music' : 'Voiceover'}</Text>
            {tab === k && <View style={styles.underline} />}
          </Pressable>
        ))}
        <View style={styles.flex} />
        <Pressable onPress={onClose} hitSlop={10} style={styles.done}><Icon name="checkmark" size={26} color={colors.accent} /></Pressable>
      </View>
      {tab === 'library' && <Library positionMs={positionMs} totalMs={totalMs} />}
      {tab === 'mine' && (
        <View style={styles.center}>
          <Text style={styles.note}>Use a song or sound saved on your phone.</Text>
          <Pressable style={styles.cta} onPress={onPickFile}>
            <Icon name="folder-open-outline" size={20} color={colors.onAccent} />
            <Text style={styles.ctaTxt}>Choose audio file</Text>
          </Pressable>
        </View>
      )}
      {tab === 'voice' && <Voiceover positionMs={positionMs} totalMs={totalMs} onRecording={onRecording} />}
    </View>
  );
}

function Library({ positionMs, totalMs }: { positionMs: number; totalMs: number }) {
  const cats = musicCatalog.categories;
  const [cat, setCat] = useState(cats[0]?.id);
  const [playing, setPlaying] = useState<string | null>(null);
  const [busy, setBusy] = useState<{ id: string; progress: number } | null>(null);
  const tracks = musicCatalog.tracks.filter((t) => t.category === cat);
  const { offline, checking, retry } = useOnline();
  const downloaded = useDownloaded('music');
  const isLocal = (t: MusicTrack) => downloaded.has(t.url);

  const preview = (t: MusicTrack) => {
    if (playing === t.id) {
      stopAudioPreview();
      setPlaying(null);
      return;
    }
    const play = (uri: string) => {
      setPlaying(t.id);
      playAudioPreview(uri, () => setPlaying((p) => (p === t.id ? null : p)));
    };
    // Downloaded tracks play from the phone (works offline); others stream.
    if (isLocal(t)) downloadFile(t.url, 'music').then(play).catch(() => {});
    else requireOnline('Music preview', () => play(t.url));
  };
  const use = (t: MusicTrack) =>
    (isLocal(t) ? (f: () => void) => f() : (f: () => void) => requireOnline('Music library', f))(async () => {
      stopAudioPreview();
      setPlaying(null);
      setBusy({ id: t.id, progress: 0 });
      try {
        const uri = await downloadFile(t.url, 'music', (p) => setBusy({ id: t.id, progress: p }));
        markDownloaded('music', t.url);
        const startMs = Math.min(Math.round(positionMs), Math.max(0, totalMs - 500));
        useProject.getState().addAudio({ uri, name: t.title, startMs, volume: 1, sourceStartMs: 0, sourceEndMs: Math.min(t.durationMs, totalMs - startMs) });
      } catch (e: any) {
        if (e?.code !== 'CANCELLED') ToastAndroid.show(`Couldn't download "${t.title}"`, ToastAndroid.SHORT);
      } finally {
        setBusy(null);
      }
    });

  return (
    <View>
      {offline && <OfflineBanner onRetry={retry} checking={checking} />}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {cats.map((c) => (
          <Pressable key={c.id} onPress={() => setCat(c.id)} style={[styles.chip, cat === c.id && styles.chipOn]}>
            <Text style={[styles.chipTxt, cat === c.id && styles.chipTxtOn]}>{c.name}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <ScrollView style={styles.list}>
        {tracks.length === 0 && <Text style={[styles.note, styles.pad]}>No tracks in this category yet.</Text>}
        {tracks.map((t) => (
          <View key={t.id} style={[styles.track, offline && !isLocal(t) && styles.faded]}>
            <Pressable onPress={() => preview(t)} style={styles.play} hitSlop={6}>
              <Icon name={playing === t.id ? 'pause' : 'play'} size={18} color={colors.text} />
            </Pressable>
            <View style={styles.flex}>
              <Text numberOfLines={1} style={styles.trackTitle}>{t.title}</Text>
              <Text style={styles.trackMeta}>
                {[t.artist, clock(t.durationMs)].filter(Boolean).join(' · ')}
                {isLocal(t) ? <Text style={styles.offlineOk}>  ✓ Offline</Text> : offline ? <Text>  · Needs internet</Text> : null}
              </Text>
            </View>
            {busy?.id === t.id ? (
              <Text style={styles.trackMeta}>{busy.progress >= 0 ? `${busy.progress}%` : '…'}</Text>
            ) : (
              <Pressable style={styles.use} onPress={() => use(t)} disabled={!!busy || (offline && !isLocal(t))}>
                <Text style={styles.useTxt}>Use</Text>
              </Pressable>
            )}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function Voiceover({ positionMs, totalMs, onRecording }: { positionMs: number; totalMs: number; onRecording: (r: boolean) => void }) {
  const [rec, setRec] = useState<{ since: number; atMs: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [saving, setSaving] = useState(false);
  const recRef = useRef(rec);
  recRef.current = rec;

  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [rec]);
  // Leaving the tab / sheet while recording throws the take away.
  useEffect(() => () => {
    if (recRef.current) cancelVoiceover();
  }, []);

  const start = async () => {
    const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
      ToastAndroid.show('Allow the microphone to record a voiceover', ToastAndroid.LONG);
      return;
    }
    try {
      const atMs = Math.min(Math.round(positionMs), Math.max(0, totalMs - 500));
      await startVoiceover();
      setRec({ since: Date.now(), atMs });
      onRecording(true);
    } catch (e: any) {
      ToastAndroid.show(e?.message ?? "Couldn't start recording", ToastAndroid.SHORT);
    }
  };
  const stop = async () => {
    const r = rec;
    setRec(null);
    onRecording(false);
    if (!r) return;
    setSaving(true);
    try {
      const take = await stopVoiceover();
      if (!take) return ToastAndroid.show('Too short — hold a little longer', ToastAndroid.SHORT);
      useProject.getState().addAudio({ uri: take.uri, name: 'Voiceover', startMs: r.atMs, volume: 1, sourceStartMs: 0, sourceEndMs: Math.min(take.durationMs, totalMs - r.atMs) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.center}>
      <Text style={styles.note}>{rec ? `Recording… ${clock(now - rec.since)}` : `Records from ${clock(positionMs)} while the video plays.`}</Text>
      <Pressable onPress={rec ? stop : start} disabled={saving} style={[styles.rec, rec && styles.recOn]} hitSlop={8}>
        {saving ? <ActivityIndicator color={colors.text} /> : <View style={rec ? styles.recStop : styles.recDot} />}
      </Pressable>
      <Text style={styles.trackMeta}>{rec ? 'Tap to stop' : 'Tap to record'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: 360 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, height: 52, gap: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  tab: { height: 52, justifyContent: 'center', alignItems: 'center' },
  tabTxt: { color: colors.muted, fontSize: 15, fontWeight: '600' },
  tabOn: { color: colors.text },
  underline: { position: 'absolute', bottom: 0, width: 26, height: 2.5, borderRadius: 2, backgroundColor: colors.accent },
  flex: { flex: 1 },
  done: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  chips: { gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.surface3 },
  chipOn: { backgroundColor: colors.accent },
  chipTxt: { color: colors.text, fontWeight: '600', fontSize: 13 },
  chipTxtOn: { color: colors.onAccent },
  list: { maxHeight: 230 },
  pad: { padding: 16 },
  track: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, minHeight: 56 },
  play: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center' },
  trackTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
  trackMeta: { color: colors.muted, fontSize: 12 },
  use: { backgroundColor: colors.accent, borderRadius: radius.sm, paddingHorizontal: 16, minHeight: 36, justifyContent: 'center' },
  useTxt: { color: colors.onAccent, fontWeight: '700' },
  center: { alignItems: 'center', gap: 14, padding: 20 },
  faded: { opacity: 0.4 },
  offlineOk: { color: colors.audioTrack, fontWeight: '700' },
  note: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.accent, borderRadius: radius.md, paddingHorizontal: 20, minHeight: 48 },
  ctaTxt: { color: colors.onAccent, fontWeight: '700', fontSize: 15 },
  rec: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  recOn: { borderColor: colors.danger },
  recDot: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.danger },
  recStop: { width: 26, height: 26, borderRadius: 5, backgroundColor: colors.danger },
});
