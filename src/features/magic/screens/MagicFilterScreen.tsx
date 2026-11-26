import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@core/navigation/routes';
import CutlyPreview, { type PreviewHandle } from '@core/engine/CutlyPreview';
import { analyzeMedia, type MediaStats } from '@core/engine/VideoEngine';
import { newProject, useProject } from '@core/project/projectStore';
import type { Clip, Project } from '@core/project/types';
import { pickMedia } from '@shared/media/pickMedia';
import { useThumbnails } from '@shared/media/useThumbnails';
import Slider from '@shared/ui/Slider';
import { showAlert } from '@shared/ui/AppAlert';
import { colors, radius } from '@core/theme';
import { rankLooks, scaledAdjust, type Look } from '../looks';

// Magic filter (center tab button): pick one photo / video → Cutly looks at it (analyzeMedia) →
// the best look is applied right away, with 15 looks ranked for this picture. Export directly or
// continue in the full editor; the result is a normal one-clip project.

const PHOTO_MS = 5000;
const TOP = 3; // "For you" badge on the best few

type Media = Omit<Clip, 'id'>;

export default function MagicFilterScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const preview = useRef<PreviewHandle>(null);
  const [media, setMedia] = useState<Media | null>(null);
  const [stats, setStats] = useState<MediaStats | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [lookId, setLookId] = useState<string | null>(null);
  const [strength, setStrength] = useState(100);

  const handed = useRoute<RouteProp<RootStackParamList, 'MagicFilter'>>().params?.media;

  const start = (m: Media) => {
    setMedia(m);
    setStats(null);
    setLookId(null);
    setStrength(100);
    setAnalyzing(true);
    analyzeMedia(m.uri, m.kind === 'video')
      .then(setStats)
      .catch((e) => console.warn('[magic] analyze', e?.message ?? e)) // still works: default order
      .finally(() => setAnalyzing(false));
  };
  const choose = async (closeOnCancel: boolean) => {
    try {
      const [m] = await pickMedia();
      if (!m) {
        if (closeOnCancel) nav.goBack();
        return;
      }
      start(m);
    } catch (e: any) {
      showAlert("Couldn't open that file", e?.message ?? 'Please try another photo or video.');
      if (closeOnCancel) nav.goBack();
    }
  };
  // Media handed over (from Auto template) → use it; else straight to the picker.
  useEffect(() => {
    if (handed) start(handed);
    else choose(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ranked = useMemo(() => rankLooks(stats), [stats]);
  // One thumbnail for all the look chips.
  const thumbs = useThumbnails(media?.kind === 'video' ? media.uri : '', 'video', media?.sourceDurationMs ?? 0);
  const chipSrc = media?.kind === 'image' ? media.uri : thumbs[Math.floor(thumbs.length / 2)];
  const look = ranked.find((l) => l.id === lookId) ?? ranked[0];

  // The preview project: the media with the chosen look at the chosen strength.
  const project = useMemo<Project | null>(() => {
    if (!media || analyzing) return null;
    const k = strength / 100;
    const len = media.kind === 'image' ? PHOTO_MS : media.endMs;
    const clip: Clip = {
      ...media,
      id: 'magic',
      endMs: media.kind === 'image' ? PHOTO_MS : media.endMs,
      sourceDurationMs: media.kind === 'image' ? PHOTO_MS : media.sourceDurationMs,
      effect: look.effect,
      effectStrength: Math.round(look.strength * k * 100) / 100,
      adjust: scaledAdjust(look.adjust, k),
    };
    return { ...newProject(), id: 'magic', name: look.name, ratio: 'original', export: { height: 1080, fps: 30 }, tracks: { video: [clip], text: [], stickers: [], audio: [] }, coverMs: Math.min(len, 500) };
  }, [media, analyzing, look, strength]);

  /** Hands the result to the normal flow (draft + editor / export). */
  const finish = (to: 'Editor' | 'Export') => {
    if (!project) return;
    preview.current?.pause();
    useProject.getState().setProject({ ...project, id: newProject().id, name: `${look.name} edit` }, true);
    nav.replace(to);
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={() => nav.goBack()} hitSlop={12} style={styles.icon} accessibilityLabel="Close"><Icon name="close" size={26} color={colors.text} /></Pressable>
        <View style={styles.titleBox}>
          <Icon name="color-wand" size={16} color={colors.accent} />
          <Text style={styles.title}>Magic filter</Text>
        </View>
        <Pressable onPress={() => choose(false)} hitSlop={12} style={styles.icon} accessibilityLabel="Choose another photo or video">
          <Icon name="images-outline" size={22} color={colors.text} />
        </Pressable>
      </View>

      <View style={styles.stage}>
        {project ? (
          <CutlyPreview ref={preview} project={project} style={StyleSheet.absoluteFill}
            onStatus={(st) => st.durationMs > 0 && !st.playing && st.positionMs === 0 && preview.current?.play()}
            onEnded={() => { preview.current?.seekTo(0); preview.current?.play(); }}
            onError={(m) => console.warn('[magic preview]', m)} />
        ) : (
          <View style={styles.waiting}>
            {media ? <ActivityIndicator color={colors.accent} /> : null}
            <Text style={styles.waitTxt}>{media ? 'Finding the best look…' : 'Choose a photo or video'}</Text>
          </View>
        )}
      </View>

      {media && !analyzing && (
        <View style={styles.panel}>
          <View style={styles.rowHead}>
            <Text style={styles.section}>{stats ? 'Suggested for this ' + (media.kind === 'video' ? 'video' : 'photo') : 'Looks'}</Text>
            <Text style={styles.lookName}>{look.name}</Text>
          </View>
          <FlatList
            horizontal
            data={ranked}
            keyExtractor={(l) => l.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.looks}
            renderItem={({ item, index }) => (
              <LookChip look={item} src={chipSrc} selected={item.id === look.id} best={!!stats && index < TOP} onPress={() => setLookId(item.id)} />
            )}
          />
          <View style={styles.strength}>
            <Text style={styles.strengthLabel}>Strength</Text>
            <View style={styles.flex}>
              <Slider min={0} max={100} step={5} value={strength} format={(v) => `${v}%`} onCommit={setStrength} />
            </View>
          </View>
          <View style={styles.actions}>
            <Pressable style={styles.secondary} onPress={() => finish('Editor')}><Text style={styles.secondaryTxt}>Edit more</Text></Pressable>
            <Pressable style={styles.primary} onPress={() => finish('Export')}><Text style={styles.primaryTxt}>Export</Text></Pressable>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

/** A look in the strip: the picture with the look's colour hint (the big preview is exact). */
function LookChip({ look, src, selected, best, onPress }: { look: Look; src?: string; selected: boolean; best: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.chip} accessibilityRole="button" accessibilityLabel={look.name} accessibilityState={{ selected }}>
      <View style={[styles.chipImg, selected && styles.chipOn]}>
        {src ? <Image source={{ uri: src }} style={StyleSheet.absoluteFill} /> : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: look.tint }]} />
        {best && <Text style={styles.best}>For you</Text>}
        {selected && <View style={styles.check}><Icon name="checkmark" size={14} color={colors.onAccent} /></View>}
      </View>
      <Text numberOfLines={1} style={[styles.chipTxt, selected && styles.chipTxtOn]}>{look.name}</Text>
    </Pressable>
  );
}

const CHIP = 64;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', height: 56, paddingHorizontal: 12 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  titleBox: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  title: { color: colors.text, fontSize: 17, fontWeight: '700' },
  stage: { flex: 1, marginHorizontal: 16, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface2 },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  waitTxt: { color: colors.muted, fontSize: 14 },
  panel: { paddingTop: 12, paddingBottom: 12, gap: 10 },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16 },
  section: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  lookName: { color: colors.accent, fontSize: 13, fontWeight: '800' },
  looks: { paddingHorizontal: 16, gap: 10 },
  chip: { width: CHIP, alignItems: 'center', gap: 5 },
  chipImg: { width: CHIP, height: CHIP, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surface3, borderWidth: 2, borderColor: 'transparent' },
  chipOn: { borderColor: colors.accent },
  chipTxt: { color: colors.muted, fontSize: 10.5, textAlign: 'center' },
  chipTxtOn: { color: colors.text, fontWeight: '700' },
  best: { position: 'absolute', top: 3, left: 3, color: colors.onAccent, backgroundColor: colors.accent, fontSize: 8.5, fontWeight: '800', paddingHorizontal: 4, borderRadius: 4, overflow: 'hidden' },
  check: { position: 'absolute', right: 3, bottom: 3, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  strength: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  strengthLabel: { color: colors.text, fontSize: 13, paddingTop: 18 },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  secondary: { flex: 1, minHeight: 50, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  secondaryTxt: { color: colors.text, fontWeight: '700', fontSize: 15 },
  primary: { flex: 1, minHeight: 50, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  primaryTxt: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
});
