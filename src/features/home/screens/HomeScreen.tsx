import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@core/navigation/routes';
import { useProject } from '@core/project/projectStore';
import DraftsList from '../components/DraftsList';
import { colors, radius } from '@core/theme';

export default function HomeScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const reset = useProject((s) => s.reset);
  const setProject = useProject((s) => s.setProject);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* Header: logo mark + wordmark, Pro pill, one friendly line. */}
      <View style={styles.top}>
        <View style={styles.brand}>
          <View style={styles.mark}><Icon name="film" size={18} color={colors.onAccent} /></View>
          <Text style={styles.logo}>Cutly<Text style={styles.dot}>.</Text></Text>
        </View>
        <Pressable style={styles.pro} onPress={() => nav.navigate('Paywall')} hitSlop={6} accessibilityRole="button" accessibilityLabel="Go Premium">
          <Icon name="diamond" size={14} color={colors.accent} />
          <Text style={styles.proTxt}>Pro</Text>
        </Pressable>
      </View>
      <Text style={styles.hello}>What will you create today?</Text>

      {/* Main action: hero card. */}
      <Pressable
        style={({ pressed }) => [styles.newCard, pressed && styles.pressed]}
        onPress={() => {
          reset();
          nav.navigate('MediaPicker');
        }}
        accessibilityRole="button"
        accessibilityLabel="New project">
        <Icon name="film-outline" size={150} color={colors.accentLine} style={styles.watermark} />
        <View style={styles.newTop}>
          <View style={styles.plusBox}><Icon name="add" size={34} color={colors.onAccent} /></View>
          <View style={styles.go}><Icon name="arrow-forward" size={18} color={colors.text} /></View>
        </View>
        <Text style={styles.newTitle}>New project</Text>
        <Text style={styles.newSub}>Pick videos and photos to start editing</Text>
        <View style={styles.pills}>
          {([['videocam-outline', 'Video'], ['image-outline', 'Photo'], ['flash-outline', 'Up to 4K']] as const).map(([icon, label]) => (
            <View key={label} style={styles.pill}>
              <Icon name={icon} size={13} color={colors.accent} />
              <Text style={styles.pillTxt}>{label}</Text>
            </View>
          ))}
        </View>
      </Pressable>

      <View style={styles.sectionRow}><Text style={styles.section}>Drafts</Text><Pressable onPress={() => nav.navigate('Drafts')}><Text style={styles.seeAll}>See all</Text></Pressable></View>
      <DraftsList
        onOpen={(json) => {
          setProject(JSON.parse(json));
          nav.navigate('Editor');
        }}
        onStart={() => {
          reset();
          nav.navigate('MediaPicker');
        }}
        onTemplates={() => nav.navigate('Tabs', { screen: 'Templates' } as never)}
      />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  logo: { color: colors.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  dot: { color: colors.accent },
  pro: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accentLine, paddingHorizontal: 14, minHeight: 36, borderRadius: 999 },
  proTxt: { color: colors.accent, fontSize: 13, fontWeight: '800', letterSpacing: 0.3 },
  hello: { color: colors.muted, fontSize: 14, marginTop: -4, marginBottom: 4 },
  newCard: { backgroundColor: colors.accentSoft, borderColor: colors.accentLine, borderWidth: 1, borderRadius: radius.lg, padding: 18, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -24, bottom: -30, transform: [{ rotate: '-14deg' }] },
  newTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 },
  plusBox: { width: 58, height: 58, borderRadius: 18, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.accent },
  go: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center' },
  newTitle: { color: colors.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  newSub: { color: colors.muted, fontSize: 13, marginTop: 4 },
  pills: { flexDirection: 'row', gap: 8, marginTop: 14 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.surface2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  pillTxt: { color: colors.text, fontSize: 11.5, fontWeight: '600' },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  section: { color: colors.text, fontSize: 17, fontWeight: '800' },
  seeAll: { color: colors.accent, fontSize: 13, fontWeight: '700' },
});
