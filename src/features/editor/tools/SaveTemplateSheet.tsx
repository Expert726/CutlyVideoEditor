import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useProject } from '@core/project/projectStore';
import { buildTemplatePackage, exportProject, getSetting, grabFrame, setSetting, shareFile } from '@core/engine/VideoEngine';
import { toRecipe } from '@core/templates/recipe';
import { TEMPLATE_CATEGORIES } from '@core/templates/types';
import { showAlert } from '@shared/ui/AppAlert';
import { clipLengthMs, projectLengthMs, type Project } from '@core/project/types';
import { Sheet } from '@shared/ui/sheet';
import { colors, radius } from '@core/theme';

// Designer mode → "Save as template": renders preview.mp4 (540p) + cover.jpg, copies every used
// asset into the package, writes recipe.json (relative paths) and opens the share sheet.

const slug = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'template';

export default function SaveTemplateSheet({ onClose }: { onClose: () => void }) {
  const project = useProject((s) => s.project);
  const [name, setName] = useState(project.name !== 'Untitled' ? project.name : '');
  const [category, setCategory] = useState<string>(TEMPLATE_CATEGORIES[0].id);
  const [premium, setPremium] = useState(false);
  const [step, setStep] = useState<string | null>(null);
  const slots = project.tracks.video.filter((c) => c.slot).length;

  const build = async () => {
    if (!name.trim()) return showAlert('Name needed', 'Give the template a name.');
    if (slots === 0) return showAlert('No slots yet', 'Select a clip and tap "Make slot" for every clip users should replace.');
    const id = slug(name);
    try {
      const version = Number((await getSetting(`templateVersion:${id}`)) ?? '0') + 1;
      // Slots in timeline order, with their current length (clips may have been trimmed since).
      let n = 0;
      const p: Project = {
        ...project,
        name: name.trim(),
        tracks: {
          ...project.tracks,
          video: project.tracks.video.map((c) => (c.slot ? { ...c, slot: { ...c.slot, index: ++n, lengthMs: Math.round(clipLengthMs(c)) } } : c)),
        },
      };
      setStep('Rendering preview (540p)… 0%');
      const previewPath = await exportProject({ ...p, export: { height: 540 as never, fps: 30 } }, (pct) => setStep(`Rendering preview (540p)… ${pct}%`));
      setStep('Making cover…');
      const cover = await grabFrame('file://' + previewPath, Math.min(1000, projectLengthMs(p) / 3));
      setStep('Packing assets…');
      const { recipe, files } = toRecipe(p, {
        id, name: name.trim(), category, ratio: p.ratio, durationMs: Math.round(projectLengthMs(p)),
        slotCount: n, premium, version, previewVideo: 'preview.mp4', cover: 'cover.jpg',
      });
      const zip = await buildTemplatePackage(JSON.stringify(recipe), JSON.stringify(files), previewPath, cover.uri, `${id}-v${version}`);
      await setSetting(`templateVersion:${id}`, String(version));
      setStep(null);
      showAlert('Template ready', `${id} v${version} · ${n} slots. Share it to your computer, then upload it to Firebase (see the designer guide).`, [
        { text: 'Close', style: 'cancel', onPress: onClose },
        { text: 'Share', onPress: () => shareFile(zip).catch((e) => showAlert("Couldn't share", e?.message ?? String(e))) },
      ]);
    } catch (e: any) {
      setStep(null);
      showAlert("Couldn't build the template", e?.message ?? String(e));
    }
  };

  return (
    <Sheet title="Save as template" onDone={onClose}>
      <ScrollView style={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Name</Text>
        <TextInput value={name} onChangeText={setName} placeholder="e.g. Eid Glow" placeholderTextColor={colors.subtle} style={styles.input} maxLength={40} />
        <Text style={styles.label}>Category</Text>
        <View style={styles.chips}>
          {TEMPLATE_CATEGORIES.map((c) => (
            <Pressable key={c.id} onPress={() => setCategory(c.id)} style={[styles.chip, category === c.id && styles.chipOn]}>
              <Text style={[styles.chipTxt, category === c.id && styles.chipTxtOn]}>{c.name}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text style={styles.rowTitle}>Premium</Text>
            <Text style={styles.note}>Only Pro users can use it</Text>
          </View>
          <Switch value={premium} onValueChange={setPremium} trackColor={{ true: colors.accent, false: colors.surface3 }} thumbColor={colors.text} />
        </View>
        <Text style={styles.note}>{slots} slot{slots === 1 ? '' : 's'} · {Math.round(projectLengthMs(project) / 100) / 10}s · {project.ratio}</Text>
        {step ? (
          <View style={styles.progress}><ActivityIndicator color={colors.accent} /><Text style={styles.rowTitle}>{step}</Text></View>
        ) : (
          <Pressable style={styles.cta} onPress={build}><Text style={styles.ctaTxt}>Build package</Text></Pressable>
        )}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { maxHeight: 420 },
  label: { color: colors.muted, fontSize: 13, marginTop: 8, marginBottom: 6 },
  input: { minHeight: 44, borderRadius: radius.sm, backgroundColor: colors.surface3, color: colors.text, paddingHorizontal: 12, fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, minHeight: 36, justifyContent: 'center', borderRadius: 999, backgroundColor: colors.surface3 },
  chipOn: { backgroundColor: colors.accent },
  chipTxt: { color: colors.text, fontWeight: '600', fontSize: 13 },
  chipTxtOn: { color: colors.onAccent },
  row: { flexDirection: 'row', alignItems: 'center', marginTop: 14, minHeight: 48 },
  flex: { flex: 1 },
  rowTitle: { color: colors.text, fontSize: 15 },
  note: { color: colors.muted, fontSize: 12, marginTop: 6 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, marginTop: 14 },
  cta: { backgroundColor: colors.accent, borderRadius: radius.md, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  ctaTxt: { color: colors.onAccent, fontWeight: '700', fontSize: 16 },
});
