import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { getAuth, GoogleAuthProvider, signInWithCredential } from '@react-native-firebase/auth';
import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';
import { showAlert } from '@shared/ui/AppAlert';
import { colors, radius } from '@core/theme';

GoogleSignin.configure({ webClientId: '12568186663-jo5pemabisaj5jnog1h6knah5t7usq0i.apps.googleusercontent.com' });

export default function SignInScreen() {
  const nav = useNavigation();
  const [busy, setBusy] = useState(false);
  const login = async () => {
    setBusy(true);
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const result = await GoogleSignin.signIn();
      if (!isSuccessResponse(result)) return;
      if (!result.data.idToken) throw new Error('Google did not return an ID token.');
      await signInWithCredential(getAuth(), GoogleAuthProvider.credential(result.data.idToken));
      nav.goBack();
    } catch (error: any) { showAlert('Sign in failed', error?.message ?? 'Please try again.'); }
    finally { setBusy(false); }
  };
  return <SafeAreaView style={styles.root}>
    <View style={styles.header}><Pressable onPress={() => nav.goBack()} disabled={busy} hitSlop={12} accessibilityLabel="Back"><Icon name="chevron-back" size={27} color={colors.text}/></Pressable><Text style={styles.logo}>Cutly<Text style={styles.accent}>.</Text></Text><View style={styles.headerSpace}/></View>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.hero}><View style={styles.iconOuter}><Icon name="person-circle-outline" size={52} color={colors.accent}/></View><Text style={styles.title}>Welcome to Cutly</Text><Text style={styles.subtitle}>Sign in to make your Cutly experience your own.</Text></View>
      <View style={styles.card}><View style={styles.cardIcon}><Icon name="shield-checkmark-outline" size={22} color={colors.accent}/></View><View style={styles.cardText}><Text style={styles.cardTitle}>Your account, made simple</Text><Text style={styles.cardSubtitle}>Use your Google account to sign in securely.</Text></View></View>
      <View style={styles.spacer}/>
      <Pressable accessibilityRole="button" disabled={busy} onPress={login} style={[styles.button, busy && styles.disabled]}>{busy ? <ActivityIndicator color={colors.onAccent}/> : <><Icon name="logo-google" size={20} color={colors.onAccent}/><Text style={styles.buttonText}>Continue with Google</Text></>}</Pressable>
      <Text style={styles.note}>Your drafts stay on this device. Cloud backup is not available yet.</Text>
      <Pressable onPress={() => nav.goBack()} disabled={busy} style={styles.later}><Text style={styles.laterText}>Maybe later</Text></Pressable>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg }, header: { height: 54, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, logo: { color: colors.text, fontSize: 21, fontWeight: '800' }, accent: { color: colors.accent }, headerSpace: { width: 27 }, content: { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 16 }, hero: { alignItems: 'center', paddingTop: 50 }, iconOuter: { width: 92, height: 92, borderRadius: 30, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center', marginBottom: 24 }, title: { color: colors.text, fontSize: 28, fontWeight: '800', textAlign: 'center' }, subtitle: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 10, maxWidth: 280 }, card: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, padding: 16, marginTop: 32 }, cardIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center' }, cardText: { flex: 1 }, cardTitle: { color: colors.text, fontWeight: '700', fontSize: 14 }, cardSubtitle: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 3 }, spacer: { flexGrow: 1, minHeight: 40 }, button: { minHeight: 54, borderRadius: radius.md, backgroundColor: colors.accent, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' }, disabled: { opacity: 0.6 }, buttonText: { color: colors.onAccent, fontSize: 15, fontWeight: '800' }, note: { color: colors.muted, textAlign: 'center', fontSize: 12, lineHeight: 18, marginTop: 14 }, later: { alignItems: 'center', padding: 16 }, laterText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
});
