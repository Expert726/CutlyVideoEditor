import React, { useRef, useState } from 'react';
import { PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraRoll } from '@react-native-camera-roll/camera-roll';
import { useNavigation } from '@react-navigation/native';
import { useProject } from '../store/projectStore';
import { cancelExport, exportProject } from '../engine/VideoEngine';
import { friendlyError, type FriendlyError } from '../engine/exportErrors';
import { projectLengthMs } from '../types/project';
import { colors, radius } from '../theme';

type Phase = 'idle' | 'running' | 'done' | 'error';

const sec = (ms: number) => (ms / 1000).toFixed(1) + 's';

/** Android 9 and below need a runtime permission to write to the gallery. */
async function ensureGalleryPermission() {
  if (Platform.OS !== 'android' || Number(Platform.Version) > 28) return;
  const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE);
  if (res !== PermissionsAndroid.RESULTS.GRANTED) {
    throw Object.assign(new Error('WRITE_EXTERNAL_STORAGE denied'), { code: 'SAVE_PERMISSION' });
  }
}

function Toggle({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.toggle, on && styles.toggleOn]}>
      <Text style={[styles.toggleTxt, on && styles.toggleTxtOn]}>{label}</Text>
    </Pressable>
  );
}

export default function ExportScreen() {
  const nav = useNavigation();
  const { project, setExport } = useProject();
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<FriendlyError | null>(null);
  const [summary, setSummary] = useState('');
  const cancelled = useRef(false);

  const start = async () => {
    cancelled.current = false;
    setPhase('running');
    setProgress(0);
    const t0 = Date.now();
    try {
      await ensureGalleryPermission();
      const path = await exportProject(project, setProgress);
      try {
        await CameraRoll.saveAsset('file://' + path, { type: 'video' });
      } catch (e: any) {
        throw Object.assign(new Error(String(e?.message ?? e)), { code: 'SAVE_FAILED' });
      }
      const took = Date.now() - t0;
      const c = Platform.constants as { Manufacturer?: string; Model?: string };
      const line =
        `${project.export.height}p ${project.export.fps}fps · ${project.tracks.video.length} clips · ` +
        `${sec(projectLengthMs(project))} video in ${sec(took)}`;
      console.log(`[export] ${c.Manufacturer ?? ''} ${c.Model ?? ''} · ${line}`);
      setSummary(line);
      setPhase('done');
    } catch (e) {
      if (cancelled.current) return; // user pressed Cancel: not an error
      const fe = friendlyError(e);
      console.warn(`[export] failed ${fe.code}: ${fe.details}`);
      setError(fe);
      setPhase('error');
    }
  };

  const cancel = () => {
    cancelled.current = true;
    cancelExport();
    setPhase('idle');
  };

  return (
    <SafeAreaView style={styles.root}>
      <Text style={styles.h1}>Export</Text>

      {phase === 'idle' && (
        <>
          <Text style={styles.label}>Resolution</Text>
          <View style={styles.row}>
            <Toggle label="720p" on={project.export.height === 720} onPress={() => setExport({ height: 720 })} />
            <Toggle label="1080p" on={project.export.height === 1080} onPress={() => setExport({ height: 1080 })} />
          </View>
          <Text style={styles.label}>Frame rate</Text>
          <View style={styles.row}>
            <Toggle label="30 fps" on={project.export.fps === 30} onPress={() => setExport({ fps: 30 })} />
            <Toggle label="60 fps" on={project.export.fps === 60} onPress={() => setExport({ fps: 60 })} />
          </View>
          <Pressable style={styles.cta} onPress={start}><Text style={styles.ctaTxt}>Export video</Text></Pressable>
        </>
      )}

      {phase === 'running' && (
        <>
          <Text style={styles.big}>{progress}%</Text>
          <View style={styles.bar}><View style={[styles.fill, { width: `${progress}%` }]} /></View>
          <Text style={styles.label}>Keep the app open while exporting.</Text>
          <Pressable style={styles.ghost} onPress={cancel}>
            <Text style={styles.ghostTxt}>Cancel</Text>
          </Pressable>
        </>
      )}

      {phase === 'done' && (
        <>
          <Text style={styles.big}>✓ Saved to your gallery</Text>
          <Text style={[styles.label, styles.center]}>{summary}</Text>
          <Pressable style={styles.cta} onPress={() => nav.goBack()}><Text style={styles.ctaTxt}>Back</Text></Pressable>
        </>
      )}

      {phase === 'error' && error && (
        <>
          <Text style={[styles.big, { color: colors.danger }]}>{error.title}</Text>
          <Text style={[styles.msg, styles.center]}>{error.message}</Text>
          {__DEV__ && <Text style={styles.details}>{error.code}: {error.details}</Text>}
          <Pressable style={styles.cta} onPress={() => setPhase('idle')}><Text style={styles.ctaTxt}>Try again</Text></Pressable>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: 20, gap: 14 },
  h1: { color: colors.text, fontSize: 24, fontWeight: '700' },
  label: { color: colors.muted },
  msg: { color: colors.text, fontSize: 16, lineHeight: 22 },
  details: { color: colors.muted, fontSize: 11 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  toggle: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 12, alignItems: 'center' },
  toggleOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  toggleTxt: { color: colors.text, fontWeight: '600' },
  toggleTxtOn: { color: colors.onAccent },
  cta: { marginTop: 'auto', backgroundColor: colors.accent, borderRadius: radius.md, paddingVertical: 16, alignItems: 'center' },
  ctaTxt: { color: colors.onAccent, fontWeight: '700', fontSize: 16 },
  big: { color: colors.text, fontSize: 28, fontWeight: '700', marginTop: 40, textAlign: 'center' },
  bar: { height: 8, backgroundColor: colors.surface3, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: colors.accent },
  ghost: { alignItems: 'center', paddingVertical: 12 },
  ghostTxt: { color: colors.muted },
});
