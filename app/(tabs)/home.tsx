import React from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ScreenBackground } from '@/components/ScreenBackground';
import { HomeLogo } from '@/components/Logo';
import { Button } from '@/components/Button';
import { CardPress } from '@/components/CardPress';
import { Difficulty } from '@/components/Difficulty';
import { KeepGoing } from '@/components/KeepGoing';
import { Offer } from '@/components/Offer';
import { PackCard } from '@/components/PackCard';
import { ProfileLink } from '@/components/ProfileLink';
import { MasteryTiles } from '@/components/MasteryTiles';
import { MiniGrid } from '@/components/MiniGrid';
import { RescueCard } from '@/components/RescueCard';
import { AskToShare } from '@/components/AskToShare';
import { StarterCard } from '@/components/StarterCard';
import { StatTiles } from '@/components/StatTiles';
import { TomorrowCard } from '@/components/TomorrowCard';
import { WeekCard } from '@/components/WeekCard';
import { Welcome } from '@/components/Welcome';
import { warmingUp } from '@/game/warmUp';
import { colors, column, radius, shadows, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useApp } from '@/stores/AppStore';
import { dailyId, getPuzzle, nextStarter, satCount, sizeLabel } from '@/data/puzzles';
import { aiAvailable } from '@/data/ai';
import { addDays } from '@/data/corpus';
import { localISODate } from '@/data/dates';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { useGamesUnderway } from '@/hooks/useGamesInProgress';
import { useInstall } from '@/install';
import { useGuest } from '@/account/useGuest';
import { WelcomeBack } from '@/components/WelcomeBack';
import { useGifts } from '@/shop/gifts';
import { useShop } from '@/shop/ShopProvider';
import { SaveOffer, useSaveAsk } from '@/components/SaveOffer';

const DATE_FMT = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
});
/** "Wed, Dec 30", where Log in needs the room. */
const SHORT_DATE = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

/**
 * What to do now, most important first: for a newcomer one small puzzle, then today's puzzle, any left part way, words ready to
 * quiz, the pack being played, then last week's recap while it is new. One gold button at a time.
 */
export default function HomeScreen() {
  const router = useRouter();
  const openPuzzle = useOpenPuzzle();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { collectedWords, completions, streak, settings, updateSettings, onboarded, completionFor, solvedIds } = useApp();
  // The corpus is finite, so "today's puzzle" holds at the newest published
  // one once the calendar runs past the end.
  const today = dailyId();
  const saveAsk = useSaveAsk();
  const install = useInstall();
  const guest = useGuest();
  /** Has an account, as far as this device can tell, and isn't in it. */
  const away = guest && settings.hadAccount;
  const { gifts, chosen } = useGifts();
  useFocusEffect(useShop().look);
  const newcomer = completions.length === 0;
  const puzzle = getPuzzle(today);
  const todayDone = !!completionFor(today);
  const underway = useGamesUnderway();
  const started = underway.some((g) => g.puzzle.id === today);
  // Today's has its own card until it is solved, and a newcomer's first one does too.
  const starter = nextStarter(solvedIds);
  /** Few enough solves that a small starter leads, and not yet a full-size daily. */
  const warming = warmingUp(completions) && !!starter;
  const others = underway.filter(({ puzzle: { id } }) => (id !== today || todayDone) && !(warming && id === starter));
  /** Nothing solved, and nothing begun but the first starter. */
  const welcome = newcomer && !away && underway.every((g) => g.puzzle.id === starter);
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
          <HomeLogo note={(guest && width < 390 ? SHORT_DATE : DATE_FMT).format(new Date())} />
          <ProfileLink />
        </View>

        {/* A row of zeros is no welcome. Someone back on a new device is asked to log in first,
            and one who went past the first puzzle has shown they can find their own way. */}
        {away && <WelcomeBack playing={!newcomer} onLogin={() => router.push('/account')} />}
        {welcome && (
          <Welcome started={underway.some((g) => g.puzzle.id === starter)} onLogin={guest ? () => router.push('/account') : undefined} />
        )}
        {!newcomer && <StatTiles />}
        {/* Most of all when it was the first one that beat them. */}
        <AskToShare games={underway} solves={completions.length} saving={saveAsk} />
        {/* The next small one leads until they have done a few. */}
        {!welcome && warming && <StarterCard primary={!away} />}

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
        {welcome ? null : todayDone ? (
          <TomorrowCard />
        ) : warming ? (
          <Offer
            icon="calendar-outline"
            title="Today's puzzle"
            body={`${puzzle.difficulty}, ${sizeLabel(puzzle)}. A bigger one, for when you've warmed up.`}
            action={started ? 'Resume' : 'Play'}
            onPress={() => openPuzzle(today)}
          />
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
                  </Text>
                </View>
                <MiniGrid solution={puzzle.solution} show={5} />
              </View>
              <Button
                icon="play"
                label={started ? 'Keep going' : "Play today's puzzle"}
                onPress={() => openPuzzle(today)}
              />
            </LinearGradient>
          </CardPress>
        )}

        <KeepGoing games={others} primary={todayDone} />

        {!newcomer && (
          <>
            <MasteryTiles />
            {!warming && <StarterCard primary={goOn} />}
            {/* The quiz has its own tile above. */}
            <PackCard primary={goOn && !starter} hasQuiz={false} />
            {/* Only while last week's is news. The Progress tab always has it. */}
            <WeekCard which="last" />
          </>
        )}

        {/* If the results didn't settle it. */}
        {saveAsk && !away && <SaveOffer onSave={() => router.push('/account')} />}

        {/* Offered only after a first solve: personalising is worth something
            once you've seen what the app does, and is pure friction before. */}
        {!onboarded && !newcomer && !saveAsk && (
          <Offer
            icon="person-circle-outline"
            title="Make it yours"
            body="Pick an avatar and a name, and set your score goal."
            action="Set up"
            onPress={() => router.push('/(auth)/onboarding')}
          />
        )}

        {/* Once they have played enough to know their level. Before that it only waits on Puzzles. */}
        {gifts.length > 0 && !chosen && completions.length >= 5 && !settings.giftSeen && !saveAsk && (
          <Offer
            icon="gift-outline"
            title="Pick your free pack"
            body="You've played enough to know your level. One pack, any level."
            action="Pick"
            onPress={() => router.navigate('/(tabs)/puzzles')}
            onDismiss={() => updateSettings({ giftSeen: true })}
          />
        )}

        {install && completions.length >= 2 && !settings.installAsked && !saveAsk && (
          <Offer
            icon="phone-portrait-outline"
            title="Keep it one tap away"
            body="Add Dexword to your home screen."
            action="Add"
            onPress={() => void install().then(() => updateSettings({ installAsked: true }))}
            onDismiss={() => updateSettings({ installAsked: true })}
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

const styles = StyleSheet.create({
  logoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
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
});
