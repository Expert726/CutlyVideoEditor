import React, { useEffect, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useProject } from '@core/project/projectStore';
import { TEXT_ANIM_IDS, TEXT_LOOP_IDS, type TextAnimId, type TextAnimation, type TextItem, type TextLoopId, type TextStyle } from '@core/project/types';
import ColorPicker, { Bar } from '@shared/ui/ColorPicker';
import { FONTS, fontFamily } from '@shared/fonts/fonts';
import { colors, radius } from '@core/theme';
import TextAnimTile from './TextAnimTile';

// Text tool (Phase 2c tool 1). Everything here edits TextItem through the store;
// the preview and the export draw it natively with the same fonts (assets/fonts).

const ANIM_LABEL: Record<TextAnimId, string> = {
  fade: 'Fade', pop: 'Pop', drop: 'Drop', slideUp: 'Slide up', slideDown: 'Slide down', slideLeft: 'Slide left',
  slideRight: 'Slide right', zoomOut: 'Zoom', rotateIn: 'Rotate', typewriter: 'Typewriter', wipe: 'Wipe',
};
const LOOP_LABEL: Record<TextLoopId, string> = { pulse: 'Pulse', float: 'Float', wobble: 'Wobble', shake: 'Shake', breathe: 'Breathe' };


const TEXT_SWATCHES = ['#FFFFFF', '#000000', '#FF5A5A', '#FF8A3D', '#FFC83D', '#38EF7D', '#4FD1C5', '#3D8BFF', '#8B7CFF', '#FF719A'];
const SMALL_SWATCHES = ['#000000', '#FFFFFF', '#FF8A3D', '#FF5A5A', '#3D8BFF', '#8B7CFF'];
const SIZE_MIN = 24;
const SIZE_MAX = 240;
const DEFAULT_STYLE: TextStyle = { font: 'default', align: 'center' };


type Section = 'font' | 'color' | 'style' | 'animate';

export default function TextSheet({ item, onClose, autoFocus, onDraft }: { item: TextItem; onClose: () => void; autoFocus?: boolean; /** Live words while typing (null = typing ended). */ onDraft?: (text: string | null) => void }) {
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
  // Text animation (In / Out / Loop): rendered natively, same in preview and export.
  const anim: TextAnimation = item.animation ?? {};
  const setAnim = (patch: Partial<TextAnimation>) => {
    const next = { ...anim, ...patch };
    updateText(item.id, { animation: next.in || next.out || next.loop ? next : undefined });
  };

  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        <TextInput
          value={draft}
          onChangeText={(v) => {
            setDraft(v);
            onDraft?.(v);
          }}
          onFocus={() => {
            setTyping(true);
            onDraft?.(draft);
          }}
          onBlur={() => {
            setTyping(false);
            commitText();
            onDraft?.(null);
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
        {(['font', 'color', 'style', 'animate'] as Section[]).map((s) => (
          <Pressable key={s} style={[styles.tab, section === s && styles.tabOn]} onPress={() => setSection(s)}>
            <Text style={[styles.tabTxt, section === s && styles.tabTxtOn]}>{s === 'font' ? 'Font' : s === 'color' ? 'Colour' : s === 'style' ? 'Style' : 'Animate'}</Text>
          </Pressable>
        ))}
      </View>

      {section === 'font' && (
        <>
          {/* 3-column grid, scrolls vertically; each name is shown in its own font. */}
          <ScrollView style={styles.fontGrid} contentContainerStyle={styles.fontGridInner} nestedScrollEnabled>
            {FONTS.map((f) => (
              <View key={f.id} style={styles.fontCell}>
                <Pressable style={[styles.fontChip, style.font === f.id && styles.chipOn]} onPress={() => setStyle({ font: f.id })}>
                  <Text numberOfLines={1} style={[styles.fontTxt, { fontFamily: fontFamily(f.id) }, style.font === f.id && styles.chipTxtOn]}>{f.label}</Text>
                </Pressable>
              </View>
            ))}
          </ScrollView>
        </>
      )}

      {section === 'color' && (
        <View style={styles.styleTab}>
          <ColorPicker swatches={TEXT_SWATCHES} value={item.color} onChange={(c) => updateText(item.id, { color: c })} />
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

      {section === 'style' && (
        <View style={styles.styleTab}>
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
          <Text style={styles.label}>Letter spacing {Math.round((style.letterSpacing ?? 0) * 100)}</Text>
          <Bar
            gradient={`linear-gradient(to right, ${colors.surface3}, ${colors.accent})`}
            value={(style.letterSpacing ?? 0) / 0.5}
            onChange={() => {}}
            onEnd={(v) => setStyle({ letterSpacing: Math.round(v * 50) / 100 || undefined })}
          />
        </View>
      )}
      {section === 'animate' && (
        <View style={styles.styleTab}>
          {(['in', 'out'] as const).map((slot) => (
            <View key={slot}>
              <Text style={styles.label}>{slot === 'in' ? 'In' : 'Out'}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
                <TextAnimTile kind="none" label="None" on={!anim[slot]} onPress={() => setAnim({ [slot]: undefined })} />
                {TEXT_ANIM_IDS.map((id) => (
                  <TextAnimTile key={id} kind={slot} id={id} label={ANIM_LABEL[id]} on={anim[slot]?.id === id} onPress={() => setAnim({ [slot]: { id, durationMs: slot === 'in' ? 600 : 400 } })} />
                ))}
              </ScrollView>
            </View>
          ))}
          <Text style={styles.label}>Loop</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            <TextAnimTile kind="none" label="None" on={!anim.loop} onPress={() => setAnim({ loop: undefined })} />
            {TEXT_LOOP_IDS.map((id) => (
              <TextAnimTile key={id} kind="loop" id={id} label={LOOP_LABEL[id]} on={anim.loop?.id === id} onPress={() => setAnim({ loop: { id } })} />
            ))}
          </ScrollView>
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
  fontGrid: { maxHeight: 170 },
  fontGridInner: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  fontCell: { width: '33.333%', padding: 4 },
  fontChip: { backgroundColor: colors.surface3, borderRadius: radius.sm, paddingHorizontal: 8, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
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
