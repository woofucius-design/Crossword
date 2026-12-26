import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenBackground } from '@/components/ScreenBackground';
import { GradientText } from '@/components/GradientText';
import { Avatar } from '@/components/Avatar';
import { WordChip } from '@/components/WordChip';
import { colors, radius, shadows, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { useApp } from '@/stores/AppStore';
import { Difficulty } from '@/components/Difficulty';
import { dailyId, getPuzzle, satCount, sizeLabel, hasExpert } from '@/data/puzzles';
import { isDue } from '@/data/retention';
import { aiAvailable } from '@/data/ai';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { RescueCard } from '@/components/RescueCard';
import { PackCard } from '@/components/PackCard';
import { StarterCard } from '@/components/StarterCard';
import { TomorrowCard } from '@/components/TomorrowCard';
import { useInstall } from '@/install';
import Ionicons from '@expo/vector-icons/Ionicons';
import { addDays } from '@/data/corpus';
import { useAccount } from '@/account/AccountProvider';
import { accountsAvailable } from '@/account/config';
import { recapOf, weekStart } from '@/data/recap';
import { localISODate, untilTomorrow } from '@/data/dates';
import { useGamesInProgress } from '@/hooks/useGamesInProgress';

const DATE_FMT = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
});

const TICKER_WORDS = ['ELOQUENT', 'CANDOR', 'ASTUTE', 'NUANCE', 'PRUDENT'];

export default function HomeScreen() {
  const router = useRouter();
  const openPuzzle = useOpenPuzzle();
  const insets = useSafeAreaInsets();
  const { profile, collectedWords, completions, streak, reviewLog, settings, updateSettings, onboarded, completionFor } = useApp();
  // The corpus is finite, so "today's puzzle" holds at the newest published
  // one once the calendar runs past the end.
  const today = dailyId();
  const monday = weekStart(localISODate());
  const lastWeek = useMemo(
    () => recapOf(addDays(monday, -7), completions, collectedWords, reviewLog),
    [monday, completions, collectedWords, reviewLog],
  );
  const account = useAccount();
  const install = useInstall();
  const newcomer = completions.length === 0;
  const todayPuzzle = getPuzzle(today);
  const todayDone = completionFor(today);
  const started = useGamesInProgress().has(today);

  const [tickerIndex, setTickerIndex] = useState(0);
  useEffect(() => {
    const id = setInterval(
      () => setTickerIndex((i) => (i + 1) % TICKER_WORDS.length),
      2200,
    );
    return () => clearInterval(id);
  }, []);

  const stats = useMemo(() => {
    const mastered = collectedWords.filter((w) => w.mastery === 'mastered').length;
    return { collected: collectedWords.length, mastered };
  }, [collectedWords]);

  // Which words could use a review is worked out quietly. No counts, dates or
  // percentages: just an invitation when there is something worth doing.
  const toRefresh = useMemo(
    () => collectedWords.filter(isDue).sort((a, b) => a.retention - b.retention),
    [collectedWords],
  );

  const featured = todayPuzzle.words.filter((w) => w.isMarquee && (w.isSATVocab || todayPuzzle.theme)).slice(0, 4);

  // Class features are real but unbuilt: no backend, no roster, no rank. Until
  // a player actually belongs to a class, showing a rank, a named teacher's
  // "LIVE" challenge and a ticker of classmate activity is just fiction on the
  // home screen. Gated rather than deleted — the schema supports classes and
  // the demo profile still exercises this path.
  const inClass = !!profile.classId;

  return (
    <ScreenBackground floatingOpacity={0.7}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingHorizontal: spacing.screen,
          paddingBottom: 28,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Logo row */}
        <View style={styles.logoRow}>
          <View>
            <GradientText style={styles.logo}>LEXICON</GradientText>
            <Text style={styles.subtitle}>SAT Vocabulary · {DATE_FMT.format(new Date())}</Text>
          </View>
          <Pressable onPress={() => router.push('/(tabs)/profile')}
            accessibilityRole="button"
            accessibilityLabel="Profile"
          >
            <Avatar avatar={profile.avatar} size={38} />
          </Pressable>
        </View>

        {/* A row of zeros is no welcome. Say what this is instead, and open
            with something small enough to finish. */}
        {newcomer && (
          <>
            <Text style={styles.pitch}>
              Solve crosswords. Collect the SAT words. Come back for a new puzzle every day.
            </Text>
            <StarterCard />
          </>
        )}

        {/* Good news first: what would have been a lost streak wasn't. */}
        {streak.saved.includes(addDays(localISODate(), -1)) && !streak.solvedToday && (
          <View style={styles.savedBanner}>
            <Ionicons name="shield-checkmark" size={20} color={colors.masteryNew} />
            <Text style={styles.savedText}>
              A streak saver covered yesterday. Your {streak.count}-day streak is safe.
            </Text>
          </View>
        )}

        <RescueCard />

        {/* From Monday until it has been opened. */}
        {lastWeek.puzzles > 0 && settings.recapSeen !== lastWeek.start && (
          <Pressable
            onPress={() => router.push('/recap')}
            style={({ pressed }) => [styles.recapBanner, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
          >
            <Text style={styles.recapNumber}>{lastWeek.words.length}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.recapTitle}>Your week is ready</Text>
              <Text style={styles.recapBody}>
                {lastWeek.words.length === 1 ? 'new SAT word' : 'new SAT words'} from{' '}
                {lastWeek.puzzles} {lastWeek.puzzles === 1 ? 'puzzle' : 'puzzles'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.text} />
          </Pressable>
        )}

        {/* Stats row */}
        {!newcomer && (
        <View style={styles.statsRow}>
          <StatTile icon="🔥" value={String(profile.streak)} label="Streak" tint={colors.orange} />
          <StatTile icon="📚" value={String(stats.collected)} label="Collected" tint={colors.yellow} />
          <StatTile icon="◆" value={String(stats.mastered)} label="Mastered" tint={colors.masteryMastered} />
          {inClass ? (
            <StatTile icon="🏆" value="#3" label="Class Rank" tint={colors.mint} />
          ) : (
            <StatTile
              icon="🏆"
              value={String(completions.length)}
              label="Solved"
              tint={colors.mint}
            />
          )}
        </View>
        )}

        {/* Daily puzzle card, or once it's solved, the day's sum and tomorrow */}
        {todayDone ? (
          <TomorrowCard />
        ) : (
        <Pressable onPress={() => openPuzzle(today)}>
          <LinearGradient
            colors={['#1B3A5B', '#16293D']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.puzzleCard, shadows.card]}
          >
            <View style={styles.puzzleHeader}>
              <View style={{ flex: 1 }}>
                <View style={styles.badgeRow}>
                  <View style={styles.dailyBadge}>
                    <Text style={styles.dailyBadgeText}>DAILY</Text>
                  </View>
                  <View style={styles.newBadge}>
                    <Text style={styles.newBadgeText}>{started ? 'In progress' : 'Same for everyone'}</Text>
                  </View>
                </View>
                <Text style={styles.puzzleTitle}>
                  {todayPuzzle.name}
                </Text>
                <Text style={styles.puzzleMeta}>
                  <Difficulty of={todayPuzzle} /> · {sizeLabel(todayPuzzle)} · {satCount(todayPuzzle)} SAT words
                  {hasExpert(todayPuzzle) ? ' · Expert clues available' : ''}
                </Text>
              </View>
              <MiniGrid solution={todayPuzzle.solution} />
            </View>

            {/* These are answers, so show only their length. */}
            <Text style={styles.sectionMicro}>
              TODAY'S THEME WORDS, STILL HIDDEN
            </Text>
            <View style={styles.chipRow}>
              {featured.map((w) => (
                <WordChip key={w.id} word={'•'.repeat(w.length)} />
              ))}
            </View>

            <LinearGradient
              colors={[colors.yellow, colors.yellowDark]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.playButton, shadows.gold]}
            >
              <Text style={styles.playButtonText}>
                {started ? '▶  Keep going' : "▶  Play today's puzzle"}
              </Text>
            </LinearGradient>
          </LinearGradient>
        </Pressable>
        )}

        {!newcomer && (
          <View style={{ marginTop: todayDone ? 0 : 12 }}>
            <StarterCard />
            <PackCard />
          </View>
        )}

        {/* Offered only after a first solve: personalising is worth something
            once you've seen what the app does, and is pure friction before. */}
        {!onboarded && completions.length > 0 && (
          <Pressable
            style={styles.setupBanner}
            onPress={() => router.push('/(auth)/onboarding')}
            accessibilityRole="button"
            accessibilityLabel="Personalize your prep"
          >
            <Text style={styles.aiIcon}>✨</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.aiTitle}>Make it yours</Text>
              <Text style={styles.aiBody}>
                Pick an avatar and a name, and set your score goal.
              </Text>
            </View>
            <View style={styles.aiCta}>
              <Text style={styles.aiCtaText}>Set up →</Text>
            </View>
          </Pressable>
        )}

        {install && completions.length >= 2 && !settings.installAsked && (
          <View style={styles.saveOffer}>
            <View style={{ flex: 1 }}>
              <Text style={styles.recapTitle}>Keep it one tap away</Text>
              <Text style={styles.recapBody}>Add LEXICON to your home screen.</Text>
            </View>
            <Pressable
              onPress={() => void install().then(() => updateSettings({ installAsked: true }))}
              style={styles.saveYes}
              accessibilityRole="button"
            >
              <Text style={styles.saveYesText}>Add</Text>
            </Pressable>
            <Pressable
              onPress={() => updateSettings({ installAsked: true })}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Not now"
            >
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </Pressable>
          </View>
        )}

        {/* Offered once there is something worth keeping. */}
        {accountsAvailable &&
          account.status === 'out' &&
          !settings.accountOfferDismissed &&
          (streak.count >= 3 || collectedWords.length >= 20) && (
            <View style={styles.saveOffer}>
              <View style={{ flex: 1 }}>
                <Text style={styles.recapTitle}>Don't lose this</Text>
                <Text style={styles.recapBody}>
                  Save {streak.count >= 2 ? `your ${streak.count}-day streak and ` : ''}
                  {collectedWords.length} words, and play on any device.
                </Text>
              </View>
              <Pressable
                onPress={() => router.push('/account')}
                style={styles.saveYes}
                accessibilityRole="button"
              >
                <Text style={styles.saveYesText}>Save</Text>
              </Pressable>
              <Pressable
                onPress={() => updateSettings({ accountOfferDismissed: true })}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Not now"
              >
                <Ionicons name="close" size={20} color={colors.textMuted} />
              </Pressable>
            </View>
          )}

        {/* An invitation to review */}
        {toRefresh.length > 0 && (
          <Pressable
            style={styles.aiBanner}
            onPress={() =>
              router.navigate({
                pathname: '/(tabs)/review',
                params: { focus: toRefresh.map((w) => w.word).join(',') },
              })
            }
          >
            <Text style={styles.aiIcon}>🧠</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.aiTitle}>
                {toRefresh.length === 1 ? 'Keep it fresh' : 'Keep them fresh'}
              </Text>
              <Text style={styles.aiBody}>
                A quick review of{' '}
                <Text style={styles.aiWords}>
                  {toRefresh.slice(0, 3).map((w) => w.word).join(', ')}
                </Text>{' '}
                will help {toRefresh.length === 1 ? 'it' : 'them'} stick.
              </Text>
            </View>
            <View style={styles.aiCta}>
              <Text style={styles.aiCtaText}>Review →</Text>
            </View>
          </Pressable>
        )}

        {/* Quick actions */}
        <Text style={styles.sectionLabel}>QUICK ACCESS</Text>
        <View style={styles.quickGrid}>
          <QuickAction
            icon="★"
            tint={colors.yellow}
            title="Collection"
            sub={`${stats.collected} words`}
            onPress={() => router.push('/(tabs)/collection')}
          />
          <QuickAction
            icon="↻"
            tint={colors.masteryNew}
            title="Review"
            sub="Cards and quiz"
            onPress={() => router.push('/(tabs)/review')}
          />
          {aiAvailable ? (
            <QuickAction
              icon="✎"
              tint={colors.mint}
              title="Write"
              sub="Passage mode"
              onPress={() => router.push('/write')}
            />
          ) : (
            <QuickAction
              icon="⊞"
              tint={colors.mint}
              title="My Puzzles"
              sub="Replay any time"
              onPress={() => router.push('/(tabs)/puzzles')}
            />
          )}
          <QuickAction
            icon="🏆"
            tint={colors.orange}
            title={inClass ? 'Rankings' : 'Progress'}
            sub={inClass ? "You're #3" : `${stats.mastered} mastered`}
            onPress={() => router.push('/(tabs)/profile')}
          />
        </View>

        {/* Class challenge banner */}
        {inClass && (
        <Pressable onPress={() => router.push('/write')}>
          <LinearGradient
            colors={['#4338CA', '#6366F1']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.classBanner}
          >
            <View style={styles.classIcon}>
              <Text style={{ fontSize: 18 }}>✎</Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.classTitleRow}>
                <Text style={styles.classTitle}>Class Writing Challenge</Text>
                <View style={styles.liveBadge}>
                  <Text style={styles.liveText}>LIVE</Text>
                </View>
              </View>
              <Text style={styles.classSub}>Ms. Harmander · 14 students · Due 3pm</Text>
            </View>
            <View style={styles.joinButton}>
              <Text style={styles.joinText}>Join</Text>
            </View>
          </LinearGradient>
        </Pressable>
        )}

        {/* Activity ticker */}
        {inClass && (
          <View style={styles.ticker}>
            <View style={styles.tickerDot} />
            <Text style={styles.tickerText}>
              Your class just collected{' '}
              <Text style={styles.tickerWord}>{TICKER_WORDS[tickerIndex]}</Text>
            </Text>
          </View>
        )}
      </ScrollView>
    </ScreenBackground>
  );
}

function StatTile({
  icon,
  value,
  label,
  tint,
}: {
  icon: string;
  value: string;
  label: string;
  tint: string;
}) {
  return (
    <View style={styles.statTile}>
      <Text style={styles.statIcon}>{icon}</Text>
      <Text style={[styles.statValue, { color: tint }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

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
              { backgroundColor: cell === '#' ? 'transparent' : 'rgba(255,229,102,0.55)' },
            ]}
          />
        )),
      )}
    </View>
  );
}

function QuickAction({
  icon,
  tint,
  title,
  sub,
  onPress,
}: {
  icon: string;
  tint: string;
  title: string;
  sub: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.quickCard, pressed && { opacity: 0.85 }]}
      onPress={onPress}
    >
      <View style={[styles.quickIcon, { backgroundColor: tint + '22' }]}>
        <Text style={[styles.quickIconText, { color: tint }]}>{icon}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.quickTitle}>{title}</Text>
        <Text style={styles.quickSub}>{sub}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  recapBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: 'rgba(255,229,102,0.35)',
    backgroundColor: 'rgba(255,229,102,0.09)',
  },
  recapNumber: { fontFamily: fonts.display, fontSize: 34, color: colors.yellow },
  recapTitle: { fontFamily: fonts.display, fontSize: 16, color: colors.text },
  recapBody: { fontFamily: fonts.body, fontSize: 13.5, color: 'rgba(255,255,255,0.75)' },
  saveOffer: {
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginTop: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: 'rgba(96,165,250,0.4)',
    backgroundColor: 'rgba(96,165,250,0.1)',
  },
  saveYes: {
    minHeight: 40,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: radius.button,
    backgroundColor: colors.masteryNew,
  },
  saveYesText: { fontFamily: fonts.bodyExtra, fontSize: 14, color: '#0A1B33' },
  savedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    marginBottom: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: 'rgba(96,165,250,0.4)',
    backgroundColor: 'rgba(96,165,250,0.1)',
  },
  savedText: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 14, color: colors.text },
  pitch: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.8)',
    marginBottom: 14,
  },
  logoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  logo: {
    fontFamily: fonts.display,
    fontSize: 26,
    letterSpacing: 1.5,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.cardGap,
    marginBottom: spacing.sectionGap,
  },
  statTile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 11,
    alignItems: 'center',
    gap: 2,
  },
  statIcon: { fontSize: 15, color: colors.masteryMastered },
  statValue: { fontFamily: fonts.display, fontSize: 18 },
  statLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  puzzleCard: {
    borderRadius: radius.cardLarge,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: spacing.sectionGap,
  },
  puzzleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  badgeRow: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  dailyBadge: {
    backgroundColor: colors.yellow,
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  dailyBadgeText: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: '#3A2A00',
    letterSpacing: 0.6,
  },
  newBadge: {
    backgroundColor: 'rgba(52,211,153,0.16)',
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  newBadgeText: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: colors.mint,
    letterSpacing: 0.4,
  },
  puzzleTitle: {
    fontFamily: fonts.display,
    fontSize: 23,
    color: colors.text,
  },
  puzzleMeta: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: colors.textMuted,
    marginTop: 2,
  },
  miniGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 54,
    height: 54,
    gap: 2,
  },
  miniCell: {
    width: 9,
    height: 9,
    borderRadius: 1.5,
  },
  sectionMicro: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 0.8,
    marginTop: 14,
    marginBottom: 7,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  playButton: {
    borderRadius: radius.button,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 14,
  },
  playButtonText: {
    fontFamily: fonts.bodyExtra,
    fontSize: 15,
    color: '#3A2A00',
    letterSpacing: 0.3,
  },
  setupBanner: {
    marginBottom: spacing.sectionGap,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,229,102,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,229,102,0.22)',
    borderRadius: radius.card,
    padding: 12,
    marginTop: 12,
  },
  aiBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(96,165,250,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(96,165,250,0.3)',
    borderRadius: radius.card,
    padding: 12,
    marginBottom: spacing.sectionGap,
  },
  aiIcon: { fontSize: 20 },
  aiTitle: {
    fontFamily: fonts.bodyExtra,
    fontSize: 14,
    color: colors.text,
  },
  aiBody: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: colors.textMuted,
    marginTop: 2,
    lineHeight: 15,
  },
  aiWords: {
    fontFamily: fonts.bodyExtra,
    color: colors.text,
  },
  aiCta: {
    backgroundColor: colors.masteryNew,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  aiCtaText: {
    fontFamily: fonts.bodyExtra,
    fontSize: 12.5,
    color: '#0A1B33',
  },
  sectionLabel: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 0.9,
    marginBottom: 8,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.cardGap,
    marginBottom: spacing.sectionGap,
  },
  quickCard: {
    flexBasis: '47%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  quickIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickIconText: { fontSize: 16 },
  quickTitle: {
    fontFamily: fonts.bodyExtra,
    fontSize: 13,
    color: colors.text,
  },
  quickSub: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 1,
  },
  classBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderRadius: radius.card,
    padding: 12,
    marginBottom: spacing.sectionGap,
  },
  classIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  classTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  classTitle: {
    fontFamily: fonts.bodyExtra,
    fontSize: 13,
    color: colors.text,
  },
  liveBadge: {
    backgroundColor: colors.red,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  liveText: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: colors.text,
    letterSpacing: 0.5,
  },
  classSub: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 2,
  },
  joinButton: {
    backgroundColor: colors.text,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  joinText: {
    fontFamily: fonts.bodyExtra,
    fontSize: 12.5,
    color: '#4338CA',
  },
  ticker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  tickerDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.mint,
  },
  tickerText: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: colors.textMuted,
  },
  tickerWord: {
    fontFamily: fonts.bodyExtra,
    color: colors.yellow,
  },
});
