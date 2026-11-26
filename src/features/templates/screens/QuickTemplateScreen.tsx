import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@core/navigation/routes';
import CutlyPreview, { type PreviewHandle, type PreviewStatus } from '@core/engine/CutlyPreview';
import { analyzeMedia, type MediaStats } from '@core/engine/VideoEngine';
import { useProject } from '@core/project/projectStore';
import type { Project } from '@core/project/types';
import type { TemplateEntry } from '@core/templates/types';
import { usePremium } from '@core/premium/premiumStore';
import { pickMedia } from '@shared/media/pickMedia';
import { fontFamily } from '@shared/fonts/fonts';
import { showAlert } from '@shared/ui/AppAlert';
import { colors, radius } from '@core/theme';
import { builtInCard, builtInTemplate } from '../data/builtIn';
import { fillBuiltInTemplate, type SlotMedia } from '../fill';
import { suggestTemplates } from '../suggest';

// Quick template (center + tab button): pick photos / videos → Cutly looks at the first one →
// the best-fitting templates are suggested and the top one is applied to the media right away.
// Customize → template quick edit; Export → straight out.

const TOP = 3;

export default function QuickTemplateScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const isPro = usePremium((s) => s.isPro);
  const preview = useRef<PreviewHandle>(null);
  const [items, setItems] = useState<SlotMedia[]>([]);
  const [stats, setStats] = useState<MediaStats | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  /** Bumped by Shuffle: a fresh random set. */
  const [round, setRound] = useState(0);
  const [status, setStatus] = useState<PreviewStatus>({ positionMs: 0, durationMs: 0, playing: false });
  /** Play as soon as the new preview is ready (new media or another template). */
  const autoPlay = useRef(true);

  const choose = async (closeOnCancel: boolean) => {
    try {
      const picked = await pickMedia();
      if (!picked.length) {
        if (closeOnCancel) nav.goBack();
        return;
      }
      setItems(picked);
      setStats(null);
      setChosen(null);
      setRound((r) => r + 1); // new media (+ or the top-right picker) → a fresh set of templates
      setAnalyzing(true);
      analyzeMedia(picked[0].uri, picked[0].kind === 'video')
        .then(setStats)
        .catch((e) => console.warn('[quick template] analyze', e?.message ?? e))
        .finally(() => setAnalyzing(false));
    } catch (e: any) {
      showAlert("Couldn't open that file", e?.message ?? 'Please try another photo or video.');
      if (closeOnCancel) nav.goBack();
    }
  };
  // Like TikTok's +: the picker opens straight away.
  useEffect(() => {
    choose(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isVideo = items[0]?.kind === 'video';
  // A fresh random set (30, mostly Advanced) for every pick and every Shuffle.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const suggestions = useMemo(() => (items.length && !analyzing ? suggestTemplates(stats, isVideo) : []), [items, analyzing, stats, isVideo, round]);
  const shuffle = () => {
    setChosen(null);
    setRound((r) => r + 1);
  };
  const current = suggestions.find((s) => s.entry.id === chosen) ?? suggestions[0];

  // The chosen template filled with the user's media (always the full 15 s).
  const project = useMemo<Project | null>(() => {
    if (!current || !items.length) return null;
    try {
      return fillBuiltInTemplate(builtInTemplate(current.entry.id), items);
    } catch (e: any) {
      console.warn('[quick template] fill', e?.message ?? e);
      return null;
    }
  }, [current, items]);

  // Every new preview (other media / another template) starts playing by itself.
  useEffect(() => {
    autoPlay.current = true;
  }, [project]);
  const onStatus = (st: PreviewStatus) => {
    setStatus(st);
    if (autoPlay.current && st.durationMs > 0 && !st.playing) {
      autoPlay.current = false;
      preview.current?.play();
    }
  };
  // Pause while another screen is on top; play again on return.
  useFocusEffect(
    useCallback(() => {
      autoPlay.current = true;
      preview.current?.play();
      return () => preview.current?.pause();
    }, []),
  );
  const togglePlay = () => {
    autoPlay.current = false;
    if (status.playing) return preview.current?.pause();
    if (status.durationMs > 0 && status.positionMs >= status.durationMs - 100) preview.current?.seekTo(0);
    preview.current?.play();
  };

  const finish = (to: 'TemplateEdit' | 'Export') => {
    if (!project || !current) return;
    if (current.entry.premium && !isPro) return nav.navigate('Paywall', { reason: 'template' });
    preview.current?.pause();
    useProject.getState().setProject(project, true);
    // Opens on top: Back from Customize / Export returns here to try other templates.
    nav.navigate(to);
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={() => nav.goBack()} hitSlop={12} style={styles.icon} accessibilityLabel="Close"><Icon name="close" size={26} color={colors.text} /></Pressable>
        <View style={styles.titleBox}>
          <Icon name="sparkles" size={16} color={colors.accent} />
          <Text style={styles.title}>Auto template</Text>
        </View>
        <Pressable onPress={() => choose(false)} hitSlop={12} style={styles.icon} accessibilityLabel="Choose other photos or videos">
          <Icon name="images-outline" size={22} color={colors.text} />
        </Pressable>
      </View>

      <View style={styles.stage}>
        {project ? (
          <>
            <CutlyPreview ref={preview} project={project} style={StyleSheet.absoluteFill} onStatus={onStatus}
              onEnded={() => { preview.current?.seekTo(0); preview.current?.play(); }}
              onError={(m) => console.warn('[quick template preview]', m)} />
            {/* Tap anywhere on the video to play / pause; a big play button shows while paused. */}
            <Pressable style={styles.tapLayer} onPress={togglePlay} accessibilityRole="button" accessibilityLabel={status.playing ? 'Pause' : 'Play'}>
              {!status.playing && <View style={styles.playBtn}><Icon name="play" size={34} color={colors.text} style={styles.playIcon} /></View>}
            </Pressable>
          </>
        ) : (
          <View style={styles.waiting}>
            {items.length ? <ActivityIndicator color={colors.accent} /> : null}
            <Text style={styles.waitTxt}>{items.length ? 'Finding templates for your ' + (isVideo ? 'video' : 'photo') + '…' : 'Choose photos or videos'}</Text>
          </View>
        )}
        {current?.entry.premium && !isPro && <Text style={styles.proBadge}>Premium</Text>}
      </View>

      {suggestions.length > 0 && current && (
        <View style={styles.panel}>
          <View style={styles.rowHead}>
            <Text style={styles.section}>{stats ? 'Suggested for you' : 'Templates'}</Text>
            <Pressable onPress={shuffle} hitSlop={8} style={styles.shuffle} accessibilityRole="button" accessibilityLabel="Show other templates">
              <Icon name="shuffle" size={16} color={colors.accent} />
              <Text style={styles.shuffleTxt}>Shuffle</Text>
            </Pressable>
          </View>
          <FlatList
            key={`${round}|${items[0]?.uri}`} // new draw → back to the first card
            horizontal
            data={suggestions}
            keyExtractor={(s) => s.entry.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.list}
            renderItem={({ item, index }) => (
              <TemplateChip entry={item.entry} soon={item.soon} best={!!stats && index < TOP} selected={item.entry.id === current.entry.id} onPress={() => setChosen(item.entry.id)} />
            )}
          />
          <Text numberOfLines={1} style={styles.name}>{current.entry.name}</Text>
          <View style={styles.actions}>
            <Pressable style={styles.secondary} onPress={() => finish('TemplateEdit')}><Icon name="options-outline" size={18} color={colors.text} /><Text style={styles.secondaryTxt}>Customize</Text></Pressable>
            <Pressable style={styles.primary} onPress={() => finish('Export')}><Text style={styles.primaryTxt}>Export</Text></Pressable>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

/** Template card in the strip: its sample art with the title in the template's own font. */
function TemplateChip({ entry, soon, best, selected, onPress }: { entry: TemplateEntry; soon: boolean; best: boolean; selected: boolean; onPress: () => void }) {
  const card = builtInCard(entry.id);
  return (
    <Pressable onPress={onPress} style={styles.chip} accessibilityRole="button" accessibilityLabel={entry.name} accessibilityState={{ selected }}>
      <View style={[styles.chipImg, selected && styles.chipOn]}>
        {entry.coverUrl ? <Image source={{ uri: entry.coverUrl }} style={StyleSheet.absoluteFill} /> : null}
        {card && <Text numberOfLines={2} style={[styles.chipTitle, { fontFamily: fontFamily(card.font), color: card.accent }]}>{card.title}</Text>}
        {soon ? <Text style={styles.badge}>Today</Text> : best ? <Text style={styles.badge}>For you</Text> : null}
        {entry.premium && <Icon name="diamond" size={11} color={colors.accent} style={styles.diamond} />}
      </View>
      <Text numberOfLines={1} style={[styles.chipTxt, selected && styles.chipTxtOn]}>{entry.name}</Text>
    </Pressable>
  );
}

const CHIP_W = 74;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', height: 56, paddingHorizontal: 12 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  titleBox: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  title: { color: colors.text, fontSize: 17, fontWeight: '700' },
  stage: { flex: 1, marginHorizontal: 16, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface2 },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  waitTxt: { color: colors.muted, fontSize: 14 },
  proBadge: { position: 'absolute', top: 10, left: 10, backgroundColor: colors.accent, color: colors.onAccent, fontSize: 11, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },
  panel: { paddingTop: 12, paddingBottom: 12, gap: 10 },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16 },
  section: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  shuffle: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  shuffleTxt: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  tapLayer: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  playBtn: { width: 68, height: 68, borderRadius: 34, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  playIcon: { marginLeft: 4 },
  list: { paddingHorizontal: 16, gap: 10 },
  chip: { width: CHIP_W, alignItems: 'center', gap: 5 },
  chipImg: { width: CHIP_W, aspectRatio: 9 / 16, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surface3, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', padding: 4 },
  chipOn: { borderColor: colors.accent },
  chipTitle: { fontSize: 12, textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4 },
  badge: { position: 'absolute', top: 3, left: 3, color: colors.onAccent, backgroundColor: colors.accent, fontSize: 8.5, fontWeight: '800', paddingHorizontal: 4, borderRadius: 4, overflow: 'hidden' },
  diamond: { position: 'absolute', top: 4, right: 4 },
  chipTxt: { color: colors.muted, fontSize: 10.5, textAlign: 'center' },
  chipTxtOn: { color: colors.text, fontWeight: '700' },
  name: { color: colors.text, fontSize: 15, fontWeight: '700', textAlign: 'center', paddingHorizontal: 16 },
  actions: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  secondary: { flex: 1, flexDirection: 'row', gap: 6, minHeight: 50, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  secondaryTxt: { color: colors.text, fontWeight: '700', fontSize: 15 },
  primary: { flex: 1, minHeight: 50, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  primaryTxt: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
});
