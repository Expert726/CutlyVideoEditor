import React, { useEffect, useState } from 'react';
import { DraftsScreen, HomeScreen } from '@features/home';
import { EditorScreen, MediaPickerScreen } from '@features/editor';
import { QuickTemplateScreen, TemplateFeedScreen, TemplateEditScreen, TemplateFillScreen, TemplatePreviewScreen, TemplatesScreen } from '@features/templates';
import { ExportScreen } from '@features/export';
import { ExportPlayerScreen, ExportsScreen } from '@features/library';
import { MeScreen, PaywallScreen, SettingsScreen, SignInScreen } from '@features/account';
import { OnboardingScreen } from '@features/onboarding';
import { MagicFilterScreen } from '@features/magic';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import TabBar from './TabBar';
import type { RootStackParamList } from '@core/navigation/routes';
import { colors } from '@core/theme';
import { getSetting } from '@core/engine/VideoEngine';


const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator();

const renderTabBar = (props: BottomTabBarProps) => <TabBar {...props} />;

function Tabs() {
  return (
    <Tab.Navigator tabBar={renderTabBar} screenOptions={{ headerShown: false }}>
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
      <Stack.Screen name="TemplateFeed" component={TemplateFeedScreen} options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="TemplateFill" component={TemplateFillScreen} />
      <Stack.Screen name="TemplateEdit" component={TemplateEditScreen} />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen name="Drafts" component={DraftsScreen} />
      <Stack.Screen name="Onboarding" component={OnboardingScreen} />
      <Stack.Screen name="SignIn" component={SignInScreen} />
      <Stack.Screen name="Exports" component={ExportsScreen} />
      <Stack.Screen name="ExportPlayer" component={ExportPlayerScreen} />
      <Stack.Screen name="QuickTemplate" component={QuickTemplateScreen} options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="MagicFilter" component={MagicFilterScreen} options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="Paywall" component={PaywallScreen} options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
    </Stack.Navigator>
  );
}

