import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { colors, radius } from '@core/theme';

/** Shown on Templates, Music Library and sticker packs when there's no internet. */
export default function OfflineBanner({ onRetry, checking }: { onRetry: () => void; checking?: boolean }) {
  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Icon name="cloud-offline-outline" size={20} color={colors.text} />
      <Text style={styles.txt}>You're offline. Downloaded items still work.</Text>
      <Pressable onPress={onRetry} disabled={checking} style={styles.retry} hitSlop={6}>
        {checking ? <ActivityIndicator size="small" color={colors.accent} /> : <Text style={styles.retryTxt}>Retry</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface3, borderRadius: radius.sm, paddingLeft: 12, margin: 8, minHeight: 44 },
  txt: { color: colors.text, fontSize: 13, flex: 1 },
  retry: { minWidth: 64, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  retryTxt: { color: colors.accent, fontWeight: '700' },
});
