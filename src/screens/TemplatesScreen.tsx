import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';

// Phase 4: template catalog (Firebase) -> preview -> fill slots -> quick edit -> export.
// See UI canvas row "Template flow" (T1–T4).
export default function TemplatesScreen() {
  return (
    <SafeAreaView style={styles.root}>
      <Text style={styles.h1}>Templates</Text>
      <Text style={styles.muted}>Template catalog is built in Phase 4.</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: 20, gap: 8 },
  h1: { color: colors.text, fontSize: 24, fontWeight: '700' },
  muted: { color: colors.muted },
});
