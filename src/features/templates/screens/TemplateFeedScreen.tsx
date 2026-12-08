import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ViewToken } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@core/navigation/routes';
import CutlyPreview, { type PreviewHandle } from '@core/engine/CutlyPreview';
import type { Project } from '@core/project/types';
import { TEMPLATE_CATEGORIES, type TemplateEntry } from '@core/templates/types';
import { usePremium } from '@core/premium/premiumStore';
import { colors } from '@core/theme';
import { fontFamily } from '@shared/fonts/fonts';
import { showAlert } from '@shared/ui/AppAlert';
import { loadTemplateCatalog } from '../catalog';
import { ensureTemplate } from '../cache';
import { useTemplateSession } from '../fill';
import { builtInCard, builtInPreview, isBuiltInTemplate } from '../data/builtIn';

// Template feed (CapCut style): one template per screen, swipe up / down. Only the template on
// screen plays (one player at a time keeps 3–4 GB phones smooth); the others show their cover.
// Tap = pause / play. "Use template" → the normal Add media step (TemplateFill).

type Nav = NativeStackNavigationProp<RootStackParamList>;

/** Bottom fade: bands of rising darkness (no gradient library needed). */
const FADE = Array.from({ length: 28 }, (_, i) => +(0.72 * Math.pow((i + 1) / 28, 1.7)).toFixed(3));
const ALL = 'all';

export default function TemplateFeedScreen() {
  const nav = useNavigation<Nav>();
  const startId = useRoute<RouteProp<RootStackParamList, 'TemplateFeed'>>().params?.startId;
  const [list, setList] = useState<TemplateEntry[] | null>(null);
  const [cat, setCat] = useState<string>(ALL);
  const [activeId, setActiveId] = useState<string | undefined>(startId);
  const { height } = useWindowDimensions();

  useEffect(() => {
    loadTemplateCatalog()
      .then((r) => setList(r.templates.filter((t) => isBuiltInTemplate(t.id))))
      .catch(() => setList([]));
  }, []);

  // Different order every time the feed opens (the opened template first), so it never looks the same.
  const ordered = useMemo(() => {
    const all = [...(list ?? [])];
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    const first = all.findIndex((t) => t.id === startId);
    if (first > 0) all.unshift(...all.splice(first, 1));
    return all;
  }, [list, startId]);

  // Filter chips: only categories that have templates.
  const chips = useMemo(() => {
    const present = new Set(ordered.map((t) => t.category));
    return [{ id: ALL, name: 'All' }, ...TEMPLATE_CATEGORIES.filter((c) => present.has(c.id))];
  }, [ordered]);
  const shown = useMemo(() => (cat === ALL ? ordered : ordered.filter((t) => t.category === cat)), [ordered, cat]);

  useEffect(() => { setActiveId(shown[0]?.id); }, [shown]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first) setActiveId((first.item as TemplateEntry).id);
  }).current;

  const renderItem = useCallback(
    ({ item }: { item: TemplateEntry }) => <Page t={item} height={height} active={item.id === (activeId ?? shown[0]?.id)} />,
    [height, activeId, shown],
  );

  return (
    <View style={styles.root}>
      {list === null ? (
        <ActivityIndicator color={colors.accent} style={styles.loading} />
      ) : (
        <FlatList
          key={cat}
          data={shown}
          keyExtractor={(t) => t.id}
          renderItem={renderItem}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 70 }}
          windowSize={3}
          initialNumToRender={1}
          maxToRenderPerBatch={2}
          removeClippedSubviews
          extraData={activeId}
        />
      )}
      <SafeAreaView style={styles.top} pointerEvents="box-none">
        <View style={styles.topRow} pointerEvents="box-none">
          <Pressable onPress={() => nav.goBack()} hitSlop={12} style={styles.back}>
            <Icon name="chevron-back" size={26} color="#FFFFFF" />
          </Pressable>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {chips.map((c) => (
              <Pressable key={c.id} onPress={() => setCat(c.id)} style={[styles.chip, cat === c.id && styles.chipOn]}>
                <Text style={[styles.chipTxt, cat === c.id && styles.chipTxtOn]}>{c.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </SafeAreaView>
    </View>
  );
}

function Page({ t, height, active }: { t: TemplateEntry; height: number; active: boolean }) {
  const nav = useNavigation<Nav>();
  const isPro = usePremium((s) => s.isPro);
  const insets = useSafeAreaInsets();
  const preview = useRef<PreviewHandle>(null);
  const [playing, setPlaying] = useState(true);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const design = builtInCard(t.id);
  const project = useMemo<Project | null>(() => (active ? builtInPreview(t.id) : null), [active, t.id]);

  useEffect(() => {
    if (!active) { setReady(false); setPlaying(true); }
  }, [active]);

  const toggle = () => {
    if (!ready) return;
    if (playing) preview.current?.pause(); else preview.current?.play();
    setPlaying(!playing);
  };

  const use = async () => {
    if (t.premium && !isPro) return nav.navigate('Paywall', { reason: 'template' });
    setBusy(true);
    try {
      const template = await ensureTemplate(t, () => {});
      useTemplateSession.getState().set(t, template);
      preview.current?.pause();
      nav.navigate('TemplateFill');
    } catch {
      showAlert('Template not ready', 'Could not open this template. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.page, { height }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={toggle}>
        {t.coverUrl ? <Image source={{ uri: t.coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
        {project && (
          <View style={[StyleSheet.absoluteFill, !ready && styles.hidden]}>
            <CutlyPreview
              ref={preview}
              project={project}
              style={StyleSheet.absoluteFill}
              onStatus={(st) => {
                if (st.durationMs > 0 && !ready) { setReady(true); preview.current?.play(); }
              }}
              onEnded={() => { preview.current?.seekTo(0); preview.current?.play(); }}
              onError={(m) => console.warn('[template feed]', m)}
            />
          </View>
        )}
        {ready && !playing && (
          <View style={styles.pauseBadge}><Icon name="play" size={38} color="#FFFFFF" /></View>
        )}
      </Pressable>

      <View style={styles.fade} pointerEvents="none">
        {FADE.map((o, i) => <View key={i} style={[styles.fadeBand, { backgroundColor: `rgba(0,0,0,${o})` }]} />)}
      </View>
      <View style={[styles.bottom, { bottom: Math.max(insets.bottom, 12) + 8 }]} pointerEvents="box-none">
        <View style={styles.info}>
          <View style={styles.nameRow}>
            <Text numberOfLines={1} style={[styles.name, design && { fontFamily: fontFamily(design.font), color: design.accent }]}>{t.name}</Text>
            {t.premium && <Text style={styles.premium}>PRO</Text>}
          </View>
          <Text numberOfLines={1} style={styles.meta}>15s · add 1 or more photos or videos</Text>
        </View>
        <Pressable style={styles.cta} onPress={use} disabled={busy} accessibilityLabel="Use template">
          {busy ? <ActivityIndicator color={colors.onAccent} /> : (
            <>
              {t.premium && !isPro && <Icon name="lock-closed" size={14} color={colors.onAccent} />}
              <Text style={styles.ctaTxt}>Use</Text>
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  loading: { flex: 1 },
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  topRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  chips: { gap: 8, paddingHorizontal: 10, alignItems: 'center' },
  chip: { paddingHorizontal: 14, minHeight: 36, justifyContent: 'center', borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.45)' },
  chipOn: { backgroundColor: colors.accent },
  chipTxt: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  chipTxtOn: { color: colors.onAccent },
  back: { width: 44, height: 44, marginLeft: 8, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  page: { width: '100%', backgroundColor: '#000' },
  hidden: { opacity: 0 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  fadeBand: { height: 6 },
  pauseBadge: { position: 'absolute', alignSelf: 'center', top: '45%', width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  bottom: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  info: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  premium: { backgroundColor: colors.accent, color: colors.onAccent, fontSize: 10, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5, overflow: 'hidden' },
  name: { flexShrink: 1, color: '#FFFFFF', fontSize: 20, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  meta: { color: 'rgba(255,255,255,0.8)', fontSize: 12 },
  cta: { flexDirection: 'row', gap: 6, backgroundColor: colors.accent, borderRadius: 999, minHeight: 44, minWidth: 88, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' },
  ctaTxt: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
});
