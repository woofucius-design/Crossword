import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Tabs, useSegments } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import { Opening } from '@/components/Logo';
import { localISODate } from '@/data/dates';
import { PackUnlocked } from '@/components/PackUnlocked';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { useApp } from '@/stores/AppStore';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from '@react-navigation/native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, maxContentWidth } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useAndroidBack } from '@/hooks/useAndroidBack';
import { rippleGold } from '@/theme/platform';

type Icon = React.ComponentProps<typeof Ionicons>['name'];

/** Outlined, and filled for the tab that is open. */
const TAB_META: Record<string, { label: string; icon: Icon; on: Icon }> = {
  home: { label: 'Home', icon: 'home-outline', on: 'home' },
  puzzles: { label: 'Puzzles', icon: 'grid-outline', on: 'grid' },
  collection: { label: 'Collection', icon: 'library-outline', on: 'library' },
  review: { label: 'Review', icon: 'school-outline', on: 'school' },
  progress: { label: 'Progress', icon: 'stats-chart-outline', on: 'stats-chart' },
};

function TabBar({ state, navigation, onTop }: BottomTabBarProps & { onTop: boolean }) {
  const insets = useSafeAreaInsets();
  const homeIndex = state.routes.findIndex((r) => r.name === 'home');

  // Android convention: back from a secondary tab returns to the first
  // tab, and only exits the app from there. The default pops the whole
  // navigator, which quits mid-review with state lost.
  useAndroidBack(
    useCallback(() => {
      if (state.index === homeIndex || homeIndex < 0) return false;
      navigation.navigate('home' as never);
      return true;
    }, [state.index, homeIndex, navigation]),
    // Privacy, setup and puzzles open above the tabs, which stay mounted and
    // must not answer for them.
    onTop,
  );

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={styles.barInner}>
      {state.routes
        .filter((r) => TAB_META[r.name])
        .map((route) => {
          const routeIndex = state.routes.findIndex((r) => r.key === route.key);
          const focused = state.index === routeIndex;
          const meta = TAB_META[route.name];
          const tint = focused ? colors.yellow : colors.textMuted;

          return (
            <Pressable
              key={route.key}
              style={styles.tab}
              android_ripple={rippleGold()}
              accessibilityRole="tab"
              accessibilityLabel={meta.label}
              aria-selected={focused}
              onPress={() => {
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigation.navigate(route.name);
                }
              }}
            >
              <Ionicons name={focused ? meta.on : meta.icon} size={22} color={tint} />
              <Text style={[styles.label, { color: tint }]} maxFontSizeMultiplier={1.3}>
                {meta.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const onTop = useIsFocused();
  const openPuzzle = useOpenPuzzle();
  const { hydrated, settings, updateSettings } = useApp();
  const still = useReducedMotion();
  // Only on the way in through the front door, so never between a link and its puzzle.
  const segments = useSegments() as string[];
  const [opening, setOpening] = useState(
    () => hydrated && !still && segments.includes('home') && settings.openingOn !== localISODate(),
  );
  useEffect(() => {
    if (opening) updateSettings({ openingOn: localISODate() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Review shows it itself, once a quiz is over: a pack can open in the middle of one.
  const quizzing = segments.includes('review');
  return (
    <>
    <PackUnlocked ready={hydrated && onTop && !quizzing && !opening} onPlay={openPuzzle} />
    <Tabs
      tabBar={(props) => <TabBar {...props} onTop={onTop} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="puzzles" />
      <Tabs.Screen name="collection" />
      <Tabs.Screen name="review" />
      <Tabs.Screen name="progress" />
      <Tabs.Screen name="write" options={{ href: null }} />
    </Tabs>
    {opening && <Opening onDone={() => setOpening(false)} />}
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: 'rgba(13,27,42,0.96)',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
  },
  // Full-bleed bar, but the tabs themselves stay phone-width so they don't
  // drift to the far corners of an iPad or a desktop browser.
  barInner: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: 6,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  label: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    letterSpacing: 0.3,
  },
});
