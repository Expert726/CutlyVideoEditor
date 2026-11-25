import React, { useCallback, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import type { RootStackParamList } from '@core/navigation/routes';
import CutlyPreview, { type PreviewHandle, type PreviewStatus } from '@core/engine/CutlyPreview';
import type { Project, Ratio } from '@core/project/types';
import { colors } from '@core/theme';

const clock = (ms: number) => { const seconds = Math.floor(Math.max(0, ms) / 1000); return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`; };

export default function ExportPlayerScreen() {
  const nav = useNavigation();
  const params = useRoute<RouteProp<RootStackParamList, 'ExportPlayer'>>().params;
  const playlist = params.videos?.length ? params.videos : [params.video];
  const [index, setIndex] = useState(() => Math.max(0, playlist.findIndex(v => v.uri === params.video.uri)));
  const video = playlist[index];
  const player = useRef<PreviewHandle>(null);
  const started = useRef(false);
  const focused = useRef(true);
  const [status, setStatus] = useState<PreviewStatus>({ positionMs: 0, durationMs: 0, playing: false });
  const [error, setError] = useState(false);
  const [scrub, setScrub] = useState<number | null>(null);
  const width = useRef(1);
  const duration = status.durationMs || video.durationMs;
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const positionRef = useRef(0);
  const pan = useMemo(() => {
    const update = (x: number) => { const next = Math.round(Math.max(0, Math.min(1, x / width.current)) * durationRef.current); positionRef.current = next; setScrub(next); };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: e => { player.current?.setScrubbing(true); update(e.nativeEvent.locationX); },
      onPanResponderMove: e => update(e.nativeEvent.locationX),
      onPanResponderRelease: () => { player.current?.seekTo(positionRef.current); player.current?.setScrubbing(false); setScrub(null); },
      onPanResponderTerminate: () => { player.current?.setScrubbing(false); setScrub(null); },
    });
  }, []);
  useFocusEffect(useCallback(() => { focused.current = true; return () => { focused.current = false; player.current?.pause(); }; }, []));
  const project = useMemo<Project>(() => ({ version: 2, id: 'export-playback', name: video.name, ratio: video.ratio as Ratio, createdAt: 0, updatedAt: 0, export: { height: 720, fps: 30 }, tracks: { video: [{ id: 'video', kind: 'video', uri: video.uri, startMs: 0, endMs: video.durationMs, sourceDurationMs: video.durationMs }], text: [], stickers: [], audio: [] } }), [video]);
  const position = scrub ?? status.positionMs;
  const progress = Math.min(1, Math.max(0, position / (duration || 1)));
  const seek = (delta: number) => player.current?.seekTo(Math.max(0, Math.min(duration, status.positionMs + delta)));
  const toggle = () => { if (status.playing) player.current?.pause(); else { if (duration > 0 && status.positionMs >= duration - 100) player.current?.seekTo(0); player.current?.play(); } };
  const changeVideo = (offset: number) => {
    if (playlist.length === 1) { player.current?.seekTo(0); player.current?.play(); return; }
    started.current = false;
    setError(false);
    setScrub(null);
    setStatus({ positionMs: 0, durationMs: 0, playing: false });
    setIndex(i => (i + offset + playlist.length) % playlist.length);
  };
  return <SafeAreaView style={styles.root}>
    <View style={styles.header}><Pressable onPress={() => nav.goBack()} hitSlop={12} accessibilityLabel="Go back"><Icon name="chevron-back" size={26} color={colors.text}/></Pressable><View style={styles.headerInfo}><Text style={styles.title} numberOfLines={1}>{video.name || 'Exported video'}</Text><Text style={styles.headerSub}>EXPORTED VIDEO</Text></View></View>
    <View style={styles.stage}>{error ? <View style={styles.error}><Icon name="alert-circle-outline" size={36} color={colors.muted}/><Text style={styles.note}>This video could not be opened. It may have been removed from your gallery.</Text></View> : <CutlyPreview key={video.uri} ref={player} project={project} style={StyleSheet.absoluteFill} onStatus={s => { setStatus(s); if (!started.current && focused.current && s.durationMs > 0) { started.current = true; player.current?.play(); } }} onEnded={() => changeVideo(1)} onError={() => setError(true)}/>}</View>
    <View style={styles.controls}>
      <View style={styles.times}><Text style={styles.time}>{clock(position)}</Text><Text style={styles.time}>{clock(duration)}</Text></View>
      <View style={styles.scrubHit} onLayout={e => { width.current = e.nativeEvent.layout.width || 1; }} {...(error ? {} : pan.panHandlers)} accessibilityRole="adjustable" accessibilityLabel="Video position" accessibilityValue={{ min: 0, max: Math.round(duration / 1000), now: Math.round(position / 1000) }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={e => seek(e.nativeEvent.actionName === 'increment' ? 10000 : -10000)}><View style={styles.track}><View style={[styles.fill, { width: `${progress * 100}%` }]}/></View><View style={[styles.knob, { left: `${progress * 100}%` }]}/></View>
      <View style={styles.buttons}><Pressable onPress={() => changeVideo(-1)} accessibilityLabel="Previous video" hitSlop={8}><Icon name="play-skip-back" size={25} color={colors.text}/></Pressable><Pressable disabled={error} onPress={() => seek(-10000)} accessibilityLabel="Back 10 seconds" hitSlop={8}><Icon name="play-back" size={22} color={colors.text}/><Text style={styles.skipLabel}>10 SEC</Text></Pressable><Pressable disabled={error} onPress={toggle} accessibilityRole="button" accessibilityLabel={status.playing ? 'Pause' : 'Play'} style={styles.play}><Icon name={status.playing ? 'pause' : 'play'} size={27} color={colors.onAccent}/></Pressable><Pressable disabled={error} onPress={() => seek(10000)} accessibilityLabel="Forward 10 seconds" hitSlop={8}><Icon name="play-forward" size={22} color={colors.text}/><Text style={styles.skipLabel}>10 SEC</Text></Pressable><Pressable onPress={() => changeVideo(1)} accessibilityLabel="Next video" hitSlop={8}><Icon name="play-skip-forward" size={25} color={colors.text}/></Pressable></View>
    </View>
  </SafeAreaView>;
}
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.bg }, header: { height: 64, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 12 }, headerInfo: { flex: 1 }, title: { color: colors.text, fontSize: 17, fontWeight: '700' }, headerSub: { color: colors.muted, fontSize: 10, letterSpacing: 1, marginTop: 3, fontWeight: '700' }, stage: { flex: 1, backgroundColor: '#000', justifyContent: 'center' }, error: { alignItems: 'center', gap: 12, padding: 28 }, controls: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 20 }, times: { flexDirection: 'row', justifyContent: 'space-between' }, time: { color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'] }, scrubHit: { height: 32, justifyContent: 'center' }, track: { height: 4, backgroundColor: colors.border, borderRadius: 4, overflow: 'hidden' }, fill: { height: 4, backgroundColor: colors.accent }, knob: { position: 'absolute', width: 12, height: 12, borderRadius: 6, backgroundColor: colors.accent, marginLeft: -6 }, buttons: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 5 }, play: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }, skipLabel: { color: colors.muted, fontSize: 9, fontWeight: '700', textAlign: 'center', marginTop: 3 }, note: { color: colors.muted, textAlign: 'center', fontSize: 13, lineHeight: 19 } });
