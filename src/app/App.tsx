import React from 'react';
import { StatusBar, StyleSheet } from 'react-native';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import RootNavigator from './navigation/RootNavigator';
import { AppAlertHost } from '@shared/ui/AppAlert';
import { colors } from '@core/theme';
import { bootstrap } from './bootstrap';

// Plug features into core before the first screen renders.
bootstrap();

const navTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.surface2, text: colors.text, primary: colors.accent, border: colors.border },
};

export default function App() {
  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
        <NavigationContainer theme={navTheme}>
          <RootNavigator />
        </NavigationContainer>
        {/* iOS-style alerts for the whole app: showAlert() from src/shared/ui/AppAlert */}
        <AppAlertHost />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
