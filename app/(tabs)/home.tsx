import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ScreenBackground } from '@/components/ScreenBackground';
import { GradientText } from '@/components/GradientText';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { CardPress } from '@/components/CardPress';
import { Difficulty } from '@/components/Difficulty';
import { KeepGoing } from '@/components/KeepGoing';
import { Offer } from '@/components/Offer';
import { PackCard } from '@/components/PackCard';
import { QuizCard } from '@/components/QuizStatus';
import { RescueCard } from '@/components/RescueCard';
import { StarterCard } from '@/components/StarterCard';
import { StatTiles } from '@/components/StatTiles';
import { TomorrowCard } from '@/components/TomorrowCard';
import { WeekCard } from '@/components/WeekCard';
import { colors, column, radius, shadows, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useApp } from '@/stores/AppStore';
import { dailyId, getPuzzle, hasExpert, nextStarter, satCount, sizeLabel } from '@/data/puzzles';
import { aiAvailable } from '@/data/ai';
import { addDays } from '@/data/corpus';
import { localISODate } from '@/data/dates';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { useGamesUnderway } from '@/hooks/useGamesInProgress';
import { useInstall } from '@/install';
import { useAccount } from '@/account/AccountProvider';
import { accountsAvailable } from '@/account/config';

const DATE_FMT = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
});

/**
 * What to do now, most important first: today's puzzle, any left part way, words ready to
 * quiz, the pack being played, then how the week is going. One gold button at a time.
 */
export default function HomeScreen() {
  const router = useRouter();
  const openPuzzle = useOpenPuzzle();
  const insets = useSafeAreaInsets();
  const { profile, collectedWords, completions, streak, settings, updateSettings, onboarded, completionFor, solvedIds } = useApp();
  // The corpus is finite, so "today's puzzle" holds at the newest published
  // one once the calendar runs past the end.
  const today = dailyId();
  const account = useAccount();
  const install = useInstall();
  const newcomer = completions.length === 0;
  const puzzle = getPuzzle(today);
  const todayDone = !!completionFor(today);
  const underway = useGamesUnderway();
  const started = underway.some((g) => g.puzzle.id === today);
  // Today's has its own card until it is solved, and a newcomer's first one does too.
  const starter = nextStarter(solvedIds);
  const others = underway.filter(({ puzzle: { id } }) => (id !== today || todayDone) && !(newcomer && id === starter));
  // Once today's is done, one thing takes over the gold button: what was left part way,
  // or else the next in a pack.
  const goOn = todayDone && others.length === 0;

  return (
    <ScreenBackground floatingWords={false}>
      <ScrollView
        contentContainerStyle={{
          ...column,
          paddingTop: insets.top + 8,
          paddingHorizontal: spacing.screen,
          paddingBottom: 28,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.logoRow}>
          <View>
            <GradientText style={styles.logo}>LEXICON</GradientText>
            <Text style={styles.subtitle}>{DATE_FMT.format(new Date())}</Text>
          </View>
          <Pressable
            onPress={() => router.push('/(tabs)/profile')}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Profile"
          >
            <Avatar avatar={profile.avatar} size={38} />
          </Pressable>
        </View>

        {/* A row of zeros is no welcome. Say what this is instead, and open
            with something small enough to finish. */}
        {newcomer ? (
          <>
            <Text style={styles.pitch}>
              Solve crosswords. Collect the SAT words. Come back for a new puzzle every day.
            </Text>
            <StarterCard primary />
          </>
        ) : (
          <StatTiles />
        )}

        {/* Good news first: what would have been a lost streak wasn't. */}
        {streak.saved.includes(addDays(localISODate(), -1)) && !streak.solvedToday && (
          <View style={styles.saved}>
            <Ionicons name="shield-checkmark" size={20} color={colors.masteryNew} />
            <Text style={styles.savedText}>
              A streak saver covered yesterday. Your {streak.count}-day streak is safe.
            </Text>
          </View>
        )}

        <RescueCard />

        {/* Today's puzzle, or once it's solved, the day's sum and tomorrow. */}
        {todayDone ? (
          <TomorrowCard />
        ) : (
          <CardPress onPress={() => openPuzzle(today)} style={{ marginBottom: 12 }}>
            <LinearGradient
              colors={['#1B3A5B', '#16293D']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.daily, shadows.card]}
            >
              <View style={styles.dailyHead}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.overline}>{started ? 'IN PROGRESS' : 'TODAY'}</Text>
                  <Text style={styles.dailyTitle}>{puzzle.name}</Text>
                  <Text style={styles.dailyMeta}>
                    <Difficulty of={puzzle} /> · {sizeLabel(puzzle)} · {satCount(puzzle)} SAT words
                    {hasExpert(puzzle) ? ' · Expert clues available' : ''}
                  </Text>
                </View>
                <MiniGrid solution={puzzle.solution} />
              </View>
              <Button
                icon="play"
                variant={newcomer ? 'secondary' : 'primary'}
                label={started ? 'Keep going' : "Play today's puzzle"}
                onPress={() => openPuzzle(today)}
              />
            </LinearGradient>
          </CardPress>
        )}

        <KeepGoing games={others} primary={todayDone} />

        {!newcomer && (
          <>
            <QuizCard onQuiz={() => router.navigate({ pathname: '/(tabs)/review', params: { mode: 'quiz' } })} />
            <StarterCard primary={goOn} />
            {/* The quiz has its own card above. */}
            <PackCard primary={goOn && !starter} hasQuiz={false} />
            <WeekCard />
          </>
        )}

        {/* Offered only after a first solve: personalising is worth something
            once you've seen what the app does, and is pure friction before. */}
        {!onboarded && !newcomer && (
          <Offer
            icon="person-circle-outline"
            title="Make it yours"
            body="Pick an avatar and a name, and set your score goal."
            action="Set up"
            onPress={() => router.push('/(auth)/onboarding')}
          />
        )}

        {install && completions.length >= 2 && !settings.installAsked && (
          <Offer
            icon="phone-portrait-outline"
            title="Keep it one tap away"
            body="Add LEXICON to your home screen."
            action="Add"
            onPress={() => void install().then(() => updateSettings({ installAsked: true }))}
            onDismiss={() => updateSettings({ installAsked: true })}
          />
        )}

        {/* Offered once there is something worth keeping. */}
        {accountsAvailable &&
          account.status === 'out' &&
          !settings.accountOfferDismissed &&
          (streak.count >= 3 || collectedWords.length >= 20) && (
            <Offer
              icon="cloud-upload-outline"
              title="Don't lose this"
              body={`Save ${streak.count >= 2 ? `your ${streak.count}-day streak and ` : ''}${collectedWords.length} words, and play on any device.`}
              action="Save"
              onPress={() => router.push('/account')}
              onDismiss={() => updateSettings({ accountOfferDismissed: true })}
            />
          )}

        {/* The only way to it: it has no tab. */}
        {aiAvailable && (
          <Offer
            icon="create-outline"
            title="Write a passage"
            body="Use your words in a paragraph and get feedback."
            action="Write"
            onPress={() => router.push('/write')}
          />
        )}
      </ScrollView>
    </ScreenBackground>
  );
}

/** The corner of the real grid. */
function MiniGrid({ solution }: { solution: string[][] }) {
  const preview = solution.slice(0, 5).map((row) => row.slice(0, 5));
  return (
    <View style={styles.miniGrid}>
      {preview.flatMap((row, r) =>
        row.map((cell, c) => (
          <View
            key={`${r},${c}`}
            style={[
              styles.miniCell,
              { backgroundColor: cell === '#' ? 'transparent' : colors.goldLine },
            ]}
          />
        )),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  logoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  logo: { fontFamily: fonts.display, fontSize: 28, letterSpacing: 1.5 },
  subtitle: { fontFamily: fonts.body, fontSize: 14, color: colors.textMuted, marginTop: 1 },
  pitch: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.textSoft, marginBottom: 14 },
  saved: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    marginBottom: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.blueLine,
    backgroundColor: colors.blueFill,
  },
  savedText: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 19, color: colors.text },
  daily: { padding: 16, gap: 16, borderRadius: radius.cardLarge, borderWidth: 1, borderColor: colors.border },
  dailyHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  overline: { fontFamily: fonts.bodyExtra, fontSize: 11, letterSpacing: 0.9, color: colors.yellow },
  dailyTitle: { fontFamily: fonts.display, fontSize: 22, color: colors.text, marginTop: 3 },
  dailyMeta: { fontFamily: fonts.body, fontSize: 14, color: colors.textSoft, marginTop: 3 },
  miniGrid: { flexDirection: 'row', flexWrap: 'wrap', width: 54, height: 54, gap: 2 },
  miniCell: { width: 9, height: 9, borderRadius: 1.5 },
});
