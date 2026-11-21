import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import HomeScreen from '../screens/HomeScreen';
import TemplatesScreen from '../screens/TemplatesScreen';
import MeScreen from '../screens/MeScreen';
import MediaPickerScreen from '../screens/MediaPickerScreen';
import EditorScreen from '../screens/EditorScreen';
import ExportScreen from '../screens/ExportScreen';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors } from '../theme';

export type RootStackParamList = {
  Tabs: undefined;
  MediaPicker: undefined;
  Editor: undefined;
  Export: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator();

const TAB_ICON: Record<string, [string, string]> = {
  Edit: ['movie-edit', 'movie-edit-outline'],
  Templates: ['view-grid', 'view-grid-outline'],
  Me: ['account-circle', 'account-circle-outline'],
};

function tabIcon(routeName: string) {
  return ({ focused, color, size }: { focused: boolean; color: string; size: number }) => (
    <Icon name={TAB_ICON[routeName][focused ? 0 : 1]} size={size} color={color} />
  );
}

function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarIcon: tabIcon(route.name),
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surface2, borderTopColor: colors.border, height: 64 },
      })}>
      <Tab.Screen name="Edit" component={HomeScreen} />
      <Tab.Screen name="Templates" component={TemplatesScreen} />
      <Tab.Screen name="Me" component={MeScreen} />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="Tabs" component={Tabs} />
      <Stack.Screen name="MediaPicker" component={MediaPickerScreen} />
      <Stack.Screen name="Editor" component={EditorScreen} />
      <Stack.Screen name="Export" component={ExportScreen} />
    </Stack.Navigator>
  );
}
