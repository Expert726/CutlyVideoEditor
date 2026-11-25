import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@core/navigation/routes';
import CutlyPreview, { type PreviewHandle } from '@core/engine/CutlyPreview';
import { cancelDownload } from '@core/engine/VideoEngine';
import { ensureTemplate } from '../cache';
import { installedFile } from '@core/templates/installed';
import { useTemplateSession } from '../fill';
import { usePremium } from '@core/premium/premiumStore';
import { formatSize } from '@shared/utils/format';
import type { Project, Ratio } from '@core/project/types';
import { colors, radius } from '@core/theme';
import { builtInTemplate, isBuiltInTemplate, isFlexibleTemplate } from '../data/builtIn';

// T2 Template preview: plays preview.mp4 (local if installed, else streamed), "Use template"
// downloads + installs the package (progress / cancel / retry), then T3 Add media.

type DL = { state: 'idle' } | { state: 'downloading'; pct: number } | { state: 'failed'; message: string };

export default function TemplatePreviewScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { entry: t } = useRoute<RouteProp<RootStackParamList, 'TemplatePreview'>>().params;
  const isPro = usePremium((s) => s.isPro);
  const preview = useRef<PreviewHandle>(null);
  const [videoUri, setVideoUri] = useState<string | null>(null);
  const [dl, setDl] = useState<DL>({ state: 'idle' });
  const request = useRef(0);

  useEffect(() => () => { request.current += 1; cancelDownload(); }, []);

  const builtIn = isBuiltInTemplate(t.id);
  useEffect(() => {
    if (builtIn) return; // built-ins play the template itself (with sample art) below
    installedFile(t.id, 'preview.mp4').then((local) => setVideoUri(local ?? t.previewUrl));
  }, [builtIn, t.id, t.previewUrl]);

  // The preview video played by the normal preview player (one clip, no edits).
  const previewProject = useMemo<Project | null>(
    () =>
      builtIn
        ? builtInTemplate(t.id)
        : videoUri
        ? {
            version: 2, id: `preview-${t.id}`, name: t.name, ratio: t.ratio as Ratio, createdAt: 0, updatedAt: 0,
            export: { height: 720, fps: 30 },
            tracks: { video: [{ id: 'p', kind: 'video', uri: videoUri, startMs: 0, endMs: t.durationMs, sourceDurationMs: t.durationMs }], text: [], stickers: [], audio: [] },
          }
        : null,
    [builtIn, videoUri, t],
  );

  const use = async () => {
    if (t.premium && !isPro) return nav.navigate('Paywall', { reason: 'template' });
    const attempt = ++request.current;
    setDl({ state: 'downloading', pct: 0 });
    try {
      const template = await ensureTemplate(t, (pct) => { if (request.current === attempt) setDl({ state: 'downloading', pct }); });
      if (request.current !== attempt) return;
      useTemplateSession.getState().set(t, template);
      setDl({ state: 'idle' });
      preview.current?.pause();
      nav.navigate('TemplateFill');
    } catch (e: any) {
      if (request.current !== attempt) return;
      setDl({ state: 'failed', message: e?.code === 'NEEDS_INTERNET' ? 'Connect to the internet to download this template.' : 'The download didn\'t finish.' });
    }
  };
  const cancel = () => {
    request.current += 1;
    cancelDownload();
    setDl({ state: 'idle' });
  };

  const mb = (pct: number) => (t.sizeBytes ? `${formatSize((t.sizeBytes * Math.max(0, pct)) / 100)} of ${formatSize(t.sizeBytes)}` : '');

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={() => nav.goBack()} hitSlop={12} style={styles.icon}><Icon name="chevron-back" size={26} color={colors.text} /></Pressable>
        <Text numberOfLines={1} style={styles.title}>{t.name}</Text>
        <View style={styles.icon} />
      </View>
      <View style={styles.stage}>
        <View style={[styles.video, { aspectRatio: aspectOf(t.ratio) }]}>
          {previewProject && (
            <CutlyPreview ref={preview} project={previewProject} style={StyleSheet.absoluteFill}
              onStatus={(st) => st.durationMs > 0 && !st.playing && st.positionMs === 0 && preview.current?.play()}
              onEnded={() => { preview.current?.seekTo(0); preview.current?.play(); }}
              onError={(m) => console.warn('[template preview]', m)} />
          )}
        </View>
      </View>
      <Text style={styles.meta}>
        {isFlexibleTemplate(t.id) ? '15s · Add 1 or more photos or videos' : `${Math.round(t.durationMs / 1000)}s · ${t.slotCount} clip${t.slotCount === 1 ? '' : 's'}`}{t.premium ? ' · Premium' : ''}
      </Text>

      {dl.state === 'downloading' ? (
        <View style={styles.dlBox}>
          <Text style={styles.dlHeading}>Preparing your template</Text>
          <View style={styles.bar}><View style={[styles.fill, { width: `${Math.max(0, dl.pct)}%` }]} /></View>
          <View style={styles.dlRow}>
            <Text style={styles.dlTxt}>{dl.pct >= 0 ? `Downloading… ${dl.pct}%` : 'Downloading…'}  {mb(dl.pct)}</Text>
            <Pressable onPress={cancel} hitSlop={10} style={styles.cancel}><Text style={styles.cancelTxt}>Cancel</Text></Pressable>
          </View>
          <Text style={styles.meta}>Once downloaded, this template is available offline.</Text>
        </View>
      ) : dl.state === 'failed' ? (
        <View style={styles.dlBox}>
          <Text style={styles.failed}>{dl.message}</Text>
          <Pressable style={styles.cta} onPress={use}><Text style={styles.ctaTxt}>Try again</Text></Pressable>
          <Pressable style={styles.secondary} onPress={() => nav.navigate('Tabs', { screen: 'Templates', params: { filter: 'downloaded' } } as never)}>
            <Text style={styles.secondaryTxt}>See downloaded templates</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable style={styles.cta} onPress={use}>
          {t.premium && !isPro && <Icon name="lock-closed" size={16} color={colors.onAccent} />}
          <Text style={styles.ctaTxt}>Use template</Text>
        </Pressable>
      )}
    </SafeAreaView>
  );
}

const aspectOf = (r: string) => ({ '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5, '16:9': 16 / 9, '3:4': 3 / 4 } as Record<string, number>)[r] ?? 9 / 16;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16, paddingBottom: 12, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', height: 56 },
  icon: { width: 44, height: 44, justifyContent: 'center' },
  title: { flex: 1, color: colors.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  video: { height: '100%', maxWidth: '100%', backgroundColor: '#000', borderRadius: radius.md, overflow: 'hidden' },
  meta: { color: colors.muted, textAlign: 'center' },
  cta: { flexDirection: 'row', gap: 8, backgroundColor: colors.accent, borderRadius: radius.md, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  ctaTxt: { color: colors.onAccent, fontWeight: '700', fontSize: 16 },
  dlBox: { gap: 10 },
  dlHeading: { color: colors.text, fontWeight: '700', fontSize: 15 },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.surface3, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: colors.accent },
  dlRow: { flexDirection: 'row', alignItems: 'center' },
  dlTxt: { color: colors.text, flex: 1, fontVariant: ['tabular-nums'] },
  cancel: { minHeight: 44, minWidth: 64, alignItems: 'flex-end', justifyContent: 'center' },
  cancelTxt: { color: colors.danger, fontWeight: '600' },
  failed: { color: colors.danger, textAlign: 'center' },
  secondary: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  secondaryTxt: { color: colors.text, fontWeight: '600' },
});
