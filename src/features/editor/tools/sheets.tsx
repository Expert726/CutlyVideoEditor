import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useProject } from '@core/project/projectStore';
import { EXPORT_HEIGHTS, exportHeightLabel, type Clip, type Ratio } from '@core/project/types';
import { PRO_EXPORT_HEIGHTS, usePremium } from '@core/premium/premiumStore';
import { getEncoderCaps } from '@core/engine/VideoEngine';
import { colors } from '@core/theme';
import { Sheet, Tile } from '@shared/ui/sheet';
import { resolutionNote } from '@core/project/exportInfo';

// Simple editor sheets: Ratio, Speed (video), Duration (photo), and the export settings drop-down.

const RATIOS: { ratio: Ratio; label: string; w: number; h: number; icon?: string }[] = [
  { ratio: 'original', label: 'Original', w: 0, h: 0, icon: 'arrow-expand' },
  { ratio: '9:16', label: '9:16', w: 9, h: 16 },
  { ratio: '16:9', label: '16:9', w: 16, h: 9 },
  { ratio: '1:1', label: '1:1', w: 1, h: 1 },
  { ratio: '4:5', label: '4:5', w: 4, h: 5 },
  { ratio: '3:4', label: '3:4', w: 3, h: 4 },
];

/** [onBackground]: jump to the Background tool (fills the bars a new ratio leaves). */
export function RatioSheet({ onClose, onBackground }: { onClose: () => void; onBackground?: () => void }) {
  const ratio = useProject((s) => s.project.ratio);
  const setRatio = useProject((s) => s.setRatio);
  return (
    <Sheet title="Ratio" onDone={onClose}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {RATIOS.map((r) => {
          const k = 34 / Math.max(r.w, r.h || 1);
          return (
            <Tile key={r.ratio} label={r.label} selected={ratio === r.ratio} onPress={() => ratio !== r.ratio && setRatio(r.ratio)}>
              {r.icon ? <Icon name={r.icon} size={26} color={colors.text} /> : <View style={[styles.frame, { width: r.w * k, height: r.h * k }]} />}
            </Tile>
          );
        })}
        {onBackground && (
          <Tile label="Background" onPress={onBackground}>
            <Icon name="texture-box" size={26} color={colors.accent} />
          </Tile>
        )}
      </ScrollView>
    </Sheet>
  );
}

const SPEED_STOPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4] as const;
const nearestStop = (v: number) => SPEED_STOPS.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), 1 as (typeof SPEED_STOPS)[number]);

export function SpeedSheet({ clip, onClose }: { clip: Clip; onClose: () => void }) {
  const { setClipSpeed, setSpeedAll } = useProject.getState();
  const speed = nearestStop(clip.speed ?? 1);
  const keepPitch = clip.keepPitch ?? true;
  const sourceSec = (clip.endMs - clip.startMs) / 1000;
  return (
    <Sheet title="Speed" onDone={onClose} onApplyAll={() => setSpeedAll(speed, keepPitch)}>
      <View style={styles.col}>
        <View style={styles.speedSummary}>
          <Text style={styles.durationLabel}>Duration</Text>
          {/* e.g. "4.0s → 2.0s" */}
          <Text style={styles.durationValue}>{sourceSec.toFixed(1)}s → {(sourceSec / speed).toFixed(1)}s</Text>
        </View>
        <Steps values={SPEED_STOPS} labels={SPEED_STOPS.map((v) => `${v}×`)} value={speed} onChange={(v) => setClipSpeed(clip.id, v, keepPitch)} />
        <Pressable style={styles.toggleRow} onPress={() => setClipSpeed(clip.id, speed, !keepPitch)}>
          <Icon name={keepPitch ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'} size={22} color={keepPitch ? colors.accent : colors.muted} />
          <Text style={styles.toggleTxt}>Keep voice pitch</Text>
        </Pressable>
      </View>
    </Sheet>
  );
}

const DURATIONS = [500, 1000, 2000, 3000, 5000, 7000, 10000];

export function DurationSheet({ clip, onClose }: { clip: Clip; onClose: () => void }) {
  const setPhotoDuration = useProject((s) => s.setPhotoDuration);
  const ms = clip.endMs - clip.startMs;
  return (
    <Sheet title="Duration" onDone={onClose}>
      <View style={styles.chips}>
        {DURATIONS.map((d) => (
          <Pressable key={d} style={[styles.chip, ms === d && styles.chipOn]} onPress={() => setPhotoDuration(clip.id, d)}>
            <Text style={[styles.chipTxt, ms === d && styles.chipTxtOn]}>{d / 1000}s</Text>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

/** Drop-down under the top-bar resolution chip. */
/** [onLocked]: a Pro-only size was tapped by a free user (open the Paywall). */
export function ExportSettings({ onClose, onLocked }: { onClose: () => void; onLocked: () => void }) {
  const exp = useProject((s) => s.project.export);
  const setExport = useProject((s) => s.setExport);
  const isPro = usePremium((s) => s.isPro);
  const locked = (h: number) => !isPro && PRO_EXPORT_HEIGHTS.includes(h);
  // Pro on a phone that can't encode 4K: don't offer it (free users still see it locked → Paywall).
  const [maxShort, setMaxShort] = useState(2160);
  useEffect(() => {
    getEncoderCaps().then((c) => setMaxShort(c.maxShortSide));
  }, []);
  const heights = EXPORT_HEIGHTS.filter((h) => !(isPro && h > maxShort));
  return (
    <Pressable style={styles.overlay} onPress={onClose}>
      <Pressable style={styles.dropdown} onPress={() => {}}>
        <Setting label="Resolution" note={resolutionNote(exp.height)}>
          <Steps
            values={heights}
            labels={heights.map((h) => (locked(h) ? `${exportHeightLabel(h)}🔒` : exportHeightLabel(h)))}
            value={exp.height}
            onChange={(height) => (locked(height) ? onLocked() : setExport({ height }))}
          />
        </Setting>
        <Setting label="Frame rate" note={exp.fps === 60 ? 'Smoother motion' : 'Standard'}>
          <Steps values={[30, 60] as const} labels={['30', '60']} value={exp.fps} onChange={(fps) => setExport({ fps })} />
        </Setting>
      </Pressable>
    </Pressable>
  );
}

function Setting({ label, note, children }: { label: string; note: string; children: React.ReactNode }) {
  return (
    <View style={styles.setting}>
      <View style={styles.settingHead}>
        <Text style={styles.settingLabel}>{label}</Text>
        <Text style={styles.settingNote}>{note}</Text>
      </View>
      {children}
    </View>
  );
}

/** A track with stops, like a stepped slider. */
function Steps<T extends number>({ values, labels, value, onChange }: { values: readonly T[]; labels: string[]; value: T; onChange: (v: T) => void }) {
  const idx = values.indexOf(value);
  return (
    <View>
      <View style={styles.track}>
        <View style={[styles.trackFill, { width: `${(idx / (values.length - 1)) * 100}%` }]} />
        {values.map((v, i) => (
          <Pressable key={v} hitSlop={14} onPress={() => onChange(v)} style={[styles.stop, { left: `${(i / (values.length - 1)) * 100}%` }, i === idx && styles.stopOn]} />
        ))}
      </View>
      <View style={styles.stepLabels}>
        {labels.map((l, i) => (
          <Pressable key={l} hitSlop={8} onPress={() => onChange(values[i])}>
            <Text style={[styles.stepLabel, i === idx && styles.stepLabelOn]}>{l}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 14, paddingVertical: 4, alignItems: 'flex-end' },
  frame: { borderWidth: 2, borderColor: colors.text, borderRadius: 3 },
  col: { gap: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: colors.surface3, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipOn: { backgroundColor: colors.accent },
  chipTxt: { color: colors.text, fontWeight: '600' },
  chipTxtOn: { color: colors.onAccent },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toggleTxt: { color: colors.text },
  speedSummary: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  durationLabel: { color: colors.muted, fontSize: 14 },
  durationValue: { color: colors.text, fontSize: 14, fontWeight: '600' },
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 50, backgroundColor: 'rgba(0,0,0,0.45)' },
  dropdown: { marginTop: 56, backgroundColor: colors.surface, padding: 20, gap: 26, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  setting: { gap: 14 },
  settingHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  settingLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
  settingNote: { color: colors.muted, fontSize: 12, flexShrink: 1, textAlign: 'right', marginLeft: 16 },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.surface3, marginHorizontal: 12, justifyContent: 'center' },
  trackFill: { position: 'absolute', left: 0, height: 4, borderRadius: 2, backgroundColor: colors.accent },
  stop: { position: 'absolute', width: 14, height: 14, marginLeft: -7, borderRadius: 7, backgroundColor: colors.surface3, borderWidth: 2, borderColor: colors.muted },
  stopOn: { width: 24, height: 24, marginLeft: -12, borderRadius: 12, backgroundColor: colors.text, borderColor: colors.text },
  stepLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  stepLabel: { color: colors.muted, fontSize: 12 },
  stepLabelOn: { color: colors.text, fontWeight: '600' },
});
