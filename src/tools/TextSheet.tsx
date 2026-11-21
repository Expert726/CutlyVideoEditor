import React, { useEffect, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useProject } from '../store/projectStore';
import type { FontId, TextItem, TextStyle } from '../types/project';
import ColorPicker, { Bar } from './ColorPicker';
import { colors, radius } from '../theme';

// Text tool (Phase 2c tool 1). Everything here edits TextItem through the store;
// the preview and the export draw it natively with the same fonts (assets/fonts).

export const FONTS: { id: FontId; label: string }[] = [
  { id: 'default', label: 'Default' },
  { id: 'Poppins-Bold', label: 'Poppins' },
  { id: 'Anton-Regular', label: 'Anton' },
  { id: 'BebasNeue-Regular', label: 'Bebas' },
  { id: 'Pacifico-Regular', label: 'Pacifico' },
  { id: 'Lobster-Regular', label: 'Lobster' },
  { id: 'Righteous-Regular', label: 'Righteous' },
  { id: 'AbrilFatface-Regular', label: 'Abril' },
  { id: 'Bungee-Regular', label: 'Bungee' },
  { id: 'GreatVibes-Regular', label: 'Great Vibes' },
  { id: 'PressStart2P-Regular', label: 'Pixel' },
  { id: 'Lalezar-Regular', label: 'لاله‌زار' },
  { id: 'NotoNaskhArabic', label: 'نسخ' },
];
const TEXT_SWATCHES = ['#FFFFFF', '#000000', '#FF5A5A', '#FF8A3D', '#FFC83D', '#38EF7D', '#4FD1C5', '#3D8BFF', '#8B7CFF', '#FF719A'];
const SMALL_SWATCHES = ['#000000', '#FFFFFF', '#FF8A3D', '#FF5A5A', '#3D8BFF', '#8B7CFF'];
const SIZE_MIN = 24;
const SIZE_MAX = 240;
const DEFAULT_STYLE: TextStyle = { font: 'default', align: 'center' };

export const fontFamily = (id: FontId | undefined) => (!id || id === 'default' ? undefined : id);

type Section = 'font' | 'color' | 'style';

export default function TextSheet({ item, onClose, autoFocus }: { item: TextItem; onClose: () => void; autoFocus?: boolean }) {
  const { updateText, deleteSelection } = useProject.getState();
  const style = item.style ?? DEFAULT_STYLE;
  const [section, setSection] = useState<Section>('font');
  const [draft, setDraft] = useState(item.text);
  useEffect(() => setDraft(item.text), [item.id, item.text]);
  // Size: shown live while dragging, saved once on release (one preview rebuild, one undo step).
  const [size, setSize] = useState(item.sizePx);
  useEffect(() => setSize(item.sizePx), [item.id, item.sizePx]);
  const toSize = (v: number) => Math.round(SIZE_MIN + v * (SIZE_MAX - SIZE_MIN));

  // While typing, only the text field shows (it sits right above the keyboard).
  const [typing, setTyping] = useState(false);
  const commitText = () => draft !== item.text && updateText(item.id, { text: draft.trim() ? draft : ' ' });
  const done = () => {
    if (typing) {
      commitText();
      Keyboard.dismiss();
    } else onClose();
  };

  const setStyle = (patch: Partial<TextStyle>) => updateText(item.id, { style: { ...style, ...patch } });

  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onFocus={() => setTyping(true)}
          onBlur={() => {
            setTyping(false);
            commitText();
          }}
          autoFocus={autoFocus}
          selectTextOnFocus={autoFocus}
          showSoftInputOnFocus
          multiline
          placeholder="Type your text"
          placeholderTextColor={colors.muted}
          style={[styles.input, { fontFamily: fontFamily(style.font) }]}
        />
        <Pressable style={styles.iconBtn} onPress={deleteSelection} hitSlop={6}><Text style={styles.danger}>Delete</Text></Pressable>
        <Pressable onPress={done} hitSlop={10}><Text style={styles.close}>✓</Text></Pressable>
      </View>

      {!typing && (<>
      <View style={styles.tabs}>
        {(['font', 'color', 'style'] as Section[]).map((s) => (
          <Pressable key={s} style={[styles.tab, section === s && styles.tabOn]} onPress={() => setSection(s)}>
            <Text style={[styles.tabTxt, section === s && styles.tabTxtOn]}>{s === 'font' ? 'Font' : s === 'color' ? 'Colour' : 'Style'}</Text>
          </Pressable>
        ))}
      </View>

      {section === 'font' && (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {FONTS.map((f) => (
              <Pressable key={f.id} style={[styles.fontChip, style.font === f.id && styles.chipOn]} onPress={() => setStyle({ font: f.id })}>
                <Text style={[styles.fontTxt, { fontFamily: fontFamily(f.id) }, style.font === f.id && styles.chipTxtOn]}>{f.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <Text style={styles.label}>Size {size}</Text>
          <Bar
            gradient={`linear-gradient(to right, ${colors.surface3}, ${colors.accent})`}
            value={(size - SIZE_MIN) / (SIZE_MAX - SIZE_MIN)}
            onChange={(v) => setSize(toSize(v))}
            onEnd={(v) => updateText(item.id, { sizePx: toSize(v) })}
          />
          <View style={styles.row}>
            {(['left', 'center', 'right'] as const).map((a) => (
              <Chip key={a} label={a === 'left' ? '⟸ Left' : a === 'center' ? 'Centre' : 'Right ⟹'} on={style.align === a} onPress={() => setStyle({ align: a })} />
            ))}
          </View>
        </>
      )}

      {section === 'color' && <ColorPicker swatches={TEXT_SWATCHES} value={item.color} onChange={(c) => updateText(item.id, { color: c })} />}

      {section === 'style' && (
        <View style={styles.styleTab}>
          <Option
            label="Box"
            on={!!style.background}
            onToggle={() => setStyle({ background: style.background ? null : { color: '#000000', opacity: 0.6 } })}
            swatch={style.background?.color}
            onSwatch={(c) => setStyle({ background: { opacity: style.background?.opacity ?? 0.6, color: c } })}
          />
          <Option
            label="Outline"
            on={!!style.stroke}
            onToggle={() => setStyle({ stroke: style.stroke ? null : { color: '#000000', widthPx: 6 } })}
            swatch={style.stroke?.color}
            onSwatch={(c) => setStyle({ stroke: { widthPx: style.stroke?.widthPx ?? 6, color: c } })}
            extra={
              style.stroke && (
                <>
                  <Chip label="Thin" on={style.stroke.widthPx <= 4} onPress={() => setStyle({ stroke: { ...style.stroke!, widthPx: 3 } })} />
                  <Chip label="Thick" on={style.stroke.widthPx > 4} onPress={() => setStyle({ stroke: { ...style.stroke!, widthPx: 8 } })} />
                </>
              )
            }
          />
          <Option
            label="Shadow"
            on={!!style.shadow}
            onToggle={() => setStyle({ shadow: style.shadow ? null : { color: '#000000', blurPx: 6, dx: 0, dy: 3 } })}
          />
        </View>
      )}
      </>)}
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable style={[styles.chip, on && styles.chipOn]} onPress={onPress}>
      <Text style={[styles.chipTxt, on && styles.chipTxtOn]}>{label}</Text>
    </Pressable>
  );
}

function Option(p: { label: string; on: boolean; onToggle: () => void; swatch?: string; onSwatch?: (c: string) => void; extra?: React.ReactNode }) {
  return (
    <View style={styles.optionRow}>
      <Chip label={`${p.on ? '✓ ' : ''}${p.label}`} on={p.on} onPress={p.onToggle} />
      {p.on && p.onSwatch && SMALL_SWATCHES.map((c) => (
        <Pressable key={c} onPress={() => p.onSwatch!(c)} style={[styles.dot, { backgroundColor: c }, p.swatch === c && styles.dotOn]} />
      ))}
      {p.on && p.extra}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderRadius: radius.md, padding: 12, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, maxHeight: 72, backgroundColor: colors.surface3, borderRadius: radius.sm, color: colors.text, paddingHorizontal: 10, paddingVertical: 6, fontSize: 16 },
  iconBtn: { paddingHorizontal: 4 },
  danger: { color: colors.danger, fontWeight: '600' },
  close: { color: colors.accent, fontSize: 20, fontWeight: '700' },
  tabs: { flexDirection: 'row', backgroundColor: colors.surface3, borderRadius: 999, padding: 3 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 999 },
  tabOn: { backgroundColor: colors.accent },
  tabTxt: { color: colors.muted, fontWeight: '600', fontSize: 13 },
  tabTxtOn: { color: colors.onAccent },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  label: { color: colors.muted, fontSize: 12 },
  fontChip: { backgroundColor: colors.surface3, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 8 },
  fontTxt: { color: colors.text, fontSize: 16 },
  chip: { backgroundColor: colors.surface3, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  chipOn: { backgroundColor: colors.accent },
  chipTxt: { color: colors.text, fontWeight: '600', fontSize: 13 },
  chipTxtOn: { color: colors.onAccent },
  styleTab: { gap: 10 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  dotOn: { borderWidth: 3, borderColor: colors.accent },
});
