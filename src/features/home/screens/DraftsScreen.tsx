import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@core/navigation/routes';
import DraftsList from '../components/DraftsList';
import { useProject } from '@core/project/projectStore';
import { colors } from '@core/theme';

export default function DraftsScreen() { const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>(); const setProject = useProject((s) => s.setProject); const reset = useProject((s) => s.reset); return <SafeAreaView style={styles.root}><View style={styles.header}><Pressable onPress={() => nav.goBack()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back"><Icon name="chevron-back" size={28} color={colors.text}/></Pressable><Text style={styles.title}>Drafts</Text></View><DraftsList onOpen={(json) => { setProject(JSON.parse(json)); nav.navigate('Editor'); }} onStart={() => { reset(); nav.navigate('MediaPicker'); }} onTemplates={() => nav.navigate('Tabs', { screen: 'Templates' } as never)}/></SafeAreaView>; }
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20 }, header: { height: 62, flexDirection: 'row', alignItems: 'center', gap: 12 }, title: { color: colors.text, fontSize: 27, fontWeight: '800' } });
