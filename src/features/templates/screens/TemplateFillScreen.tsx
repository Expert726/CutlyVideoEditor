import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@core/navigation/routes';
import { pickMedia } from '@shared/media/pickMedia';
import { SCENE_MAX_MS, fillBuiltInTemplate, fillTemplate, fitsSlot, slotSourceMs, spreadOverSlots, useTemplateSession, type SlotMedia } from '../fill';
import SegmentPicker from '../components/SegmentPicker';
import { slotClips } from '@core/templates/recipe';
import { useThumbnails } from '@shared/media/useThumbnails';
import { useProject } from '@core/project/projectStore';
import { removeBackground } from '@core/engine/VideoEngine';
import { showAlert } from '@shared/ui/AppAlert';
import { colors, radius } from '@core/theme';
import { isBuiltInTemplate } from '../data/builtIn';
import type { Project } from '@core/project/types';

// T3 Add media: one tile per slot (kind + length from the recipe). Tap a slot to fill it, or
// "Add all" to fill the slots in order. Next → T4 Quick edit with a normal project.

const sec = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
const KIND_LABEL = { photo: 'Photo', video: 'Video', any: 'Photo or video' } as const;

export default function TemplateFillScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { entry, template } = useTemplateSession();
  const [media, setMedia] = useState<Record<number, SlotMedia>>({});
  /** Slot position whose video part is being chosen. */
  const [editing, setEditing] = useState<number | null>(null);
  if (!template || !entry) return null;
  // Built-in templates take any number of items (always 15 s); downloaded ones have fixed slots.
  if (isBuiltInTemplate(entry.id)) return <BuiltInFill template={template} name={entry.name} />;
  const slots = slotClips(template);
  const filled = slots.filter((c) => media[c.slot!.index]).length;

  const report = (rejected: number[], tooShort: number[]) => {
    if (rejected.length) showAlert('Wrong media type', `Slot ${rejected.join(', ')} needs a ${slots.find((c) => c.slot!.index === rejected[0])!.slot!.kind}.`);
    if (tooShort.length) showAlert('Video too short', `Choose a video at least ${sec(slots.find(c => c.slot!.index === tooShort[0])!.slot!.lengthMs)} long for slot ${tooShort.join(', ')}.`);
  };
  /** Fills the empty slots; one long video is split into parts across several slots. */
  const spread = (picked: SlotMedia[]) => {
    const empty = slots.filter((c) => !media[c.slot!.index]);
    const { assigned, rejected, tooShort } = spreadOverSlots(empty, picked);
    setMedia((old) => ({ ...old, ...assigned }));
    report(rejected, tooShort);
  };
  const assign = (picked: SlotMedia[], startAt?: number) => {
    const next = { ...media };
    let i = startAt ?? 0;
    const rejected: number[] = [];
    const tooShort: number[] = [];
    for (const m of picked) {
      // next slot that is still empty (or the tapped slot)
      while (i < slots.length && startAt === undefined && next[slots[i].slot!.index]) i++;
      const s = slots[i];
      if (!s) break;
      if (m.kind === 'video' && m.sourceDurationMs < s.slot!.lengthMs) tooShort.push(s.slot!.index);
      else if (fitsSlot(s.slot!.kind, m)) next[s.slot!.index] = m;
      else rejected.push(s.slot!.index);
      i++;
      if (startAt !== undefined) break;
    }
    setMedia(next);
    report(rejected, tooShort);
  };
  /**
   * Tapped slot. Several items → spread from this slot onward. One video with footage to spare →
   * it goes in this slot, then Cutly offers to continue it into the following empty slots.
   */
  const pickFor = async (slotPos: number) => {
    const picked = await pickMedia();
    if (!picked.length) return;
    const target = slots[slotPos];
    const following = slots.filter((c, k) => k > slotPos && !media[c.slot!.index]);
    if (picked.length > 1) {
      const { assigned, rejected, tooShort } = spreadOverSlots([target, ...following], picked);
      setMedia((old) => ({ ...old, ...assigned }));
      return report(rejected, tooShort);
    }
    assign(picked, slotPos);
    const m = picked[0];
    if (m.kind !== 'video' || !following.length) return;
    const plan = spreadOverSlots([target, ...following], [m]);
    const more = Object.keys(plan.assigned).length - 1;
    if (more < 1) return;
    showAlert(
      'Use the rest of this video?',
      `This video is ${sec(m.sourceDurationMs)} long. Cutly can split it into the next ${more} empty slot${more === 1 ? '' : 's'}, one part after another.`,
      [
        { text: 'Just this slot', style: 'cancel' },
        { text: `Fill ${more} more`, onPress: () => setMedia((old) => ({ ...old, ...plan.assigned })) },
      ],
    );
  };
  const pickAll = async () => spread(await pickMedia());
  // A filled video slot opens "choose part"; anything else picks media.
  const tap = (i: number) => {
    const m = media[slots[i].slot!.index];
    if (m?.kind === 'video') setEditing(i);
    else pickFor(i);
  };

  const next = () => {
    useProject.getState().setProject(fillTemplate(template, media), true);
    nav.replace('TemplateEdit');
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={() => nav.goBack()} hitSlop={12} style={styles.icon}><Icon name="close" size={26} color={colors.text} /></Pressable>
        <Text numberOfLines={1} style={styles.title}>{entry.name}</Text>
        <Text style={styles.count}>{filled}/{slots.length}</Text>
      </View>
      <Text style={styles.note}>Add media to each slot. One long video is split across the slots, tap a video slot to choose which part plays.</Text>
      <ScrollView contentContainerStyle={styles.grid}>
        {slots.map((c, i) => (
          <SlotTile key={c.id} index={c.slot!.index} kind={c.slot!.kind} lengthMs={c.slot!.lengthMs} media={media[c.slot!.index]} onPress={() => tap(i)} />
        ))}
      </ScrollView>
      {filled < slots.length ? (
        <Pressable style={styles.cta} onPress={pickAll}><Text style={styles.ctaTxt}>Add all at once</Text></Pressable>
      ) : (
        <Pressable style={styles.cta} onPress={next}><Text style={styles.ctaTxt}>Next</Text></Pressable>
      )}
      {editing !== null && media[slots[editing].slot!.index] && (
        <SegmentPicker
          visible
          slotIndex={slots[editing].slot!.index}
          needMs={slotSourceMs(slots[editing])}
          media={media[slots[editing].slot!.index]}
          onClose={() => setEditing(null)}
          onDone={(startMs) => {
            const index = slots[editing].slot!.index;
            setMedia((old) => ({ ...old, [index]: { ...old[index], startMs } }));
            setEditing(null);
          }}
          onReplace={() => {
            const pos = editing;
            setEditing(null);
            pickFor(pos);
          }}
        />
      )}
    </SafeAreaView>
  );
}

/**
 * Built-in templates: any number of photos / videos (1 is enough). The template's styles apply
 * to whatever is added and the result is always the full 15 s (see fillBuiltInTemplate).
 */
function BuiltInFill({ template, name }: { template: Project; name: string }) {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [items, setItems] = useState<SlotMedia[]>([]);
  const [trim, setTrim] = useState<number | null>(null);
  // Frame templates: cut the person out of each photo and place them on the template's background.
  const cutoutBg = template.template?.cutoutBackground;
  const [cutout, setCutout] = useState(true);
  const [working, setWorking] = useState(false);
  const result = useMemo(() => {
    if (!items.length) return null;
    try {
      const p = fillBuiltInTemplate(template, items);
      return { project: p, ms: p.tracks.video.reduce((sum, c) => sum + c.slot!.lengthMs, 0), scenes: p.tracks.video.length };
    } catch (e: any) {
      return { error: e?.message ?? 'These items do not fit this template.' };
    }
  }, [template, items]);
  const add = async () => {
    try {
      const picked = await pickMedia();
      if (picked.length) setItems((old) => [...old, ...picked]);
    } catch (e: any) { showAlert("Couldn't select media", e?.message ?? 'Please try again.'); }
  };
  const replace = async (index: number) => {
    try {
      const [item] = await pickMedia();
      if (item) setItems((old) => old.map((m, i) => (i === index ? item : m)));
    } catch (e: any) { showAlert("Couldn't select media", e?.message ?? 'Please try again.'); }
  };
  // Video → choose which part (up to 15 s) is used; photo → replace.
  const tap = (i: number) => (items[i].kind === 'video' && items[i].sourceDurationMs > 0 ? setTrim(i) : replace(i));
  const used = (m: SlotMedia) => (m.kind === 'video' ? `${sec(Math.min(SCENE_MAX_MS, m.sourceDurationMs - (m.startMs ?? 0)))}` : 'Photo');
  const next = async () => {
    if (!result || 'error' in result || working) return;
    let project = result.project;
    if (cutoutBg && cutout) {
      setWorking(true);
      let failed = 0;
      try {
        const cut = new Map<string, string>();
        for (const m of items) {
          if (m.kind !== 'image' || cut.has(m.uri)) continue;
          try { cut.set(m.uri, await removeBackground(m.uri, cutoutBg)); } catch { failed += 1; }
        }
        if (cut.size) {
          project = fillBuiltInTemplate(template, items.map((m) => (cut.has(m.uri) ? { ...m, uri: cut.get(m.uri)!, sourceAspectRatio: 9 / 16 } : m)));
        }
      } catch (e: any) {
        showAlert("Couldn't remove the background", e?.message ?? 'Your photos are used as they are.');
      } finally {
        setWorking(false);
      }
      if (failed) showAlert('Background not removed', `${failed} photo${failed === 1 ? '' : 's'} could not be cut out and ${failed === 1 ? 'is' : 'are'} used as ${failed === 1 ? 'it is' : 'they are'}.`);
    }
    useProject.getState().setProject(project, true);
    nav.replace('TemplateEdit');
  };
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={() => nav.goBack()} hitSlop={12} style={styles.icon}><Icon name="close" size={26} color={colors.text} /></Pressable>
        <Text numberOfLines={1} style={styles.title}>{name}</Text>
        <Text style={styles.count}>{items.length || ''}</Text>
      </View>
      <Text style={styles.note}>Add 1 or more photos or videos. Your video is always 15 s with all of the template's effects, one photo works too. Tap a video to choose where it starts.</Text>
      <ScrollView contentContainerStyle={styles.grid}>
        {items.map((item, i) => (
          <View key={i} style={styles.flexCell}>
            <SlotTile fullWidth index={i + 1} kind="any" lengthMs={0} badge={used(item)} media={item} onPress={() => tap(i)} />
            <Pressable style={styles.remove} onPress={() => setItems((old) => old.filter((_, n) => n !== i))} accessibilityLabel={`Remove item ${i + 1}`}>
              <Icon name="close-circle" size={24} color={colors.text} />
            </Pressable>
          </View>
        ))}
        <Pressable style={styles.addCell} onPress={add}>
          <View style={styles.tile}><Icon name="add" size={30} color={colors.accent} /><Text style={styles.addText}>{items.length ? 'Add more' : 'Add media'}</Text></View>
        </Pressable>
      </ScrollView>
      {cutoutBg && (
        <View style={styles.toggleRow}>
          <View style={styles.toggleText}>
            <Text style={styles.toggleTitle}>Remove photo background</Text>
            <Text style={styles.toggleSub}>Puts the person on the template's background. Photos only.</Text>
          </View>
          <Switch value={cutout} onValueChange={setCutout} trackColor={{ true: colors.accent }} />
        </View>
      )}
      {result && (
        <Text style={'error' in result ? styles.error : styles.summary}>
          {'error' in result ? result.error : `Your video: ${sec(result.ms)} · ${result.scenes} scene${result.scenes === 1 ? '' : 's'} · music and effects included`}
        </Text>
      )}
      <Pressable style={[styles.cta, (!result || 'error' in result || working) && styles.disabled]} disabled={!result || 'error' in result || working} onPress={next}>
        {working ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.ctaTxt}>{result && !('error' in result) ? `Next · ${sec(result.ms)}` : 'Add media to start'}</Text>}
      </Pressable>
      {trim !== null && items[trim] && (
        <SegmentPicker
          visible
          slotIndex={trim + 1}
          needMs={Math.min(items[trim].sourceDurationMs, SCENE_MAX_MS)}
          media={items[trim]}
          onClose={() => setTrim(null)}
          onDone={(startMs) => {
            const i = trim;
            setItems((old) => old.map((m, n) => (n === i ? { ...m, startMs } : m)));
            setTrim(null);
          }}
          onReplace={() => {
            const i = trim;
            setTrim(null);
            replace(i);
          }}
        />
      )}
    </SafeAreaView>
  );
}

function SlotTile({ index, kind, lengthMs, media, onPress, fullWidth, badge }: { index: number; kind: 'photo' | 'video' | 'any'; lengthMs: number; media?: SlotMedia; onPress: () => void; fullWidth?: boolean; badge?: string }) {
  const thumbs = useThumbnails(media?.kind === 'video' ? media.uri : '', 'video', media?.sourceDurationMs ?? 0);
  const at = media?.kind === 'video' && thumbs.length ? Math.min(thumbs.length - 1, Math.floor(((media.startMs ?? 0) / Math.max(1, media.sourceDurationMs)) * thumbs.length)) : 0;
  const src = media ? (media.kind === 'image' ? media.uri : thumbs[at]) : undefined;
  return (
    <Pressable style={[styles.cell, fullWidth && styles.fullCell]} onPress={onPress}>
      <View style={[styles.tile, media && styles.tileFilled]}>
        {src ? <Image source={{ uri: src }} style={StyleSheet.absoluteFill} /> : <Icon name={kind === 'video' ? 'videocam-outline' : kind === 'photo' ? 'image-outline' : 'add'} size={26} color={colors.muted} />}
        <Text style={styles.slotNum}>{index}</Text>
        <Text style={styles.len}>{badge ?? sec(lengthMs)}</Text>
        {media?.kind === 'video' && (media.startMs ?? 0) > 0 && <Text style={styles.part}>from {sec(media.startMs ?? 0)}</Text>}
        {media?.kind === 'video' && <Icon name="cut-outline" size={14} color={colors.text} style={styles.cutIcon} />}
      </View>
      <Text style={styles.kind}>{KIND_LABEL[kind]}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16, paddingBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'center', height: 56, gap: 8 },
  icon: { width: 44, height: 44, justifyContent: 'center' },
  title: { flex: 1, color: colors.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  count: { width: 44, textAlign: 'right', color: colors.accent, fontWeight: '700' },
  note: { color: colors.muted, fontSize: 13, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  cell: { width: '33.333%', padding: 5, gap: 4 },
  tile: { aspectRatio: 9 / 16, borderRadius: radius.sm, backgroundColor: colors.surface, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tileFilled: { borderStyle: 'solid', borderColor: colors.accent },
  slotNum: { position: 'absolute', top: 6, left: 6, color: colors.onAccent, backgroundColor: colors.accent, fontSize: 11, fontWeight: '800', paddingHorizontal: 6, borderRadius: 6, overflow: 'hidden' },
  len: { position: 'absolute', bottom: 6, right: 6, color: colors.text, fontSize: 11, fontWeight: '700', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 5, borderRadius: 5, overflow: 'hidden' },
  kind: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  part: { position: 'absolute', bottom: 6, left: 6, color: colors.onAccent, backgroundColor: colors.accent, fontSize: 10, fontWeight: '800', paddingHorizontal: 5, borderRadius: 5, overflow: 'hidden' },
  cutIcon: { position: 'absolute', top: 6, right: 6, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 10, padding: 3, overflow: 'hidden' },
  cta: { backgroundColor: colors.accent, borderRadius: radius.md, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  ctaTxt: { color: colors.onAccent, fontWeight: '700', fontSize: 16 },
  flexCell: { width: '33.333%', position: 'relative' },
  fullCell: { width: '100%' },
  remove: { position: 'absolute', top: 10, right: 10, backgroundColor: colors.surface2, borderRadius: 14 },
  addCell: { width: '33.333%', padding: 5 },
  addText: { color: colors.accent, fontSize: 12, fontWeight: '700', marginTop: 6 },
  disabled: { opacity: 0.4 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: radius.md, padding: 12, marginTop: 8 },
  toggleText: { flex: 1 },
  toggleTitle: { color: colors.text, fontWeight: '700', fontSize: 14 },
  toggleSub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  summary: { color: colors.muted, fontSize: 12.5, textAlign: 'center', marginVertical: 10 },
  error: { color: colors.danger, fontSize: 12.5, textAlign: 'center', marginVertical: 10 },
});
