import React, { useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraRoll } from '@react-native-camera-roll/camera-roll';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@core/navigation/routes';
import { PRO_EXPORT_HEIGHTS, usePremium } from '@core/premium/premiumStore';
import { useProject } from '@core/project/projectStore';
import { cancelExport, clearCache, exportProject, getEncoderCaps, getStorageInfo, getSetting, setSetting } from '@core/engine/VideoEngine';
import { showAlert } from '@shared/ui/AppAlert';
import { friendlyError, type FriendlyError } from '../exportErrors';
import Icon from 'react-native-vector-icons/Ionicons';
import { EXPORT_HEIGHTS, exportHeightLabel, exportSize, projectLengthMs, type ExportHeight } from '@core/project/types';
import { resolutionNote } from '@core/project/exportInfo';
import { colors, radius } from '@core/theme';
import { EXPORT_ALBUM, recordExport } from '@core/exports/library';

type Phase = 'idle' | 'running' | 'done' | 'error';

const sec = (ms: number) => (ms / 1000).toFixed(1) + 's';
const MB = 1024 * 1024;
const mb = (b: number) => (b >= 1024 * MB ? `${(b / 1024 / MB).toFixed(1)} GB` : `${Math.max(0, Math.round(b / MB))} MB`);

/** Plain-language tips for each failure (see engine/exportErrors.ts for the codes). */
function tipsFor(code: string): string[] {
  switch (code) {
    case 'FILE_MISSING': return ['Open the project and replace or remove the missing clip.', 'Files deleted from the gallery or an SD card can\'t be used.'];
    case 'NO_SPACE': return ['Delete old videos or apps you don\'t need.', 'Export at 720p: the file is about half the size.'];
    case 'CODEC_UNSUPPORTED': return ['Export at 720p · 30 fps.', 'Replace clips recorded in 4K, HDR or HEVC with a normal video.'];
    case 'LOW_MEMORY': return ['Close other apps, then try again.', 'Export at 720p · 30 fps.', 'Split very long projects into parts.'];
    case 'SAVE_PERMISSION': return ['Allow Cutly to save videos in your phone settings.'];
    default: return ['Try again at 720p · 30 fps.', 'Close other apps, then try again.', 'If it keeps failing, send us an error report.'];
  }
}

/** Android 9 and below need a runtime permission to write to the gallery. */
async function ensureGalleryPermission() {
  if (Platform.OS !== 'android' || Number(Platform.Version) > 28) return;
  const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE);
  if (res !== PermissionsAndroid.RESULTS.GRANTED) {
    throw Object.assign(new Error('WRITE_EXTERNAL_STORAGE denied'), { code: 'SAVE_PERMISSION' });
  }
}

function Toggle({ label, on, onPress, locked }: { label: string; on: boolean; onPress: () => void; locked?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[styles.toggle, on && styles.toggleOn]}>
      <View style={styles.toggleInner}>
        {locked && <Icon name="lock-closed" size={13} color={colors.muted} />}
        <Text style={[styles.toggleTxt, on && styles.toggleTxtOn]}>{label}</Text>
      </View>
      {locked && <Text style={styles.proBadge}>PRO</Text>}
    </Pressable>
  );
}

export default function ExportScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const isPro = usePremium((s) => s.isPro);
  const locked = (h: number) => !isPro && PRO_EXPORT_HEIGHTS.includes(h);
  const { project, setExport } = useProject();
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<FriendlyError | null>(null);
  const [summary, setSummary] = useState('');
  const cancelled = useRef(false);
  const size = exportSize(project, project.export.height);

  // Largest size this phone's encoder can make (2160 = 4K); asked once per app session.
  const [maxShort, setMaxShort] = useState<number | null>(null);
  useEffect(() => {
    getEncoderCaps().then((c) => setMaxShort(c.maxShortSide));
  }, []);
  const no4k = isPro && maxShort !== null && maxShort < 2160; // Pro, but this phone can't encode 4K
  const [lowSpace, setLowSpace] = useState<{ needed: number; free: number; cache: number; freed?: number } | null>(null);

  const start = async (opts: { ignoreSpace?: boolean } = {}) => {
    const project = useProject.getState().project; // fresh: "Try again at 720p" changes settings first
    // A project set to 4K before it was locked: free users go to the Paywall instead of exporting.
    if (locked(project.export.height)) {
      nav.navigate('Paywall', { reason: 'export4k' });
      return;
    }
    if (project.export.height > (maxShort ?? 1080) && maxShort !== null) {
      showAlert("Your phone doesn't support 4K", `This phone can export up to ${exportHeightLabel(maxShort)}. We've switched to that size.`);
      setExport({ height: maxShort as ExportHeight });
      return;
    }
    // Low storage: show what's needed before starting (same rule as the native check).
    if (!opts.ignoreSpace) {
      try {
        const info = await getStorageInfo(project);
        const needed = info.estimatedBytes * 2 + 50 * MB;
        if (info.freeBytes < needed) {
          setLowSpace({ needed, free: info.freeBytes, cache: info.cacheBytes });
          return;
        }
      } catch {
        // older app build without the method: the native export still checks
      }
    }
    setLowSpace(null);
    cancelled.current = false;
    setPhase('running');
    setProgress(0);
    const t0 = Date.now();
    try {
      await ensureGalleryPermission();
      const path = await exportProject(project, setProgress, opts.ignoreSpace);
      let galleryUri: string;
      try {
        const saved = await CameraRoll.saveAsset('file://' + path, { type: 'video', album: EXPORT_ALBUM });
        galleryUri = saved.node.image.uri;
      } catch (e: any) {
        throw Object.assign(new Error(String(e?.message ?? e)), { code: 'SAVE_FAILED' });
      }
      try { await recordExport({ uri: galleryUri, name: project.name, createdAt: Date.now(), durationMs: projectLengthMs(project), height: project.export.height, fps: project.export.fps, ratio: project.ratio }); }
      catch (e) { console.warn('[export] could not save library entry', e); }
      try {
        const count = Number(await getSetting('stats.exports')) || 0;
        await setSetting('stats.exports', String(count + 1));
      } catch (e) { console.warn('[export] could not record export count', e); }
      const took = Date.now() - t0;
      const c = Platform.constants as { Manufacturer?: string; Model?: string };
      const line =
        `${exportHeightLabel(project.export.height)} ${project.export.fps}fps · ${project.tracks.video.length} clips · ` +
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

  const clearAndRecheck = async () => {
    const freed = await clearCache().catch(() => 0);
    const project = useProject.getState().project;
    const info = await getStorageInfo(project).catch(() => null);
    if (!info) return;
    const needed = info.estimatedBytes * 2 + 50 * MB;
    if (info.freeBytes >= needed) {
      setLowSpace(null);
      showAlert('Space cleared', `Freed ${mb(freed)}. You can export now.`, [{ text: 'Export', onPress: () => start() }]);
    } else setLowSpace({ needed, free: info.freeBytes, cache: info.cacheBytes, freed });
  };
  const retryAt720 = () => {
    setExport({ height: 720, fps: 30 });
    start();
  };
  const sendReport = () => {
    // Stub until Crashlytics (Phase 3): the details are already in the log (adb logcat -s Cutly).
    console.warn('[export] error report', error?.code, error?.details);
    showAlert('Report saved', 'Thanks! Error reports will be sent automatically once crash reporting is set up.');
  };

  const cancel = () => {
    cancelled.current = true;
    cancelExport();
    setPhase('idle');
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        {/* While exporting, Cancel is the way out (leaving would keep the encoder busy). */}
        <Pressable onPress={() => nav.goBack()} hitSlop={12} disabled={phase === 'running'} style={phase === 'running' && styles.dim}>
          <Icon name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.h1}>Export</Text>
      </View>

      {phase === 'idle' && (
        <>
          <Text style={styles.label}>Resolution</Text>
          <View style={styles.grid}>
            {EXPORT_HEIGHTS.filter((h) => !(h === 2160 && no4k)).map((h) => (
              <View key={h} style={styles.cell}>
                <Toggle
                  label={exportHeightLabel(h)}
                  locked={locked(h)}
                  on={project.export.height === h}
                  onPress={() => (locked(h) ? nav.navigate('Paywall', { reason: 'export4k' }) : setExport({ height: h }))}
                />
              </View>
            ))}
          </View>
          <Text style={styles.size}>{size.width} × {size.height} px</Text>
          <Text style={styles.note}>{resolutionNote(project.export.height)}</Text>
          <Text style={styles.note}>New projects include a 1-second outro image on the timeline.</Text>
          {no4k && <Text style={styles.warn}>Your phone doesn't support 4K.</Text>}
          <Text style={styles.label}>Frame rate</Text>
          <View style={styles.row}>
            <Toggle label="30 fps" on={project.export.fps === 30} onPress={() => setExport({ fps: 30 })} />
            <Toggle label="60 fps" on={project.export.fps === 60} onPress={() => setExport({ fps: 60 })} />
          </View>
          <Pressable style={styles.cta} onPress={() => start()}><Text style={styles.ctaTxt}>Export video</Text></Pressable>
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
          <Text style={styles.big}>✓ Saved to Cutly</Text>
          <Text style={[styles.note, styles.center]}>Find your video in the Cutly album in your gallery.</Text>
          <Text style={[styles.label, styles.center]}>{summary}</Text>
          <Pressable style={styles.secondary} onPress={() => nav.navigate('Exports')}><Text style={styles.secondaryTxt}>View exported videos</Text></Pressable>
          <Pressable style={styles.cta} onPress={() => nav.goBack()}><Text style={styles.ctaTxt}>Back</Text></Pressable>
        </>
      )}

      {phase === 'error' && error && (
        <View style={styles.failed}>
          <Icon name="alert-circle-outline" size={44} color={colors.danger} style={styles.center} />
          <Text style={[styles.big, styles.failedTitle]}>{error.title}</Text>
          <Text style={[styles.msg, styles.center]}>{error.message}</Text>
          <View style={styles.tips}>
            {tipsFor(error.code).map((t) => (
              <View key={t} style={styles.tipRow}><Text style={styles.tipDot}>•</Text><Text style={styles.tip}>{t}</Text></View>
            ))}
          </View>
          {__DEV__ && <Text style={styles.details}>{error.code}: {error.details}</Text>}
          <View style={styles.actions}>
            <Pressable style={styles.ctaInline} onPress={retryAt720}><Text style={styles.ctaTxt}>Try again at 720p · 30 fps</Text></Pressable>
            <Pressable style={styles.secondary} onPress={() => start()}><Text style={styles.secondaryTxt}>Try again with same settings</Text></Pressable>
            <Pressable style={styles.ghost} onPress={sendReport}><Text style={styles.ghostTxt}>Send error report</Text></Pressable>
          </View>
        </View>
      )}
      {lowSpace && (
        // Low storage: shown before the export starts.
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Not enough storage</Text>
            <View style={styles.spaceRow}><Text style={styles.label}>Needed</Text><Text style={styles.spaceVal}>{mb(lowSpace.needed)}</Text></View>
            <View style={styles.spaceRow}><Text style={styles.label}>Free on phone</Text><Text style={[styles.spaceVal, { color: colors.danger }]}>{mb(lowSpace.free)}</Text></View>
            {lowSpace.freed != null && <Text style={styles.note}>Cleared {mb(lowSpace.freed)} of cache — still not enough.</Text>}
            <Pressable style={styles.secondary} onPress={clearAndRecheck} disabled={lowSpace.cache <= 0}>
              <Text style={[styles.secondaryTxt, lowSpace.cache <= 0 && styles.dimTxt]}>Clear Cutly cache ({mb(lowSpace.cache)})</Text>
            </Pressable>
            <Pressable style={styles.ctaInline} onPress={() => { setLowSpace(null); setExport({ height: 720 }); start(); }}>
              <Text style={styles.ctaTxt}>Export at 720p instead</Text>
            </Pressable>
            <Pressable style={styles.ghost} onPress={() => start({ ignoreSpace: true })}><Text style={styles.ghostTxt}>Export anyway</Text></Pressable>
            <Pressable style={styles.ghost} onPress={() => setLowSpace(null)}><Text style={styles.ghostTxt}>Cancel</Text></Pressable>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: 20, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  h1: { color: colors.text, fontSize: 24, fontWeight: '700' },
  dim: { opacity: 0.3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  cell: { width: '25%', padding: 5 },
  size: { color: colors.text, fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  note: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  label: { color: colors.muted },
  msg: { color: colors.text, fontSize: 16, lineHeight: 22 },
  details: { color: colors.muted, fontSize: 11 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  toggle: { flexGrow: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 12, alignItems: 'center' },
  toggleOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  toggleTxt: { color: colors.text, fontWeight: '600' },
  toggleTxtOn: { color: colors.onAccent },
  toggleInner: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  proBadge: { position: 'absolute', top: -7, right: -4, backgroundColor: colors.accent, color: colors.onAccent, fontSize: 9, fontWeight: '800', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 5, overflow: 'hidden' },
  warn: { color: colors.danger, fontSize: 13 },
  failed: { flex: 1, gap: 12 },
  failedTitle: { color: colors.danger, marginTop: 4 },
  tips: { gap: 6, backgroundColor: colors.surface, borderRadius: radius.md, padding: 14 },
  tipRow: { flexDirection: 'row', gap: 8 },
  tipDot: { color: colors.accent },
  tip: { color: colors.text, flex: 1, lineHeight: 20 },
  actions: { marginTop: 'auto', gap: 8 },
  ctaInline: { backgroundColor: colors.accent, borderRadius: radius.md, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  secondary: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  secondaryTxt: { color: colors.text, fontWeight: '600' },
  dimTxt: { opacity: 0.4 },
  sheetBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 10 },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '700', marginBottom: 4 },
  spaceRow: { flexDirection: 'row', justifyContent: 'space-between' },
  spaceVal: { color: colors.text, fontWeight: '700', fontVariant: ['tabular-nums'] },
  cta: { marginTop: 'auto', backgroundColor: colors.accent, borderRadius: radius.md, paddingVertical: 16, alignItems: 'center' },
  ctaTxt: { color: colors.onAccent, fontWeight: '700', fontSize: 16 },
  big: { color: colors.text, fontSize: 28, fontWeight: '700', marginTop: 40, textAlign: 'center' },
  bar: { height: 8, backgroundColor: colors.surface3, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: colors.accent },
  ghost: { alignItems: 'center', paddingVertical: 12 },
  ghostTxt: { color: colors.muted },
});
