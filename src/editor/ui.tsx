import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
// Thin outline icons for the tool bar (CapCut-like weight).
import ToolIcon from 'react-native-vector-icons/Ionicons';
import { colors } from '../theme';

// Shared editor chrome: the bottom tool bar (icon over label, scrolls sideways, optional back
// button for sub-menus) and the bottom sheet frame (Apply to all · title · ✓).

export type IconName = string;

export interface ToolItem {
  key: string;
  label: string;
  icon: IconName;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  active?: boolean;
  /** Small tag on the icon, e.g. 'AI' for tools that need internet. */
  badge?: string;
}

export function ToolBar({ items, onBack }: { items: ToolItem[]; onBack?: () => void }) {
  return (
    <View style={styles.bar}>
      {onBack && (
        <Pressable style={styles.back} onPress={onBack} hitSlop={6}>
          <ToolIcon name="chevron-back" size={22} color={colors.text} />
        </Pressable>
      )}
      {/* New menu = new scroll position (starts at the first tool). */}
      <ScrollView key={items.map((t) => t.key).join('|')} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.items}>
        {items.map((t) => (
          <Pressable key={t.key} style={[styles.item, t.disabled && styles.dim]} disabled={t.disabled} onPress={t.onPress}>
            <View>
              <ToolIcon name={t.icon} size={22} color={t.danger ? colors.danger : t.active ? colors.accent : colors.text} />
              {!!t.badge && <Text style={styles.badge}>{t.badge}</Text>}
            </View>
            <Text numberOfLines={1} style={[styles.label, t.danger && styles.danger, t.active && styles.active]}>{t.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/** Bottom sheet: [Apply to all]  Title  [✓]. */
export function Sheet({ title, onDone, onApplyAll, hint, children }: { title: string; onDone: () => void; onApplyAll?: () => void; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.sheet}>
      {!!hint && <Text style={styles.hint}>{hint}</Text>}
      <View style={styles.body}>{children}</View>
      <View style={styles.footer}>
        <View style={styles.side}>
          {onApplyAll && (
            <Pressable style={styles.applyAll} onPress={onApplyAll} hitSlop={6}>
              <Icon name="layers-outline" size={20} color={colors.text} />
              <Text style={styles.applyAllTxt}>Apply to all</Text>
            </Pressable>
          )}
        </View>
        <Text style={styles.title}>{title}</Text>
        <View style={[styles.side, styles.sideRight]}>
          <Pressable onPress={onDone} hitSlop={10}>
            <Icon name="check" size={28} color={colors.text} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/** A square option tile (icon or custom content) with a label under it. */
export function Tile({ label, icon, selected, onPress, children, width = 64 }: { label?: string; icon?: IconName; selected?: boolean; onPress: () => void; children?: React.ReactNode; width?: number }) {
  return (
    <Pressable onPress={onPress} style={styles.tileWrap}>
      <View style={[styles.tile, { width, height: width }, selected && styles.tileOn]}>
        {children ?? (icon ? <Icon name={icon} size={26} color={colors.text} /> : null)}
      </View>
      {!!label && <Text style={[styles.tileLabel, selected && styles.active]}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: { position: 'absolute', top: -9, right: -20, backgroundColor: colors.accent, color: colors.onAccent, fontSize: 9, fontWeight: '800', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 5, overflow: 'hidden' },
  bar: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingVertical: 8, minHeight: 68 },
  back: { width: 38, alignSelf: 'stretch', marginLeft: 8, borderRadius: 8, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center' },
  items: { paddingHorizontal: 6, paddingTop: 10, alignItems: 'center' },
  item: { minWidth: 66, paddingHorizontal: 6, alignItems: 'center', gap: 5 },
  label: { color: colors.text, fontSize: 11.5, opacity: 0.92 },
  active: { color: colors.accent },
  danger: { color: colors.danger },
  dim: { opacity: 0.35 },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  hint: { color: colors.accent, fontSize: 12, textAlign: 'center', paddingTop: 10 },
  body: { padding: 12 },
  footer: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingHorizontal: 14, height: 54 },
  side: { flex: 1 },
  sideRight: { alignItems: 'flex-end' },
  title: { color: colors.text, fontSize: 16, fontWeight: '600' },
  applyAll: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  applyAllTxt: { color: colors.text, fontSize: 13 },
  tileWrap: { alignItems: 'center', gap: 6 },
  tile: { borderRadius: 10, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 2, borderColor: 'transparent' },
  tileOn: { borderColor: colors.text },
  tileLabel: { color: colors.text, fontSize: 12 },
});
