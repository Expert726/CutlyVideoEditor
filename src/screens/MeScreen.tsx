import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';

export default function MeScreen() {
  return (
    <SafeAreaView style={styles.root}>
      <Text style={styles.h1}>Me</Text>
      <Text style={styles.muted}>Profile, premium and settings come in Phase 3.</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: 20, gap: 8 },
  h1: { color: colors.text, fontSize: 24, fontWeight: '700' },
  muted: { color: colors.muted },
});
