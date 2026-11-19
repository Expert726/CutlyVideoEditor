import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraRoll } from '@react-native-camera-roll/camera-roll';
import { useNavigation } from '@react-navigation/native';
import { useProject } from '../store/projectStore';
import { cancelExport, exportProject } from '../engine/VideoEngine';
import { colors, radius } from '../theme';

type Phase = 'idle' | 'running' | 'done' | 'error';

export default function ExportScreen() {
  const nav = useNavigation();
  const { project, setExport } = useProject();
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  const start = async () => {
    setPhase('running');
    setProgress(0);
    const t0 = Date.now();
    try {
      const path = await exportProject(project, setProgress);
      await CameraRoll.saveAsset('file://' + path, { type: 'video' });
      console.log(`[export] ${project.export.height}p done in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${path}`);
      setPhase('done');
    } catch (e: any) {
      setError(String(e?.message ?? e));
      setPhase('error');
    }
  };

  const Toggle = ({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) => (
    <Pressable onPress={onPress} style={[styles.toggle, on && styles.toggleOn]}>
      <Text style={[styles.toggleTxt, on && { color: colors.onAccent }]}>{label}</Text>
    </Pressable>
  );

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
          <Pressable style={styles.ghost} onPress={() => { cancelExport(); setPhase('idle'); }}>
            <Text style={styles.ghostTxt}>Cancel</Text>
          </Pressable>
        </>
      )}

      {phase === 'done' && (
        <>
          <Text style={styles.big}>✓ Saved to your gallery</Text>
          <Pressable style={styles.cta} onPress={() => nav.goBack()}><Text style={styles.ctaTxt}>Back to editor</Text></Pressable>
        </>
      )}

      {phase === 'error' && (
        <>
          <Text style={[styles.big, { color: colors.danger }]}>Export failed</Text>
          <Text style={styles.label}>{error}</Text>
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
  row: { flexDirection: 'row', gap: 10 },
  toggle: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 12, alignItems: 'center' },
  toggleOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  toggleTxt: { color: colors.text, fontWeight: '600' },
  cta: { marginTop: 'auto', backgroundColor: colors.accent, borderRadius: radius.md, paddingVertical: 16, alignItems: 'center' },
  ctaTxt: { color: colors.onAccent, fontWeight: '700', fontSize: 16 },
  big: { color: colors.text, fontSize: 32, fontWeight: '700', marginTop: 40, textAlign: 'center' },
  bar: { height: 8, backgroundColor: colors.surface3, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: colors.accent },
  ghost: { alignItems: 'center', paddingVertical: 12 },
  ghostTxt: { color: colors.muted },
});
