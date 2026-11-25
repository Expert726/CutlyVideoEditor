import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { showAlert } from '@shared/ui/AppAlert';
import { colors, radius } from '@core/theme';
import { usePremium } from '@core/premium/premiumStore';

const benefits = ['No watermark on exports', 'No ads', 'All premium templates', 'All filters, stickers & music', 'Export 1080p at 60 fps'];
export default function PaywallScreen() {
  const nav = useNavigation();
  const [plan, setPlan] = useState<'yearly' | 'weekly'>('yearly');
  const setPro = usePremium(s => s.setPro);
  const confirm = () => showAlert('Confirm subscription', `${plan === 'yearly' ? 'Yearly: 3 days free, then Rs 2,999 per year' : 'Weekly: Rs 299 per week'}. This is a test subscription; no payment will be made.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Confirm', onPress: () => { setPro(true); showAlert('Premium activated', 'Your test subscription is active for this app session.', [{ text: 'OK', onPress: () => nav.goBack() }]); } },
  ]);
  const restore = () => showAlert('Restore purchases', 'There are no purchases to restore in this test version.');
  return <SafeAreaView style={styles.root}>
    <View style={styles.header}><Pressable onPress={restore} hitSlop={10}><Text style={styles.muted}>Restore</Text></Pressable><Pressable onPress={() => nav.goBack()} hitSlop={12} accessibilityLabel="Close"><Icon name="close" size={30} color={colors.muted} /></Pressable></View>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.badge}><Icon name="sparkles" size={13} color={colors.accent}/><Text style={styles.badgeText}>CUTLY PREMIUM</Text></View><Text style={styles.title}>Create without limits.</Text><Text style={styles.subtitle}>Everything you need to make your best videos.</Text>
      <View style={styles.benefits}>{benefits.map(item => <View style={styles.benefit} key={item}><View style={styles.check}><Icon name="checkmark" size={22} color={colors.accent}/></View><Text style={styles.benefitText}>{item}</Text></View>)}</View>
      {(['yearly', 'weekly'] as const).map(item => <Pressable key={item} accessibilityRole="radio" accessibilityState={{ checked: plan === item }} onPress={() => setPlan(item)} style={[styles.plan, plan === item && styles.planSelected]}>
        {item === 'yearly' && <View style={styles.value}><Text style={styles.valueText}>BEST VALUE</Text></View>}<View style={[styles.radio, plan === item && styles.radioSelected]}>{plan === item && <View style={styles.radioDot}/>}</View><View style={styles.planInfo}><Text style={styles.planTitle}>{item === 'yearly' ? 'Yearly' : 'Weekly'}</Text><Text style={styles.planSub}>{item === 'yearly' ? '3 days free, then Rs 2,999 / year' : 'Cancel anytime'}</Text></View><Text style={styles.price}>{item === 'yearly' ? 'Rs 58/wk' : 'Rs 299/wk'}</Text>
      </Pressable>)}<View style={styles.spacer}/><Pressable style={styles.cta} onPress={confirm}><Text style={styles.ctaText}>{plan === 'yearly' ? 'Start 3-day free trial' : 'Continue with weekly'}</Text></Pressable><Text style={styles.disclaimer}>{plan === 'yearly' ? 'Free for 3 days, then Rs 2,999 per year. Cancel anytime in Google Play.' : 'Rs 299 per week. Cancel anytime in Google Play.'}</Text><View style={styles.links}><Text style={styles.link} onPress={() => showAlert('Terms', 'Terms will be available in a future update.')}>Terms</Text><Text style={styles.muted}> · </Text><Text style={styles.link} onPress={() => showAlert('Privacy', 'Privacy information will be available in a future update.')}>Privacy</Text></View>
    </ScrollView>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg }, header: { paddingHorizontal: 20, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, muted: { color: colors.muted, fontSize: 13, fontWeight: '600' }, content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 16, flexGrow: 1 }, badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface3, borderRadius: radius.lg, paddingHorizontal: 11, paddingVertical: 6 }, badgeText: { color: colors.accent, fontWeight: '800', fontSize: 11, letterSpacing: 0.5 }, title: { color: colors.text, fontSize: 27, fontWeight: '800', marginTop: 12 }, subtitle: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 5 }, benefits: { gap: 10, marginTop: 22, marginBottom: 25 }, benefit: { flexDirection: 'row', alignItems: 'center', gap: 12 }, check: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center' }, benefitText: { color: colors.text, fontSize: 15, fontWeight: '500', flex: 1 }, plan: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 }, planSelected: { borderColor: colors.accent, backgroundColor: colors.surface3 }, value: { position: 'absolute', right: 14, top: -10, backgroundColor: colors.accent, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }, valueText: { color: colors.onAccent, fontWeight: '800', fontSize: 10 }, radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }, radioSelected: { borderColor: colors.accent }, radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent }, planInfo: { flex: 1 }, planTitle: { color: colors.text, fontWeight: '700', fontSize: 16 }, planSub: { color: colors.muted, fontSize: 12, marginTop: 3 }, price: { color: colors.text, fontWeight: '800', fontSize: 16 }, spacer: { flexGrow: 1, minHeight: 24 }, cta: { backgroundColor: colors.accent, borderRadius: radius.md, minHeight: 50, alignItems: 'center', justifyContent: 'center' }, ctaText: { color: colors.onAccent, fontWeight: '800', fontSize: 15 }, disclaimer: { color: colors.muted, textAlign: 'center', marginTop: 10, fontSize: 12, lineHeight: 17 }, links: { flexDirection: 'row', justifyContent: 'center', marginTop: 10 }, link: { color: colors.muted, textDecorationLine: 'underline', fontSize: 12 },
});
