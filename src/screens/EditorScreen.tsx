import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useProject } from '../store/projectStore';
import { clipLengthMs, projectLengthMs } from '../types/project';
import { colors, radius } from '../theme';

const sec = (ms: number) => (ms / 1000).toFixed(1) + 's';

// Phase 1 editor = a simple clip list so we can prove export works.
// Phase 2 replaces this with the real preview + timeline (UI canvas "3 · Editor").
export default function EditorScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { project, removeClip, trimClip, upsertText } = useProject();
  const [text, setText] = useState(project.tracks.text[0]?.text ?? '');
  const total = projectLengthMs(project);

  const saveText = () => {
    if (!text.trim()) return;
    upsertText({
      id: project.tracks.text[0]?.id,
      text: text.trim(),
      startMs: 0,
      endMs: total,
      x: 0,
      y: 0.6,
      sizePx: 72,
      color: '#FFFFFF',
    });
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.top}>
        <Pressable onPress={() => nav.goBack()} hitSlop={12}><Text style={styles.close}>✕</Text></Pressable>
        <Text style={styles.meta}>{project.ratio} · {sec(total)}</Text>
        <Pressable
          style={[styles.exportBtn, !project.tracks.video.length && { opacity: 0.4 }]}
          disabled={!project.tracks.video.length}
          onPress={() => {
            saveText();
            nav.navigate('Export');
          }}>
          <Text style={styles.exportTxt}>Export</Text>
        </Pressable>
      </View>

      <FlatList
        data={project.tracks.video}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ gap: 8 }}
        renderItem={({ item, index }) => (
          <View style={styles.clip}>
            <Text style={styles.clipTitle}>{index + 1}. {item.kind} · {sec(clipLengthMs(item))}</Text>
            <View style={styles.row}>
              {/* Quick test trims. Real drag handles come in Phase 2. */}
              <Pressable style={styles.chip} onPress={() => trimClip(item.id, Math.min(item.startMs + 500, item.endMs - 500), item.endMs)}>
                <Text style={styles.chipTxt}>Trim start +0.5s</Text>
              </Pressable>
              <Pressable style={styles.chip} onPress={() => trimClip(item.id, item.startMs, Math.max(item.endMs - 500, item.startMs + 500))}>
                <Text style={styles.chipTxt}>Trim end −0.5s</Text>
              </Pressable>
              <Pressable style={styles.chip} onPress={() => removeClip(item.id)}>
                <Text style={[styles.chipTxt, { color: colors.danger }]}>Delete</Text>
              </Pressable>
            </View>
          </View>
        )}
      />

      <Text style={styles.label}>Text on video</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        onBlur={saveText}
        placeholder="e.g. Eid Mubarak"
        placeholderTextColor={colors.muted}
        style={styles.input}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: 16, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  close: { color: colors.text, fontSize: 20 },
  meta: { color: colors.muted },
  exportBtn: { backgroundColor: colors.accent, paddingHorizontal: 16, paddingVertical: 8, borderRadius: radius.sm },
  exportTxt: { color: colors.onAccent, fontWeight: '700' },
  clip: { backgroundColor: colors.surface, borderRadius: radius.md, padding: 12, gap: 8 },
  clipTitle: { color: colors.text, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: { backgroundColor: colors.surface3, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipTxt: { color: colors.text, fontSize: 12 },
  label: { color: colors.muted, fontSize: 13 },
  input: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, color: colors.text, paddingHorizontal: 14, height: 48 },
});
