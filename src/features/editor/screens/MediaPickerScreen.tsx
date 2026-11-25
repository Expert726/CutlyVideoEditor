import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@core/navigation/routes';
import { useProject } from '@core/project/projectStore';
import { pickMedia } from '@shared/media/pickMedia';
import { colors } from '@core/theme';

// Phase 1: use the system photo picker (free, no permissions on Android 13+).
// Phase 2: replace with our own grid screen (see UI canvas "2 · Media picker").
export default function MediaPickerScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const addClips = useProject((s) => s.addClips);

  useEffect(() => {
    (async () => {
      const clips = await pickMedia();
      if (!clips.length) {
        nav.goBack();
        return;
      }
      addClips(clips);
      nav.replace('Editor');
    })();
  }, [addClips, nav]);

  return (
    <View style={styles.root}>
      <ActivityIndicator color={colors.accent} />
      <Text style={styles.txt}>Opening gallery…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 12 },
  txt: { color: colors.muted },
});
