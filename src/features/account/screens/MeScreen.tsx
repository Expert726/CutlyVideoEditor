import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@core/navigation/routes';
import { usePremium } from '@core/premium/premiumStore';
import { useDesigner } from '@core/settings/designerMode';
import { colors, radius } from '@core/theme';
import Icon from 'react-native-vector-icons/Ionicons';
import { showAlert } from '@shared/ui/AppAlert';
import { getAuth, onAuthStateChanged, signOut } from '@react-native-firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { getSetting, getStorageInfo, listDrafts } from '@core/engine/VideoEngine';
import { installedTemplateIds } from '@core/templates/installed';
import { useProject } from '@core/project/projectStore';

const formatBytes = (bytes: number) => bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;

export default function MeScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { isPro, setPro } = usePremium();
  const designer = useDesigner();
  const reveal = useDesigner((st) => st.reveal);
  const taps = useRef(0);
  const [user, setUser] = useState<{ displayName: string | null; email: string | null } | null>(null);
  const project = useProject(s => s.project);
  const [stats, setStats] = useState<{ drafts: number | null; exports: number | null; templates: number | null; cache: number | null }>({ drafts: null, exports: null, templates: null, cache: null });
  useFocusEffect(useCallback(() => {
    let active = true;
    Promise.allSettled([listDrafts(), getSetting('stats.exports'), installedTemplateIds(), getStorageInfo(project)]).then(([drafts, exports, templates, storage]) => {
      if (!active) return;
      setStats({ drafts: drafts.status === 'fulfilled' ? drafts.value.length : null, exports: exports.status === 'fulfilled' ? Math.max(0, Number(exports.value) || 0) : null, templates: templates.status === 'fulfilled' ? templates.value.size : null, cache: storage.status === 'fulfilled' ? storage.value.cacheBytes : null });
    });
    return () => { active = false; };
  }, [project]));
  useEffect(() => onAuthStateChanged(getAuth(), setUser), []);
  const logout = () => showAlert('Sign out?', 'You can sign in again at any time.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign out', onPress: async () => { try { await signOut(getAuth()); await GoogleSignin.signOut(); } catch (error: any) { showAlert('Sign out failed', error?.message ?? 'Please try again.'); } } },
  ]);
  const rows = [
    ['All drafts', () => nav.navigate('Drafts')], ['Exported videos', () => nav.navigate('Exports')], ['Settings', () => nav.navigate('Settings')],
    ['Help & feedback', undefined], ['Rate Cutly', undefined], ['Share with friends', undefined],
  ] as const;
  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.body}>
      <View style={styles.header}><Text style={styles.h1} onPress={() => (taps.current += 1) >= 7 && reveal()}>Me</Text><Pressable onPress={() => nav.navigate('Settings')}><Icon name="settings-outline" size={28} color={colors.text} /></Pressable></View>
      <View style={styles.profile}><View style={styles.avatar}><Icon name="person-outline" size={31} color={colors.muted} /></View><View style={styles.flex}><Text style={styles.name} numberOfLines={1}>{user?.displayName || 'Guest'}</Text><Text style={styles.muted} numberOfLines={1}>{user?.email || 'Sign in with Google'}</Text></View><Pressable style={styles.signIn} onPress={user ? logout : () => nav.navigate('SignIn')}><Text style={styles.signInTxt}>{user ? 'Sign out' : 'Sign in'}</Text></Pressable></View>
      <Pressable style={styles.premium} onPress={() => nav.navigate('Paywall')}><View><Text style={styles.premiumTitle}>{isPro ? 'Cutly Pro' : 'Go Premium'}</Text><Text style={styles.premiumSub}>{isPro ? 'Everything unlocked' : 'No watermark, no ads, all templates'}</Text></View><Text style={styles.try}>{isPro ? 'Active' : 'Try free'}</Text></Pressable>
      <View style={styles.stats}><Stat value={stats.drafts} label="drafts"/><Stat value={stats.exports} label={'exports\ntracked'}/><Stat value={stats.templates} label={'offline\ntemplates'}/></View>
      <View style={styles.storage}><View style={styles.storageHead}><Text style={styles.storageTitle}>Clearable cache</Text><Text style={styles.muted}>{stats.cache == null ? '—' : formatBytes(stats.cache)}</Text></View><Text style={styles.muted}>Temporary files and cached music and stickers</Text><Pressable style={styles.cacheBtn} onPress={() => nav.navigate('Settings')}><Text style={styles.cacheTxt}>Manage cache</Text></Pressable></View>
      <View style={styles.menu}>{rows.map(([label, action]) => <Pressable key={label} style={styles.menuRow} onPress={action ?? (() => showAlert(label, 'This option will be available soon.'))}><Text style={styles.menuTxt}>{label}</Text><Icon name="chevron-forward" size={20} color={colors.muted}/></Pressable>)}</View>
      {designer.revealed && (
        <Pressable style={styles.debug} onPress={() => designer.setEnabled(!designer.enabled)}>
          <Text style={styles.debugTxt}>🎨 Designer mode: {designer.enabled ? 'ON' : 'OFF'}</Text>
        </Pressable>
      )}
      {__DEV__ && (
        // Debug only: test Pro-locked features until Play billing exists.
        <Pressable style={styles.debug} onPress={() => setPro(!isPro)}>
          <Text style={styles.debugTxt}>🧪 Pro (debug): {isPro ? 'ON' : 'OFF'}</Text>
        </Pressable>
      )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ value, label }: { value: number | null; label: string }) { return <View style={styles.stat}><Text style={styles.statValue}>{value ?? '—'}</Text><Text style={styles.muted}>{label}</Text></View>; }

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg }, body: { padding: 16, gap: 14, paddingBottom: 32 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 }, h1: { color: colors.text, fontSize: 26, fontWeight: '700' },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12 }, avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center' }, flex: { flex: 1 }, name: { color: colors.text, fontSize: 16, fontWeight: '700' }, signIn: { borderWidth: 1, borderColor: colors.border, borderRadius: 18, paddingHorizontal: 14, minHeight: 36, justifyContent: 'center' }, signInTxt: { color: colors.text, fontSize: 12, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 12 },
  premium: { backgroundColor: colors.surface3, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, premiumTitle: { color: colors.text, fontWeight: '700', fontSize: 17 }, premiumSub: { color: colors.muted, fontSize: 12, marginTop: 3 }, try: { color: colors.onAccent, backgroundColor: colors.accent, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, fontSize: 12, fontWeight: '700' },
  stats: { flexDirection: 'row', gap: 8 }, stat: { flex: 1, minHeight: 74, padding: 12, borderRadius: radius.md, backgroundColor: colors.surface }, statValue: { color: colors.text, fontSize: 22, fontWeight: '700' }, storage: { backgroundColor: colors.surface, padding: 14, borderRadius: radius.md, gap: 10 }, storageHead: { flexDirection: 'row', justifyContent: 'space-between' }, storageTitle: { color: colors.text, fontSize: 15, fontWeight: '700' }, bar: { height: 7, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.surface3, flexDirection: 'row' }, barDraft: { flex: 6, backgroundColor: colors.accent }, barCache: { flex: 3, backgroundColor: colors.textTrack }, barDownloads: { flex: 1, backgroundColor: colors.audioTrack }, cacheBtn: { alignSelf: 'flex-start', borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 }, cacheTxt: { color: colors.text, fontSize: 12, fontWeight: '700' }, menu: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface }, menuRow: { minHeight: 52, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border, flexDirection: 'row', alignItems: 'center' }, menuTxt: { color: colors.text, flex: 1, fontSize: 14, fontWeight: '600' },
  debug: { alignItems: 'center', justifyContent: 'center', minHeight: 44, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, borderRadius: radius.md },
  debugTxt: { color: colors.muted, fontWeight: '600' },
});
