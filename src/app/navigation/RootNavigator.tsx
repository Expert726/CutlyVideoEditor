import React, { useEffect, useState } from 'react';
import { DraftsScreen, HomeScreen } from '@features/home';
import { EditorScreen, MediaPickerScreen } from '@features/editor';
import { TemplateEditScreen, TemplateFillScreen, TemplatePreviewScreen, TemplatesScreen } from '@features/templates';
import { ExportScreen } from '@features/export';
import { ExportPlayerScreen, ExportsScreen } from '@features/library';
import { MeScreen, PaywallScreen, SettingsScreen, SignInScreen } from '@features/account';
import { OnboardingScreen } from '@features/onboarding';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { RootStackParamList } from '@core/navigation/routes';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@core/theme';
import { getSetting } from '@core/engine/VideoEngine';


const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator();

const TAB_ICON: Record<string, [string, string]> = {
  Edit: ['movie-edit', 'movie-edit-outline'],
  Templates: ['view-grid', 'view-grid-outline'],
  Exports: ['play-box-multiple', 'play-box-multiple-outline'],
  Me: ['account-circle', 'account-circle-outline'],
};

function tabIcon(routeName: string) {
  return ({ focused, color, size }: { focused: boolean; color: string; size: number }) => (
    <Icon name={TAB_ICON[routeName][focused ? 0 : 1]} size={Math.min(size, 23)} color={color} />
  );
}

function Tabs() {
  // Lift the bar above the gesture / 3-button navigation area instead of a fixed height.
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 10);
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarIcon: tabIcon(route.name),
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: [tabStyles.bar, { height: 58 + bottom, paddingBottom: bottom }],
        tabBarItemStyle: tabStyles.item,
        tabBarLabelStyle: tabStyles.label,
      })}>
      <Tab.Screen name="Edit" component={HomeScreen} />
      <Tab.Screen name="Templates" component={TemplatesScreen} />
      <Tab.Screen name="Exports" component={ExportsScreen} />
      <Tab.Screen name="Me" component={MeScreen} />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  // Keep the first-run experience out of the tab history. A failure to read the tiny
  // preference file should never block editing, so it falls back to the app.
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => { getSetting('onboarding.done').then((v) => setReady(v === 'true')).catch(() => setReady(true)); }, []);
  if (ready === null) return null;
  return (
    <Stack.Navigator initialRouteName={ready ? 'Tabs' : 'Onboarding'} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="Tabs" component={Tabs} />
      <Stack.Screen name="MediaPicker" component={MediaPickerScreen} />
      <Stack.Screen name="Editor" component={EditorScreen} />
      <Stack.Screen name="Export" component={ExportScreen} />
      <Stack.Screen name="TemplatePreview" component={TemplatePreviewScreen} />
      <Stack.Screen name="TemplateFill" component={TemplateFillScreen} />
      <Stack.Screen name="TemplateEdit" component={TemplateEditScreen} />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen name="Drafts" component={DraftsScreen} />
      <Stack.Screen name="Onboarding" component={OnboardingScreen} />
      <Stack.Screen name="SignIn" component={SignInScreen} />
      <Stack.Screen name="Exports" component={ExportsScreen} />
      <Stack.Screen name="ExportPlayer" component={ExportPlayerScreen} />
      <Stack.Screen name="Paywall" component={PaywallScreen} options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
    </Stack.Navigator>
  );
}

const tabStyles = StyleSheet.create({
  bar: { backgroundColor: colors.surface2, borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6, elevation: 0 },
  item: { paddingVertical: 2 },
  label: { fontSize: 11, fontWeight: '600', marginTop: 2 },
});
