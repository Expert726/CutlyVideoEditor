import React, { useCallback, useState } from 'react';
import { ActivityIndicator, AppState, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/Ionicons';
import type { RootStackParamList } from '@core/navigation/routes';
import { loadGalleryExports, type ExportedVideo } from '@core/exports/library';
import { useThumbnails } from '@shared/media/useThumbnails';
import { colors, radius } from '@core/theme';

export default function ExportsScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [videos, setVideos] = useState<ExportedVideo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  useFocusEffect(useCallback(() => { let active = true; const refresh = () => { loadGalleryExports().then(items => { if (active) { setVideos(items); setError(null); } }).catch(e => { if (active) { setVideos([]); setError(e?.message ?? 'Could not load videos.'); } }); }; refresh(); const sub = AppState.addEventListener('change', state => { if (state === 'active') refresh(); }); return () => { active = false; sub.remove(); }; }, [refreshKey]));
  return <SafeAreaView style={styles.root} edges={['top']}><View style={styles.header}>{(nav.getState().type as string) !== 'tab' && nav.canGoBack() && <Pressable onPress={() => nav.goBack()} hitSlop={12} accessibilityLabel="Go back"><Icon name="chevron-back" size={28} color={colors.text}/></Pressable>}<Text style={styles.title}>Exported videos</Text></View>
    {error ? <View style={styles.empty}><Icon name="alert-circle-outline" size={36} color={colors.muted}/><Text style={styles.emptyTitle}>Can't load videos</Text><Text style={styles.muted}>{error}</Text><Pressable onPress={() => setRefreshKey(x => x + 1)}><Text style={styles.name}>Try again</Text></Pressable></View> : videos === null ? <ActivityIndicator color={colors.accent}/> : videos.length === 0 ? <View style={styles.empty}><Icon name="film-outline" size={36} color={colors.subtle}/><Text style={styles.emptyTitle}>No exports yet</Text><Text style={styles.muted}>Videos saved to your Cutly album appear here.</Text></View> : <ScrollView contentContainerStyle={styles.list}>{videos.map(video => <ExportRow key={video.uri} video={video} onPress={() => nav.navigate('ExportPlayer', { video, videos })}/>)}</ScrollView>}
  </SafeAreaView>;
}
function ExportRow({ video, onPress }: { video: ExportedVideo; onPress: () => void }) {
  const thumbs = useThumbnails(video.uri, 'video', video.durationMs);
  return <Pressable style={styles.card} onPress={onPress} accessibilityRole="button" accessibilityLabel={`Play ${video.name}`}><View style={styles.cover}>{thumbs[0] ? <Image source={{ uri: thumbs[0].startsWith('/') ? `file://${thumbs[0]}` : thumbs[0] }} style={StyleSheet.absoluteFill}/> : <Icon name="film-outline" size={25} color={colors.muted}/>}<View style={styles.play}><Icon name="play" size={14} color={colors.text}/></View></View><View style={styles.info}><Text style={styles.name} numberOfLines={1}>{video.name || 'Untitled'}</Text><Text style={styles.muted}>{new Date(video.createdAt).toLocaleDateString()}{video.height > 0 ? ` · ${video.height}p` : ''}{video.fps > 0 ? ` · ${video.fps} fps` : ''}</Text><Text style={styles.muted}>{Math.floor(video.durationMs / 60000)}:{String(Math.floor(video.durationMs / 1000) % 60).padStart(2, '0')}</Text></View><Icon name="chevron-forward" size={20} color={colors.muted}/></Pressable>;
}
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20 }, header: { height: 62, flexDirection: 'row', alignItems: 'center', gap: 12 }, title: { color: colors.text, fontSize: 24, fontWeight: '800' }, list: { gap: 10, paddingBottom: 24 }, empty: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: 24, alignItems: 'center', gap: 10 }, emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '700' }, muted: { color: colors.muted, fontSize: 12 }, card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, backgroundColor: colors.surface, borderRadius: radius.md }, cover: { width: 64, height: 80, backgroundColor: colors.surface3, borderRadius: radius.sm, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, play: { backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 20, width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }, info: { flex: 1, gap: 5 }, name: { color: colors.text, fontSize: 15, fontWeight: '700' } });
