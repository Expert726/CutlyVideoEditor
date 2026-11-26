import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import IonIcon from 'react-native-vector-icons/Ionicons';
import type { RootStackParamList } from '@core/navigation/routes';
import { colors } from '@core/theme';

// Floating dock: two rounded segments (Edit · Templates | Exports · Me) with a
// deliberately raised teal action in the middle. The action opens Auto template;
// it is not a tab, so it does not change the selected tab state.

const TABS: Record<string, { icon: [string, string]; label: string }> = {
  Edit: { icon: ['movie-open-outline', 'movie-open-outline'], label: 'Edit' },
  Templates: { icon: ['view-grid-outline', 'view-grid-outline'], label: 'Templates' },
  Exports: { icon: ['play-box-multiple-outline', 'play-box-multiple-outline'], label: 'Exports' },
  Me: { icon: ['account-circle-outline', 'account-circle-outline'], label: 'Me' },
};

export default function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const half = Math.ceil(state.routes.length / 2);

  const item = (index: number) => {
    const route = state.routes[index];
    const focused = state.index === index;
    const tab = TABS[route.name] ?? { icon: ['circle', 'circle-outline'], label: route.name };
    const onPress = () => {
      const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !e.defaultPrevented) navigation.navigate(route.name, route.params);
    };
    return (
      <Pressable
        key={route.key}
        onPress={onPress}
        onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
        style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={tab.label}>
        <Icon name={tab.icon[focused ? 0 : 1]} size={23} color={focused ? colors.accent : colors.muted} />
        <Text style={[styles.label, focused && styles.labelOn]}>{tab.label}</Text>
        <View style={[styles.underline, focused && styles.underlineOn]} />
      </Pressable>
    );
  };
  const segment = (from: number, to: number) => {
    const out: React.ReactNode[] = [];
    for (let i = from; i < to; i++) {
      if (i > from) out.push(<View key={`d${i}`} style={styles.divider} />);
      out.push(item(i));
    }
    return out;
  };

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 8) + 8 }]}>
      <View style={styles.row}>
        <View style={styles.segment}>{segment(0, half)}</View>
        <View style={styles.gap} />
        <View style={styles.segment}>{segment(half, state.routes.length)}</View>
      </View>
      <View style={styles.centerSlot} pointerEvents="box-none">
        <CenterButton />
      </View>
    </View>
  );
}

/** The raised teal + with a soft glow ring. */
function CenterButton() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <Pressable onPress={() => nav.navigate('QuickTemplate')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Auto template: pick photos or videos">
      {({ pressed }) => (
        <View style={[styles.glow, pressed && styles.pressed]}>
          <View style={[styles.center, pressed && styles.centerPressed]}>
            <IonIcon name="add" size={30} color={colors.onAccent} />
          </View>
        </View>
      )}
    </Pressable>
  );
}

const BAR_H = 62;
const CENTER_SIZE = 50;
const RING = CENTER_SIZE + 14;
const styles = StyleSheet.create({
  // Top space lets the + rise above the dock without being clipped.
  wrap: { backgroundColor: colors.bg, paddingHorizontal: 16, paddingTop: 18 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface2, borderRadius: BAR_H / 2, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  segment: { flex: 1, height: BAR_H, flexDirection: 'row', alignItems: 'center' },
  gap: { width: RING + 6 },
  item: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center', gap: 2, paddingTop: 4 },
  itemPressed: { opacity: 0.7 },
  label: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  labelOn: { color: colors.accent, fontWeight: '700' },
  underline: { width: 18, height: 3, borderRadius: 2, marginTop: 2, backgroundColor: 'transparent' },
  underlineOn: { backgroundColor: colors.accent },
  divider: { width: StyleSheet.hairlineWidth, height: 22, backgroundColor: colors.border },
  centerSlot: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  // Soft halo ring around the + (no gradient library needed).
  glow: { width: RING, height: RING, borderRadius: RING / 2, backgroundColor: colors.accentSoft, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.accentLine, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.95 }] },
  center: {
    width: CENTER_SIZE, height: CENTER_SIZE, borderRadius: CENTER_SIZE / 2, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center',
    borderBottomWidth: 2, borderBottomColor: colors.accentDeep,
    elevation: 6, shadowColor: colors.accent, shadowOpacity: 0.45, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
  },
  centerPressed: { borderBottomWidth: 0, transform: [{ translateY: 1 }] },
});
