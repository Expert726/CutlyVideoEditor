import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useProject } from '../store/projectStore';
import { sampleProject } from '../engine/sampleProject';
import { colors, radius } from '../theme';

export default function HomeScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const reset = useProject((s) => s.reset);
  const setProject = useProject((s) => s.setProject);

  return (
    <SafeAreaView style={styles.root}>
      <Text style={styles.logo}>Cutly<Text style={{ color: colors.accent }}>.</Text></Text>

      <Pressable
        style={styles.newCard}
        onPress={() => {
          reset();
          nav.navigate('MediaPicker');
        }}>
        <Text style={styles.plus}>＋</Text>
        <Text style={styles.newTitle}>New project</Text>
        <Text style={styles.newSub}>Pick videos and photos</Text>
      </Pressable>

      {__DEV__ && (
        // Debug only: sample project (2 videos + 1 photo bundled in the debug APK).
        <View style={styles.debugRow}>
          <Pressable
            style={styles.debugBtn}
            onPress={() => {
              setProject(sampleProject());
              nav.navigate('Export');
            }}>
            <Text style={styles.debugTxt}>🧪 Test export</Text>
          </Pressable>
          <Pressable
            style={styles.debugBtn}
            onPress={() => {
              setProject(sampleProject());
              nav.navigate('Editor');
            }}>
            <Text style={styles.debugTxt}>🧪 Test editor</Text>
          </Pressable>
        </View>
      )}

      <Text style={styles.section}>Drafts</Text>
      <Text style={styles.empty}>No drafts yet. (Saving drafts comes in Phase 2.)</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: 20, gap: 16 },
  logo: { color: colors.text, fontSize: 26, fontWeight: '700' },
  newCard: { backgroundColor: colors.accent, borderRadius: radius.lg, padding: 20, gap: 4 },
  plus: { color: colors.onAccent, fontSize: 28, fontWeight: '700' },
  newTitle: { color: colors.onAccent, fontSize: 20, fontWeight: '700' },
  newSub: { color: colors.onAccent, opacity: 0.8 },
  section: { color: colors.muted, fontSize: 15, fontWeight: '600', marginTop: 8 },
  empty: { color: colors.muted },
  debugRow: { flexDirection: 'row', gap: 10 },
  debugBtn: { flex: 1, alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', borderRadius: radius.md, padding: 14 },
  debugTxt: { color: colors.muted, fontWeight: '600' },
});
