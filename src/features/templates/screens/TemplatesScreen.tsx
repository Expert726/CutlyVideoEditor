import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@core/navigation/routes';
import { useOnline } from '@shared/net/useOnline';
import OfflineBanner from '@shared/ui/OfflineBanner';
import { loadTemplateCatalog } from '../catalog';
import { TEMPLATE_CATEGORIES, type TemplateEntry } from '@core/templates/types';
import { installedFile, installedTemplateIds } from '@core/templates/installed';
import { colors, radius } from '@core/theme';
import { builtInCard, builtInEventDate, isFlexibleTemplate } from '../data/builtIn';
import { fontFamily } from '@shared/fonts/fonts';

// T1 Templates: catalog grid (Firestore, cached for offline, bundled fallback), search,
// categories, "Downloaded". Tap → T2 preview.

const ALL = 'all';
const DOWNLOADED = 'downloaded';
const UPCOMING = 'upcoming';
const UPCOMING_DAYS = 45;
const DAY = 86400000;
type EventDate = { date: Date; approx: boolean };

/** "Today", "Tomorrow", "In 5 days", else "14 Aug" (≈ for Hijri estimates). */
function dateBadge({ date, approx }: EventDate): string {
  const now = new Date();
  const days = Math.round((date.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / DAY);
  const label = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days < 7 ? `In ${days} days` : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return approx ? `≈ ${label}` : label;
}
const sec = (ms: number) => `${Math.round(ms / 1000)}s`;

export default function TemplatesScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const params = useRoute().params as { filter?: string } | undefined;
  const { offline, checking, retry } = useOnline();
  const [list, setList] = useState<TemplateEntry[] | null>(null);
  const [installed, setInstalled] = useState<Set<string>>(new Set());
  const [cat, setCat] = useState<string>(ALL);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (params?.filter === DOWNLOADED) setCat(DOWNLOADED);
  }, [params?.filter]);

  const load = useCallback(() => {
    loadTemplateCatalog().then((r) => setList(r.templates)).catch(() => setList([]));
    installedTemplateIds().then(setInstalled);
  }, []);
  useFocusEffect(load);

  // Next date of every event template (computed once per catalog load).
  const dates = useMemo(() => {
    const m = new Map<string, EventDate>();
    for (const t of list ?? []) { const d = builtInEventDate(t.id); if (d) m.set(t.id, d); }
    return m;
  }, [list]);

  const q = query.trim().toLowerCase();
  const shown = useMemo(() => {
    const horizon = Date.now() + UPCOMING_DAYS * DAY;
    const out = (list ?? []).filter(
      (t) =>
        (cat === ALL ||
          (cat === DOWNLOADED ? installed.has(t.id) : cat === UPCOMING ? (dates.get(t.id)?.date.getTime() ?? Infinity) <= horizon : t.category === cat)) &&
        (!q || t.name.toLowerCase().includes(q) || t.category.toLowerCase().includes(q)),
    );
    // Upcoming: soonest first.
    return cat === UPCOMING ? out.sort((a, b) => dates.get(a.id)!.date.getTime() - dates.get(b.id)!.date.getTime()) : out;
  }, [list, cat, installed, dates, q]);

  return (
    <SafeAreaView style={styles.root}>
      <Text style={styles.h1}>Templates</Text>
      {offline && <OfflineBanner onRetry={() => { retry(); load(); }} checking={checking} />}
      <View style={styles.search}>
        <Icon name="search" size={18} color={colors.muted} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Search templates" placeholderTextColor={colors.subtle} style={styles.searchInput} />
      </View>
      <Pressable style={styles.feedBanner} onPress={() => nav.navigate('TemplateFeed', { startId: 'scene-neon-city-02' })}>
        <Icon name="play-circle" size={26} color={colors.onAccent} />
        <View style={styles.feedText}>
          <Text style={styles.feedTitle}>Swipe through templates</Text>
          <Text style={styles.feedSub}>Full-screen previews · new: Neon City // 02</Text>
        </View>
        <Icon name="chevron-forward" size={20} color={colors.onAccent} />
      </Pressable>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {[{ id: ALL, name: 'All' }, { id: UPCOMING, name: 'Upcoming' }, { id: DOWNLOADED, name: `Downloaded (${installed.size})` }, ...TEMPLATE_CATEGORIES].map((c) => (
            <Pressable key={c.id} onPress={() => setCat(c.id)} style={[styles.chip, cat === c.id && styles.chipOn]}>
              <Text style={[styles.chipTxt, cat === c.id && styles.chipTxtOn]}>{c.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      {list === null ? (
        <ActivityIndicator color={colors.accent} style={styles.loading} />
      ) : shown.length === 0 ? (
        <View style={styles.empty}>
          <Icon name="albums-outline" size={34} color={colors.subtle} />
          <Text style={styles.emptyTitle}>{cat === DOWNLOADED ? 'No downloaded templates' : cat === UPCOMING ? 'No events coming up' : list.length === 0 ? 'No templates yet' : 'Nothing found'}</Text>
          <Text style={styles.muted}>{cat === DOWNLOADED ? 'Templates you use will be available here offline.' : list.length === 0 ? 'New templates appear here when you are online.' : 'Try another search or category.'}</Text>
        </View>
      ) : (
        // Virtualised: hundreds of templates stay smooth on low-end phones.
        <FlatList
          data={shown}
          key={cat}
          keyExtractor={(t) => t.id}
          numColumns={2}
          style={styles.list}
          contentContainerStyle={styles.grid}
          initialNumToRender={6}
          windowSize={5}
          removeClippedSubviews
          renderItem={({ item: t }) => (
            <Card t={t} when={dates.get(t.id)} isLocal={installed.has(t.id)} offline={offline} onPress={() => nav.navigate('TemplatePreview', { entry: t })} />
          )}
        />
      )}
    </SafeAreaView>
  );
}

function Card({ t, when, isLocal, offline, onPress }: { t: TemplateEntry; when?: EventDate; isLocal: boolean; offline: boolean; onPress: () => void }) {
  const [cover, setCover] = useState(t.coverUrl);
  useEffect(() => {
    if (isLocal) installedFile(t.id, 'cover.jpg').then((u) => u && setCover(u)); // works offline
  }, [isLocal, t.id]);
  const unavailable = offline && !isLocal;
  const design = builtInCard(t.id);
  return (
    <Pressable style={[styles.card, unavailable && styles.faded]} onPress={onPress}>
      <View style={styles.cover}>
        {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} /> : null}
        {design && (
          <View style={styles.sampleCover}>
            <Text numberOfLines={2} style={[styles.sampleTitle, { fontFamily: fontFamily(design.font), color: design.accent }]}>{design.title}</Text>
            <Text numberOfLines={1} style={styles.sampleCaption}>{design.sub}</Text>
          </View>
        )}
        {t.premium && <Text style={styles.premium}>Premium</Text>}
        {!t.premium && (isLocal || unavailable) && <Text style={styles.availability}>{isLocal ? '✓ Offline' : 'Needs internet'}</Text>}
        {when && <Text style={styles.date}>{dateBadge(when)}</Text>}
        <Text style={styles.dur}>{sec(t.durationMs)}</Text>
      </View>
      <Text numberOfLines={1} style={styles.name}>{t.name}</Text>
      <Text style={styles.meta}>
        {isFlexibleTemplate(t.id) ? '1+ photos or videos' : `${t.slotCount} clip${t.slotCount === 1 ? '' : 's'}`}
        {isLocal ? <Text style={styles.ok}>  ✓ Offline</Text> : unavailable ? <Text>  · Needs internet</Text> : null}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16, paddingTop: 16 },
  h1: { color: colors.text, fontSize: 24, fontWeight: '700', marginBottom: 8 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: radius.sm, paddingHorizontal: 12, minHeight: 44 },
  searchInput: { flex: 1, color: colors.text, fontSize: 15 },
  feedBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.accent, borderRadius: radius.md, paddingHorizontal: 14, minHeight: 56, marginTop: 10 },
  feedText: { flex: 1 },
  feedTitle: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
  feedSub: { color: colors.onAccent, fontSize: 12, opacity: 0.8 },
  chips: { gap: 8, paddingVertical: 12 },
  chip: { paddingHorizontal: 14, minHeight: 36, justifyContent: 'center', borderRadius: 999, backgroundColor: colors.surface3 },
  chipOn: { backgroundColor: colors.accent },
  chipTxt: { color: colors.text, fontWeight: '600', fontSize: 13 },
  chipTxtOn: { color: colors.onAccent },
  loading: { marginTop: 40 },
  empty: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border, borderRadius: radius.md, padding: 22, alignItems: 'center', gap: 8, marginTop: 8 },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  muted: { color: colors.muted, textAlign: 'center' },
  list: { marginHorizontal: -6 },
  grid: { paddingBottom: 24 },
  card: { width: '50%', padding: 6, gap: 4 },
  faded: { opacity: 0.45 },
  cover: { aspectRatio: 9 / 16, borderRadius: radius.md, backgroundColor: colors.surface3, overflow: 'hidden' },
  sampleCover: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.18)', padding: 12, alignItems: 'center', justifyContent: 'center', gap: 8 },
  sampleTitle: { fontSize: 26, textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 8 },
  sampleCaption: { color: colors.text, fontSize: 9, fontWeight: '700', letterSpacing: 2, textAlign: 'center' },
  premium: { position: 'absolute', top: 8, left: 8, backgroundColor: colors.accent, color: colors.onAccent, fontSize: 10, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  availability: { position: 'absolute', top: 8, left: 8, backgroundColor: colors.surface2, color: colors.text, fontSize: 10, fontWeight: '700', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },
  date: { position: 'absolute', bottom: 8, left: 8, color: colors.onAccent, backgroundColor: colors.accent, fontSize: 10, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  dur: { position: 'absolute', bottom: 8, right: 8, color: colors.text, fontSize: 11, fontWeight: '700', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 6, borderRadius: 6, overflow: 'hidden' },
  name: { color: colors.text, fontSize: 14, fontWeight: '600' },
  meta: { color: colors.muted, fontSize: 12 },
  ok: { color: colors.audioTrack, fontWeight: '700' },
});
