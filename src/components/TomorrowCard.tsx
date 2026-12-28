import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, radius, shadows, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { localISODate, untilTomorrow } from '@/data/dates';
import { Button } from '@/components/Button';
import { Difficulty } from '@/components/Difficulty';
import { dailyId, satCount, sizeLabel, tomorrowsPuzzle } from '@/data/puzzles';
import { masterLater, nWords } from '@/data/retention';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { useApp } from '@/stores/AppStore';

/**
 * Takes the daily's place once it is solved. The day should end on what it
 * added up to and what comes next, not on an offer to do the same thing again.
 */
export function TomorrowCard() {
  const openPuzzle = useOpenPuzzle();
  const { completions, collectedWords, streak } = useApp();
  const [left, setLeft] = useState(() => untilTomorrow());
  useEffect(() => {
    const id = setInterval(() => setLeft(untilTomorrow()), 30_000);
    return () => clearInterval(id);
  }, []);

  const today = localISODate();
  const solved = completions.filter((c) => c.days?.includes(today)).length;
  const met = collectedWords.filter((w) => localISODate(new Date(w.collectedAt)) === today).length;
  const words = nWords(met).replace('word', 'new word');
  // The heading is about one puzzle, so numbers for more have to say so.
  const sum =
    solved > 1
      ? `In all today, you solved ${solved} puzzles${met > 0 ? ` and met ${words}` : ''}.`
      : met > 0 && solved === 1
      ? `It gave you ${words}.`
      : undefined;
  const toMaster = masterLater(collectedWords);
  const next = tomorrowsPuzzle();

  return (
    <LinearGradient
      colors={['#1B3A5B', '#16293D']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.card, shadows.card]}
    >
      <Text style={styles.done}>✓ Today's puzzle is done</Text>
      {sum && <Text style={styles.sum}>{sum}</Text>}

      {next && (
        <View style={styles.tomorrow}>
          <View style={styles.head}>
            <Text style={styles.label}>TOMORROW</Text>
            <Text style={styles.clock}>in {left}</Text>
          </View>
          <Text style={styles.name}>{next.name}</Text>
          <Text style={styles.meta}>
            <Difficulty of={next} /> · {sizeLabel(next)} · {satCount(next)} SAT words
          </Text>
          {toMaster > 0 && (
            <Text style={styles.toMaster}>
              ◆ {toMaster} {toMaster === 1 ? 'word' : 'words'} ready to master
            </Text>
          )}
          <Text style={styles.promise}>
            Come back for {/^(8|11$|18$|8\d)/.test(String(streak.count + 1)) ? 'an' : 'a'}{' '}
            {streak.count + 1}-day streak.
          </Text>
        </View>
      )}
      <Button
        small
        variant="ghost"
        label="Look back at today's puzzle"
        onPress={() => openPuzzle(dailyId())}
        style={{ marginTop: 6 }}
      />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    marginBottom: spacing.sectionGap,
    borderRadius: radius.cardLarge,
    borderWidth: 1,
    borderColor: colors.border,
  },
  done: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.mint },
  sum: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 20, color: colors.text, marginTop: 4 },
  tomorrow: {
    marginTop: 14,
    padding: 14,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.goldLine,
    backgroundColor: colors.goldFill,
  },
  head: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { fontFamily: fonts.bodyExtra, fontSize: 13, letterSpacing: 0.8, color: colors.yellow },
  clock: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.yellow },
  name: { fontFamily: fonts.display, fontSize: 22, color: colors.text, marginTop: 4 },
  meta: { fontFamily: fonts.body, fontSize: 14, color: colors.textSoft, marginTop: 2 },
  toMaster: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.masteryMasteredLight,
    marginTop: 11,
  },
  promise: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.text, marginTop: 11 },
});
