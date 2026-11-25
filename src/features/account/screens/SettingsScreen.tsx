import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@core/navigation/routes';
import { clearCache, getSetting, getStorageInfo, setSetting } from '@core/engine/VideoEngine';
import { useProject } from '@core/project/projectStore';
import { colors, radius } from '@core/theme';
import { showAlert } from '@shared/ui/AppAlert';
import { usePremium } from '@core/premium/premiumStore';

type Choice = '720p' | '1080p' | '30' | '60';
const bytes = (n: number) => n > 1_000_000_000 ? `${(n / 1_000_000_000).toFixed(1)} GB` : `${Math.round(n / 1_000_000)} MB`;

export default function SettingsScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const project = useProject((s) => s.project);
  const isPro = usePremium(s => s.isPro);
  const [values, setValues] = useState<Record<string, string>>({ resolution: '720p', fps: '30' });
  const [cache, setCache] = useState<number | null>(null);
  useEffect(() => { ['resolution', 'fps'].forEach((key) => getSetting(`settings.${key}`).then((v) => v && setValues((old) => ({ ...old, [key]: v })))); getStorageInfo(project).then((x) => setCache(x.cacheBytes)).catch(() => {}); }, [project]);
  const set = (key: string, value: string) => { setValues((old) => ({ ...old, [key]: value })); setSetting(`settings.${key}`, value); };
  const clear = async () => { try { const freed = await clearCache(); const info = await getStorageInfo(project); setCache(info.cacheBytes); showAlert('Cache cleared', `${bytes(freed)} of temporary files was removed. Your drafts are safe.`); } catch (e: any) { showAlert("Couldn't clear cache", e?.message ?? 'Please try again.'); } };
  return <SafeAreaView style={styles.root} edges={['top']}><View style={styles.header}><Pressable onPress={() => nav.goBack()} hitSlop={12}><Icon name="chevron-back" size={30} color={colors.text}/></Pressable><Text style={styles.title}>Settings</Text></View><ScrollView contentContainerStyle={styles.body}>
    <Group title="PREMIUM"><Pressable style={styles.link} onPress={() => nav.navigate('Paywall')}><Text style={styles.rowLabel}>{isPro ? 'Premium active' : 'Go Premium'}</Text><Icon name="chevron-forward" size={20} color={colors.muted}/></Pressable></Group>
    <Group title="EXPORT"><Row label="Default resolution" sub="For new projects"><Segment values={['720p', '1080p']} value={values.resolution as Choice} onChange={(v) => set('resolution', v)}/></Row><Row label="Default frame rate" sub="For new projects"><Segment values={['30', '60']} suffix=" fps" value={values.fps as Choice} onChange={(v) => set('fps', v)}/></Row></Group>
    <Group title="EDITING"><Row label="Auto-save drafts" sub="Changes save automatically"><Icon name="checkmark-circle" size={22} color={colors.accent}/></Row></Group>
    <Group title="STORAGE"><Pressable style={styles.cache} onPress={clear}><View style={styles.flex}><Text style={styles.rowLabel}>Clear Cutly cache</Text><Text style={styles.sub}>Temporary files and cached downloads</Text></View><Text style={styles.free}>{cache === null ? '—' : `Free ${bytes(cache)}`}</Text></Pressable></Group>
    <Group title="ABOUT"><Link label="Privacy policy"/><Link label="Terms of use"/><Link label="Open-source licences"/></Group><Text style={styles.version}>Cutly 1.0.0 (build 1)</Text>
  </ScrollView></SafeAreaView>;
}
function Group({ title, children }: { title: string; children: React.ReactNode }) { return <View><Text style={styles.groupTitle}>{title}</Text><View style={styles.group}>{children}</View></View>; }
function Row({ label, sub, children }: { label: string; sub?: string; children: React.ReactNode }) { return <View style={styles.row}><View style={styles.flex}><Text style={styles.rowLabel}>{label}</Text>{sub && <Text style={styles.sub}>{sub}</Text>}</View>{children}</View>; }
function Segment({ values, suffix = '', value, onChange }: { values: string[]; suffix?: string; value: Choice; onChange: (x: string) => void }) { return <View style={styles.segment}>{values.map((x) => <Pressable key={x} onPress={() => onChange(x)} style={[styles.segmentOption, x === value && styles.segmentOn]}><Text style={[styles.segmentTxt, x === value && styles.segmentTxtOn]}>{x}{suffix}</Text></Pressable>)}</View>; }
function Link({ label }: { label: string }) { return <Pressable style={styles.link} onPress={() => showAlert(label, 'This page will be available before the public release.')}><Text style={styles.rowLabel}>{label}</Text><Icon name="chevron-forward" size={20} color={colors.muted}/></Pressable>; }
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.bg }, header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, height: 60 }, title: { color: colors.text, fontSize: 25, fontWeight: '800' }, body: { padding: 20, paddingTop: 8, gap: 20, paddingBottom: 40 }, groupTitle: { color: colors.muted, fontSize: 11, letterSpacing: 0.7, fontWeight: '800', marginBottom: 8 }, group: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }, row: { flexDirection: 'row', minHeight: 70, paddingHorizontal: 14, alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border, gap: 10 }, flex: { flex: 1 }, rowLabel: { color: colors.text, fontSize: 15, fontWeight: '600' }, sub: { color: colors.muted, marginTop: 3, fontSize: 12 }, segment: { flexDirection: 'row', backgroundColor: colors.bg, borderRadius: 10, padding: 3 }, segmentOption: { minWidth: 53, paddingHorizontal: 7, minHeight: 34, justifyContent: 'center', alignItems: 'center', borderRadius: 8 }, segmentOn: { backgroundColor: colors.accent }, segmentTxt: { color: colors.muted, fontSize: 12, fontWeight: '700' }, segmentTxtOn: { color: colors.onAccent }, cache: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 70, padding: 14, gap: 8 }, free: { color: colors.accent, fontSize: 12, fontWeight: '700' }, link: { minHeight: 56, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border }, version: { color: colors.muted, textAlign: 'center', fontSize: 12 } });
