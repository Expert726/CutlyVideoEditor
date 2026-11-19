import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useProject } from '../store/projectStore';
import { colors } from '../theme';

const IMAGE_DEFAULT_MS = 3000;

// Phase 1: use the system photo picker (free, no permissions on Android 13+).
// Phase 2: replace with our own grid screen (see UI canvas "2 · Media picker").
export default function MediaPickerScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const addClips = useProject((s) => s.addClips);

  useEffect(() => {
    (async () => {
      const res = await launchImageLibrary({ mediaType: 'mixed', selectionLimit: 0, videoQuality: 'high' });
      if (res.didCancel || !res.assets?.length) {
        nav.goBack();
        return;
      }
      addClips(
        res.assets
          .filter((a) => a.uri)
          .map((a) => {
            const isVideo = (a.type ?? '').startsWith('video');
            const dur = isVideo ? Math.round((a.duration ?? 0) * 1000) : IMAGE_DEFAULT_MS;
            return { kind: isVideo ? 'video' : 'image', uri: a.uri!, startMs: 0, endMs: dur, sourceDurationMs: dur };
          }),
      );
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
