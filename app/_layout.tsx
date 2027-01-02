import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { fontAssets } from '@/theme/fonts';
import { colors } from '@/theme/tokens';
import { AccountProvider } from '@/account/AccountProvider';
import { ReportSender } from '@/components/ShareSolvesSetting';
import { ShopProvider } from '@/shop/ShopProvider';
import { AppProvider } from '@/stores/AppStore';
import { watchForUpdates } from '@/updates';

// Hold the native splash until the fonts are ready. Without this it hides as
// soon as JS loads, so the app showed a blank navy screen — the placeholder
// below — before the first real paint.
void SplashScreen.preventAutoHideAsync();

/** Whatever breaks below, there is something to see and a way on. */
export { CrashScreen as ErrorBoundary } from '@/components/CrashScreen';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const ready = fontsLoaded || !!fontError;

  useEffect(() => {
    if (fontError) console.warn('Font load error', fontError);
  }, [fontError]);

  useEffect(watchForUpdates, []);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProvider>
          <AccountProvider>
          <ShopProvider>
          <ReportSender />
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.bg },
              animation: 'fade',
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="(auth)/onboarding" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="profile" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="privacy" />
            <Stack.Screen name="terms" />
            <Stack.Screen name="delete-account" />
            <Stack.Screen name="account" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="recap" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="puzzle/[id]" options={{ animation: 'slide_from_right' }} />
          </Stack>
          </ShopProvider>
          </AccountProvider>
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
