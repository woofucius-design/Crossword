import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenBackground } from '@/components/ScreenBackground';
import { colors, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/**
 * Bundled rather than linked, so it is always reachable and always describes
 * the version installed. Keep it true: adding analytics, accounts, ads or the
 * AI backend means changing this text in the same release.
 */
const SECTIONS: [string, string][] = [
  [
    'What we collect',
    'Nothing. LEXICON has no accounts, no ads and no analytics, and it does not send your information anywhere.',
  ],
  [
    'What stays on your device',
    'Your name and avatar if you set them, the words you collect, puzzle progress, solve times and settings. They are stored on this device so the app can work, and may be included in your own device backups.',
  ],
  [
    'Notifications',
    'If you turn on the daily reminder, your device schedules it by itself. No notification service is involved.',
  ],
  [
    'Sharing',
    'When you tap Share, you choose where the text goes. A puzzle result contains your solve time, hint count, streak, how many words were new to you, and a link to the puzzle that includes your time. A weekly recap contains the totals for that week and your streak; the version for a parent also lists some of the words you collected.',
  ],
  ['Deleting your data', 'Deleting the app deletes everything it stored on this device.'],
];

export default function PrivacyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <ScreenBackground floatingWords={false}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingHorizontal: spacing.screen,
          paddingBottom: insets.bottom + 32,
        }}
      >
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          hitSlop={12}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Privacy</Text>
        {SECTIONS.map(([heading, body]) => (
          <React.Fragment key={heading}>
            <Text style={styles.heading}>{heading}</Text>
            <Text style={styles.body}>{body}</Text>
          </React.Fragment>
        ))}
      </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  back: { width: 36, height: 36, justifyContent: 'center' },
  title: { fontFamily: fonts.display, fontSize: 26, color: colors.text, marginTop: 6 },
  heading: {
    fontFamily: fonts.bodyExtra,
    fontSize: 15,
    color: colors.yellow,
    marginTop: 22,
    marginBottom: 4,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: 'rgba(255,255,255,0.8)',
  },
});
