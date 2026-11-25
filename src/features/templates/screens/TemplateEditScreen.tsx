import React, { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@core/navigation/routes';
import CutlyPreview, { type PreviewHandle, type PreviewStatus } from '@core/engine/CutlyPreview';
import { useProject } from '@core/project/projectStore';
import { useAutoSave } from '@core/project/useAutoSave';
import { pickMedia } from '@shared/media/pickMedia';
import { pickAudio } from '@core/engine/VideoEngine';
import { SCENE_MAX_MS, canvasAspectOf, fillScale, fitsSlot, placeAcross, slotSourceMs, type SlotMedia } from '../fill';
import SegmentPicker from '../components/SegmentPicker';
import { useThumbnails } from '@shared/media/useThumbnails';
import { slotClips } from '@core/templates/recipe';
import MusicSheet from '@shared/content/MusicSheet';
import { showAlert } from '@shared/ui/AppAlert';
import { projectLengthMs, type Clip } from '@core/project/types';
import { colors, radius } from '@core/theme';

// T4 Quick edit: a normal project made from the template. Replace / trim / crop a slot, edit the
// editable texts, change music, then Export or open it in the full Editor (same engine).

export default function TemplateEditScreen() {
  useAutoSave(); // a filled template is a draft like any project
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const project = useProject((s) => s.project);
  const { updateText, updateClips, setClipVolume, updateAudio } = useProject.getState();
  const preview = useRef<PreviewHandle>(null);
  const [status, setStatus] = useState<PreviewStatus>({ positionMs: 0, durationMs: 0, playing: false });
  const [sheet, setSheet] = useState<null | { kind: 'music' }>(null);
  /** uri of the media item whose start is being chosen. */
  const [trimUri, setTrimUri] = useState<string | null>(null);
  const aspect = canvasAspectOf(project);
  const slots = slotClips(project);
  const items = mediaItems(slots);
  const texts = project.tracks.text.filter((t) => t.editable);
  // "Show text" (on by default): hides / shows the template's texts without deleting them.
  const textsOn = texts.some((t) => !t.hidden);
  const setTextsOn = (on: boolean) => texts.forEach((t) => updateText(t.id, { hidden: on ? undefined : true }));

  // Media = what the user added (one entry per photo / video, however many scenes use it).
  const itemActions = (it: MediaItem) =>
    showAlert(`Clip ${it.n}`, it.media.kind === 'video' ? `${(it.media.sourceDurationMs / 1000).toFixed(1)}s video` : 'Photo', [
      { text: 'Replace', onPress: () => replace(it) },
      ...(it.media.kind === 'video' && it.media.sourceDurationMs > slotSourceMs(it.scenes[0]) ? [{ text: 'Choose part', onPress: () => setTrimUri(it.media.uri) }] : []),
      { text: isFill(it.scenes[0]) ? 'Show whole picture (Fit)' : 'Fill the frame (crop)', onPress: () => toggleFit(it) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  const replace = async (it: MediaItem) => {
    const [m] = await pickMedia();
    if (!m) return;
    if (!it.scenes.every((c) => fitsSlot(c.slot!.kind, m))) return showAlert('Wrong media type', `This needs a ${it.scenes[0].slot!.kind}.`);
    updateClips(placeAcross(it.scenes, m, aspect));
  };
  /** New start inside the video: every scene using it continues part after part from there. */
  const retrim = (it: MediaItem, startMs: number) =>
    updateClips(placeAcross(it.scenes, { ...it.media, startMs }, aspect).map((c, i) => ({ ...c, transform: it.scenes[i].transform })));
  // Change music = the new track replaces the template's music (voiceovers you record are kept).
  const musicBefore = useRef<string[]>([]);
  const openMusic = () => {
    musicBefore.current = useProject.getState().project.tracks.audio.filter((a) => a.name !== 'Voiceover').map((a) => a.id);
    setSheet({ kind: 'music' });
  };
  const closeMusic = () => {
    const st = useProject.getState();
    const added = st.project.tracks.audio.filter((a) => !musicBefore.current.includes(a.id) && a.name !== 'Voiceover');
    if (added.length) {
      for (const id of musicBefore.current) {
        st.select({ kind: 'audio', id });
        st.deleteSelection();
      }
    }
    setSheet(null);
  };
  const pickMusicFile = async () => {
    try {
      const a = await pickAudio();
      if (!a) return;
      useProject.getState().addAudio({ uri: a.uri, name: a.name, startMs: 0, volume: 1, sourceStartMs: 0, sourceEndMs: Math.min(a.durationMs, projectLengthMs(project)) });
    } catch (e: any) {
      showAlert("Couldn't add that audio", e?.message ?? String(e));
    }
  };
  // Sound: the template's music and the sound of the user's videos, each on / off.
  const music = project.tracks.audio.filter((a) => a.name !== 'Voiceover');
  const videos = project.tracks.video.filter((c) => c.kind === 'video' && !c.audioDetached);
  const musicOn = music.some((a) => a.volume > 0);
  const videoSoundOn = videos.some((c) => (c.volume ?? 1) > 0);
  const setMusicOn = (on: boolean) => music.forEach((a) => updateAudio(a.id, { volume: on ? 1 : 0 }, false));
  const setVideoSoundOn = (on: boolean) => videos.forEach((c) => setClipVolume(c.id, on ? 1 : 0, false));
  // Play from the start again when the preview is at (or next to) the end.
  const togglePlay = () => {
    if (status.playing) return preview.current?.pause();
    const total = status.durationMs || projectLengthMs(project);
    if (status.positionMs >= total - 100) preview.current?.seekTo(0);
    preview.current?.play();
  };
  const isFill = (c: Clip) => (c.transform?.scale ?? 1) > 1.001;
  const toggleFit = (it: MediaItem) => {
    const fill = !isFill(it.scenes[0]);
    updateClips(it.scenes.map((c) => ({ ...c, transform: { ...(c.transform ?? { rotation: 0 }), scale: fill ? fillScale(c.sourceAspectRatio, aspect) : 1, x: 0, y: 0, rotation: c.transform?.rotation ?? 0 } })));
  };


  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={() => nav.goBack()} hitSlop={12} style={styles.icon}><Icon name="chevron-back" size={26} color={colors.text} /></Pressable>
        <Text numberOfLines={1} style={styles.title}>{project.name}</Text>
        <Pressable onPress={() => { preview.current?.pause(); nav.navigate('Export'); }} style={styles.export}><Text style={styles.exportTxt}>Export</Text></Pressable>
      </View>

      <View style={styles.stage}>
        <View style={[styles.previewBox, { aspectRatio: aspect }]}>
          <CutlyPreview ref={preview} project={project} style={StyleSheet.absoluteFill} onStatus={setStatus}
            // Loop like the template preview: back to the start and keep playing.
            onEnded={() => { preview.current?.seekTo(0); preview.current?.play(); }}
            onError={(m) => console.warn('[template preview]', m)} />
        </View>
      </View>
      <View style={styles.transport}>
        <Pressable onPress={togglePlay} hitSlop={10} accessibilityLabel={status.playing ? 'Pause' : 'Play'}>
          <Icon name={status.playing ? 'pause' : 'play'} size={30} color={colors.text} />
        </Pressable>
        <Text style={styles.time}>{(status.positionMs / 1000).toFixed(1)}s / {(projectLengthMs(project) / 1000).toFixed(1)}s</Text>
      </View>

      {sheet?.kind === 'music' ? (
        <MusicSheet positionMs={0} totalMs={projectLengthMs(project)} onPickFile={pickMusicFile} onRecording={(r) => (r ? preview.current?.play() : preview.current?.pause())} onClose={closeMusic} />
      ) : (
        <ScrollView style={styles.panel} contentContainerStyle={styles.panelInner} keyboardShouldPersistTaps="handled">
          <Text style={styles.section}>Media</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.slots}>
            {items.map((it) => <ItemTile key={it.media.uri} item={it} onPress={() => itemActions(it)} />)}
          </ScrollView>
          {texts.length > 0 && (
            <View style={styles.row}>
              <Icon name={textsOn ? 'text-outline' : 'eye-off-outline'} size={20} color={colors.text} />
              <Text style={styles.rowTxt}>Show text</Text>
              <Switch value={textsOn} onValueChange={setTextsOn}
                trackColor={{ false: colors.surface3, true: colors.accent }} thumbColor={colors.text} accessibilityLabel="Show text" />
            </View>
          )}
          {textsOn && texts.map((t) => (
            <TextInput key={t.id} defaultValue={t.text} onEndEditing={(e) => updateText(t.id, { text: e.nativeEvent.text || ' ' })} style={styles.input} placeholderTextColor={colors.subtle} />
          ))}
          <Text style={styles.section}>Sound</Text>
          <View style={styles.row}>
            <Icon name={musicOn ? 'musical-notes-outline' : 'volume-mute-outline'} size={20} color={colors.text} />
            <Text style={styles.rowTxt}>Template music</Text>
            <Switch value={musicOn} disabled={!music.length} onValueChange={setMusicOn}
              trackColor={{ false: colors.surface3, true: colors.accent }} thumbColor={colors.text} accessibilityLabel="Template music" />
          </View>
          <View style={styles.row}>
            <Icon name={videoSoundOn ? 'videocam-outline' : 'volume-mute-outline'} size={20} color={colors.text} />
            <View style={styles.flex}>
              <Text style={styles.rowTxtPlain}>Video sound</Text>
              {!videos.length && <Text style={styles.rowNote}>No videos in this project</Text>}
            </View>
            <Switch value={videoSoundOn} disabled={!videos.length} onValueChange={setVideoSoundOn}
              trackColor={{ false: colors.surface3, true: colors.accent }} thumbColor={colors.text} accessibilityLabel="Video sound" />
          </View>
          <Pressable style={styles.row} onPress={openMusic}>
            <Icon name="musical-notes-outline" size={20} color={colors.text} />
            <Text style={styles.rowTxt}>Change music</Text>
            <Text style={styles.rowNote}>{project.tracks.audio[0]?.name ?? 'None'}</Text>
          </Pressable>
          <Pressable style={styles.secondary} onPress={() => { preview.current?.pause(); nav.replace('Editor'); }}>
            <Text style={styles.secondaryTxt}>Open in full editor</Text>
          </Pressable>
        </ScrollView>
      )}
      {trimUri && items.find((it) => it.media.uri === trimUri) && (() => {
        const it = items.find((x) => x.media.uri === trimUri)!;
        return (
          <SegmentPicker
            visible
            slotIndex={it.n}
            needMs={Math.min(it.media.sourceDurationMs, SCENE_MAX_MS, it.scenes.reduce((sum, c) => sum + slotSourceMs(c), 0))}
            media={it.media}
            onClose={() => setTrimUri(null)}
            onDone={(startMs) => { retrim(it, startMs); setTrimUri(null); }}
            onReplace={() => { setTrimUri(null); replace(it); }}
          />
        );
      })()}
    </SafeAreaView>
  );
}

interface MediaItem {
  /** 1-based, in order of first use. */
  n: number;
  /** The media as added (start = where its first scene starts). */
  media: SlotMedia;
  /** Every scene that shows it, in timeline order. */
  scenes: Clip[];
}

/** Groups template scenes by the media they show (same file = same item). */
function mediaItems(slots: Clip[]): MediaItem[] {
  const out: MediaItem[] = [];
  for (const c of slots) {
    const found = out.find((it) => it.media.uri === c.uri);
    if (found) { found.scenes.push(c); continue; }
    out.push({
      n: out.length + 1,
      media: { kind: c.kind, uri: c.uri, startMs: c.startMs, endMs: c.endMs, sourceDurationMs: c.sourceDurationMs, sourceAspectRatio: c.sourceAspectRatio },
      scenes: [c],
    });
  }
  return out;
}

function ItemTile({ item, onPress }: { item: MediaItem; onPress: () => void }) {
  const isVideo = item.media.kind === 'video';
  const thumbs = useThumbnails(isVideo ? item.media.uri : '', 'video', item.media.sourceDurationMs);
  const at = isVideo && thumbs.length ? Math.min(thumbs.length - 1, Math.floor(((item.media.startMs ?? 0) / Math.max(1, item.media.sourceDurationMs)) * thumbs.length)) : 0;
  const src = isVideo ? thumbs[at] : item.media.uri;
  const count = item.scenes.length;
  return (
    <Pressable style={styles.item} onPress={onPress} accessibilityLabel={`Clip ${item.n}, used in ${count} scenes`}>
      <View style={styles.itemThumb}>
        {src ? <Image source={{ uri: src }} style={StyleSheet.absoluteFill} /> : <Icon name={isVideo ? 'videocam-outline' : 'image-outline'} size={20} color={colors.muted} />}
        {isVideo && <Icon name="videocam" size={11} color={colors.text} style={styles.itemKind} />}
      </View>
      <Text style={styles.slotTxt}>Clip {item.n}</Text>
      <Text style={styles.itemSub}>{isVideo ? `${(item.media.sourceDurationMs / 1000).toFixed(1)}s` : 'Photo'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', height: 56, paddingHorizontal: 12, gap: 8 },
  icon: { width: 44, height: 44, justifyContent: 'center' },
  title: { flex: 1, color: colors.text, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  export: { backgroundColor: colors.accent, borderRadius: radius.sm, paddingHorizontal: 14, minHeight: 38, justifyContent: 'center' },
  exportTxt: { color: colors.onAccent, fontWeight: '700' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  previewBox: { height: '100%', maxWidth: '100%', backgroundColor: '#000', overflow: 'hidden', borderRadius: radius.sm },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, height: 52 },
  time: { color: colors.muted, fontVariant: ['tabular-nums'] },
  panel: { maxHeight: 300, backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  panelInner: { padding: 16, gap: 10 },
  section: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  slots: { gap: 8 },
  slot: { minWidth: 76, minHeight: 56, borderRadius: radius.sm, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center', gap: 2 },
  slotTxt: { color: colors.text, fontSize: 12, fontWeight: '600' },
  input: { minHeight: 44, borderRadius: radius.sm, backgroundColor: colors.surface3, color: colors.text, paddingHorizontal: 12, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  rowTxt: { color: colors.text, fontSize: 15, flex: 1 },
  rowTxtPlain: { color: colors.text, fontSize: 15 },
  flex: { flex: 1 },
  rowNote: { color: colors.muted, fontSize: 13 },
  secondary: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  secondaryTxt: { color: colors.text, fontWeight: '600' },
  item: { width: 76, alignItems: 'center', gap: 3 },
  itemThumb: { width: 60, height: 80, borderRadius: radius.sm, backgroundColor: colors.surface3, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  itemKind: { position: 'absolute', left: 4, bottom: 4, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 6, padding: 2, overflow: 'hidden' },
  itemSub: { color: colors.muted, fontSize: 11 },
});
