import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accountsAvailable, googleAvailable } from '@/account/config';
import { selling, shopAvailable } from '@/shop/config';
import { reportsAvailable } from '@/reports/config';
import { ScreenBackground } from '@/components/ScreenBackground';
import { colors, column, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/**
 * Bundled rather than linked, so it is always reachable and always describes
 * the version installed. Keep it true: adding analytics, accounts, ads or the
 * AI backend means changing this text in the same release.
 */
const GUEST: [string, string][] = [
  [
    'What we collect',
    'Nothing. Dexword has no accounts, no ads and no analytics, and it does not send your information anywhere.',
  ],
  [
    'What stays on your device',
    'Your name and avatar if you set them, the words you collect, puzzle progress, solve times, a record of how your last 25 puzzles were solved, how quickly you answer quiz questions, and settings. They are stored on this device so the app can work, and may be included in your own device backups.',
  ],
  [
    'Notifications',
    'If you turn on the daily reminder, your device schedules it by itself. No notification service is involved.',
  ],
  [
    'Sharing',
    'When you tap Share, you choose where the text goes. A puzzle result contains your solve time, hint count, streak, one or two clues from the puzzle and whether you got them, and a link to the puzzle that includes your time. A request to save your streak contains the day you missed and your streak. A weekly recap contains the totals for that week and your streak; the version for a parent also lists some of the words you collected.',
  ],
  ['Deleting your data', 'Deleting the app deletes everything it stored on this device.'],
];

/** With accounts switched on, logging in is the one thing that sends data. */
const WITH_ACCOUNTS: [string, string][] = [
  [
    'What we collect',
    'Without an account, nothing: your progress stays in this browser. If you choose to log in, we keep your email address and your game progress (words, reviews, solved puzzles and times, puzzles left unfinished, streak, and the name, avatar, goal and test date you set). We have no ads and no analytics, and we never sell or share your information for marketing.',
  ],
  [
    'Logging in',
    `${googleAvailable ? "With Google, we receive your email address and basic profile, which includes your name and a link to your photo. We don't use or show the name or photo, and we never see your password or contacts. " : ''}With an email code, we use your address only to send the codes you ask for. Accounts are run by Supabase, which stores this information for us, and Resend delivers the emails.`,
  ],
  [
    'Deleting your account',
    'Open Profile, then Account, then Delete my account. This erases your email and saved progress from our database. Security logs at our provider can hold a record of logins for a short time after that.',
  ],
];
const ON_DEVICE =
  'Puzzles you have started, how quickly you answer quiz questions, your settings, and a copy of your progress. If you log out, the progress is cleared from this browser.';
/** Solve reports, where there is somewhere for them to go. */
const WITH_REPORTS: [string, string] = [
  'Sharing how you solve',
  "Only if you say yes. We then receive, for each puzzle you play: which squares you filled in, in what order and how quickly, the clues you stopped on, the hints you used, how you got each SAT word, whether you finished, the date, and whether you used a touch screen. Reports carry a random code instead of your name, email or location, and we use them only to make the puzzles better. Turn this off, or delete everything you've shared, in Profile. If you're under 18, ask a parent first, and please don't share if you're under 13.",
];
/** Playing is for everyone. Anything that reaches us is not. */
const age = (): [string, string] => [
  'Age',
  `Anyone can play, and we suggest that children play with a parent. ${accountsAvailable ? 'Accounts, sharing how you solve and feedback are' : 'Sharing how you solve and feedback are'} for people 13 and over, so we collect nothing from younger players. We ask for a month and year of birth to check, and don't store them. If someone is under 13, this browser remembers only that, for six months, and anything they had shared is deleted.`,
];
/** What a player writes to us. */
const FEEDBACK: [string, string] = [
  'Feedback',
  "If you send us feedback or a crash report, we get what you wrote, the kind of device and browser, the app version, and the puzzle or error it is about. We don't get your name or email, so we can't write back. Please leave out anything private. It is only sent when you press Send.",
];
const ON_ITS_OWN: [string, string] = [
  'What we collect',
  'Nothing, unless you choose to share how you solve or send us feedback (below). Dexword has no accounts, no ads and no tracking.',
];

/** Packs that cost money, where they are sold. */
const GIVEN: [string, string] = [
  'Free packs',
  "If you take a free pack, we keep a record of which one and when, so it's on every device you log in on. Deleting your account deletes that record and the packs with it.",
];
const BUYING: [string, string] = [
  'Buying packs',
  "Stripe takes the payment on its own page. We never see your card. We give Stripe your email address, a code for your account and which pack you chose, and we keep a record of which packs you have, when you got them and what they cost. Deleting your account deletes that record and the packs with it. Stripe keeps its own record of the payment, as the law requires. If you're under 18, ask a parent before buying.",
];

function sections(): [string, string][] {
  const base: [string, string][] = accountsAvailable
    ? [
        ...WITH_ACCOUNTS,
        ...GUEST.slice(1).map(([h, b]): [string, string] =>
          h === 'What stays on your device' ? [h, ON_DEVICE] : [h, b],
        ),
      ]
    : [...GUEST];
  if (shopAvailable) base.splice(2, 0, selling ? BUYING : GIVEN);
  if (!reportsAvailable()) return base;
  const [first, ...rest] = base;
  return [
    accountsAvailable
      ? [first[0], first[1].replace('We have no ads and no analytics', 'If you agree to, we also receive how you solve puzzles (below). We have no ads or other tracking')]
      : ON_ITS_OWN,
    age(),
    WITH_REPORTS,
    FEEDBACK,
    ...rest,
  ];
}

export default function PrivacyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <ScreenBackground floatingWords={false}>
      <ScrollView
        contentContainerStyle={{
          ...column,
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
        {sections().map(([heading, body]) => (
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
  title: { fontFamily: fonts.display, fontSize: 28, color: colors.text, marginTop: 6 },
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
    color: colors.textSoft,
  },
});
