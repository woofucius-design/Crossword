import React, { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenBackground } from '@/components/ScreenBackground';
import { colors, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { addDays, daysBetween } from '@/data/corpus';
import {
  currentPuzzleDate,
  getPuzzle,
  puzzleDateRange,
  puzzleTitle,
  satCount,
} from '@/data/puzzles';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { useGamesInProgress } from '@/hooks/useGamesInProgress';
import { useApp } from '@/stores/AppStore';

const label = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

export default function PuzzlesScreen() {
  const openPuzzle = useOpenPuzzle();
  const { completions } = useApp();
  const insets = useSafeAreaInsets();
  const started = useGamesInProgress();

  const newest = currentPuzzleDate();
  // Every puzzle published so far, newest first. Dates only: each row unpacks
  // its own puzzle, and the list renders rows as they scroll into view.
  const dates = useMemo(() => {
    const { first } = puzzleDateRange();
    return Array.from({ length: daysBetween(first, newest) + 1 }, (_, i) =>
      addDays(newest, -i),
    );
  }, [newest]);
  const done = useMemo(() => new Set(completions.map((c) => c.puzzleDate)), [completions]);

  const renderItem = ({ item: date, index }: { item: string; index: number }) => {
    const today = index === 0;
    const puzzle = getPuzzle(date);
    const solved = done.has(date);
    const status = solved ? '✓ Solved' : started.has(date) ? 'Resume →' : 'Play →';
    return (
            <Pressable
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
              onPress={() => openPuzzle(date)}
            >
              <View
                style={[
                  styles.numberBox,
                  { backgroundColor: today ? colors.yellow : colors.card },
                ]}
              >
                <Text
                  style={[
                    styles.numberText,
                    { color: today ? '#3A2A00' : colors.textMuted },
                  ]}
                >
                  #{puzzle.number}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.cardTitleRow}>
                  <Text style={styles.cardTitle}>{puzzleTitle(puzzle)}</Text>
                  {today && (
                    <View style={styles.todayBadge}>
                      <Text style={styles.todayText}>TODAY</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.cardMeta}>
                  {label(date)} · {satCount(puzzle)} SAT words · {puzzle.size.cols}×{puzzle.size.rows}
                </Text>
              </View>
              <Text
                style={[
                  styles.status,
                  { color: solved ? colors.mint : started.has(date) ? colors.yellow : colors.textMuted },
                ]}
              >
                {status}
              </Text>
            </Pressable>
    );
  };

  return (
    <ScreenBackground floatingWords={false}>
      <FlatList
        data={dates}
        keyExtractor={(d) => d}
        renderItem={renderItem}
        initialNumToRender={12}
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingHorizontal: spacing.screen,
          paddingBottom: 28,
        }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            <Text style={styles.title}>Puzzle Archive</Text>
            <Text style={styles.subtitle}>
              {completions.length} of {dates.length} solved. All free, all offline.
            </Text>
          </>
        }
      />
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.text,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: colors.textMuted,
    marginTop: 2,
    marginBottom: 16,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginBottom: 8,
  },
  numberBox: {
    width: 46,
    height: 46,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberText: {
    fontFamily: fonts.display,
    fontSize: 13,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardTitle: {
    fontFamily: fonts.bodyExtra,
    fontSize: 13.5,
    color: colors.text,
  },
  todayBadge: {
    backgroundColor: 'rgba(52,211,153,0.16)',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  todayText: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: colors.mint,
    letterSpacing: 0.5,
  },
  cardMeta: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  status: {
    fontFamily: fonts.bodyExtra,
    fontSize: 12.5,
  },
});
