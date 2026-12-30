import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button } from '@/components/Button';
import { Difficulty } from '@/components/Difficulty';
import { EmptyState } from '@/components/EmptyState';
import { LearnedHere } from '@/components/LearnedHere';
import { LevelBars } from '@/components/LevelBars';
import { MonthCard } from '@/components/MonthCard';
import { ScreenBackground } from '@/components/ScreenBackground';
import { ScreenTitle } from '@/components/ScreenTitle';
import { lastWeekIsNews, WeekCard } from '@/components/WeekCard';
import { addDays } from '@/data/corpus';
import { fmtClock, localISODate } from '@/data/dates';
import { dailyId, getPuzzle, nextStarter } from '@/data/puzzles';
import { countOf, pastWeeks, weekLabel, weekStart } from '@/data/recap';
import { isCurrent } from '@/data/solves';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { useApp } from '@/stores/AppStore';
import { colors, column, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

const WEEKS = 3;
const SOLVES = 5;

/** How it is going: this week, the streak, the words, then what came before. */
export default function ProgressScreen() {
  const router = useRouter();
  const openPuzzle = useOpenPuzzle();
  const insets = useSafeAreaInsets();
  const { completions, collectedWords, reviewLog, solvedIds, settings } = useApp();
  const [allWeeks, setAllWeeks] = useState(false);
  const [solves, setSolves] = useState(SOLVES);
  // "learned" from a puzzle's results, to land on the words it spoke of.
  const { show } = useLocalSearchParams<{ show?: string }>();
  const navigation = useNavigation();
  const scroller = useRef<ScrollView>(null);
  const learnedAt = useRef(0);
  const toLearned = () => scroller.current?.scrollTo({ y: Math.max(0, learnedAt.current - 90), animated: false });
  useFocusEffect(
    useCallback(() => {
      if (show !== 'learned') return;
      const id = setTimeout(toLearned, 60);
      // Used up on leaving, or every later visit would land here too.
      return () => {
        clearTimeout(id);
        navigation.setParams({ show: '' } as never);
      };
    }, [show, navigation]),
  );

  const weeks = useMemo(
    () => {
      const past = pastWeeks(completions, collectedWords, reviewLog);
      // Last week joins the list once its card above has gone.
      const last = addDays(weekStart(localISODate()), -7);
      return past[0]?.start === last && past[0].puzzles > 0 && lastWeekIsNews(settings) ? past.slice(1) : past;
    },
    [completions, collectedWords, reviewLog, settings],
  );
  // Only what can still be opened: a puzzle since replaced has no results to show.
  const solved = useMemo(
    () =>
      completions
        .filter((c) => isCurrent(c) && getPuzzle(c.puzzleId).id === c.puzzleId)
        .sort((a, b) => b.completedAt.localeCompare(a.completedAt)),
    [completions],
  );
  const mastered = collectedWords.filter((w) => w.mastery === 'mastered').length;

  return (
    <ScreenBackground floatingWords={false}>
      <ScrollView
        ref={scroller}
        contentContainerStyle={{
          ...column,
          paddingTop: insets.top + 8,
          paddingHorizontal: spacing.screen,
          paddingBottom: 32,
        }}
        showsVerticalScrollIndicator={false}
      >
        <ScreenTitle title="Progress" />
        {completions.length === 0 ? (
          <EmptyState
            icon="stats-chart-outline"
            title="Your progress starts here"
            body="Solve a puzzle and your week, your streak and the words you're learning will add up on this page."
          >
            <Button
              label="Play a puzzle"
              icon="play"
              onPress={() => openPuzzle(nextStarter(solvedIds) ?? dailyId())}
            />
          </EmptyState>
        ) : (
          <>
            <WeekCard which="last" />
            <WeekCard which="this" />

            <Text style={styles.section}>Streak</Text>
            <MonthCard />

            {collectedWords.length > 0 && (
              <>
                <Section title="Words" note={`${mastered} of ${collectedWords.length} mastered`} />
                <LevelBars />
                <View
                  onLayout={(e) => {
                    learnedAt.current = e.nativeEvent.layout.y;
                    if (show === 'learned') toLearned();
                  }}
                >
                  <LearnedHere show={show === 'learned'} />
                </View>
              </>
            )}

            {weeks.length > 0 && (
              <>
                <Text style={styles.section}>Earlier weeks</Text>
                <View style={styles.list}>
                  {weeks.slice(0, allWeeks ? undefined : WEEKS).map((r, i) => (
                    <Row
                      key={r.start}
                      first={i === 0}
                      title={weekLabel(r.start, r.end)}
                      sub={`${countOf(r.puzzles, 'puzzle')} · ${countOf(r.words.length, 'new word')}`}
                      onPress={() => router.push(`/recap?week=${r.start}`)}
                    />
                  ))}
                </View>
                {!allWeeks && weeks.length > WEEKS && (
                  <Button small variant="ghost" label="Show all weeks" onPress={() => setAllWeeks(true)} />
                )}
              </>
            )}

            {solved.length > 0 && (
              <>
                <Section title="Recent solves" note={`${completions.length} in all`} />
                <View style={styles.list}>
                  {solved.slice(0, solves).map((c, i) => {
                    const puzzle = getPuzzle(c.puzzleId);
                    return (
                      <Row
                        key={c.puzzleId}
                        first={i === 0}
                        title={puzzle.name}
                        sub={
                          <>
                            <Difficulty of={puzzle} /> · {dayOf(c.days?.at(-1) ?? c.completedAt.slice(0, 10))}
                          </>
                        }
                        end={fmtClock(c.durationSeconds)}
                        onPress={() => openPuzzle(c.puzzleId)}
                      />
                    );
                  })}
                </View>
                {solved.length > solves && (
                  <Button small variant="ghost" label="Show more" onPress={() => setSolves(solves + 10)} />
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
    </ScreenBackground>
  );
}

const dayOf = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

function Section({ title, note }: { title: string; note: string }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.section}>{title}</Text>
      <Text style={styles.note}>{note}</Text>
    </View>
  );
}

function Row({ title, sub, end, first, onPress }: {
  title: string;
  sub: React.ReactNode;
  end?: string;
  first: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, !first && styles.ruled, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
    >
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
      {end && <Text style={styles.end}>{end}</Text>}
      <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { fontFamily: fonts.display, fontSize: 17, color: colors.text, marginTop: 14, marginBottom: 10 },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 10 },
  note: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted },
  list: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, paddingHorizontal: 14, paddingVertical: 10 },
  ruled: { borderTopWidth: 1, borderTopColor: colors.border },
  title: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.text },
  sub: { fontFamily: fonts.body, fontSize: 14, color: colors.textMuted, marginTop: 1 },
  end: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.mint, fontVariant: ['tabular-nums'] },
});
