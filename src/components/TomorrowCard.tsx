import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, radius, shadows, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { localISODate, untilTomorrow } from '@/data/dates';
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
  // Their lengths are a tease; the words themselves would be answers.
  const theme = next?.words.filter((w) => w.isMarquee && (w.isSATVocab || next.theme)).slice(0, 4) ?? [];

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
          <View style={styles.chips}>
            {theme.map((w) => (
              <View key={w.id} style={styles.chip} accessibilityLabel={`Hidden, ${w.length} letters`}>
                <Text style={styles.chipText}>{'•'.repeat(w.length)}</Text>
              </View>
            ))}
          </View>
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
      <Pressable
        onPress={() => openPuzzle(dailyId())}
        hitSlop={8}
        style={styles.again}
        accessibilityRole="button"
      >
        <Text style={styles.againText}>Look back at today's puzzle</Text>
      </Pressable>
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
  sum: { fontFamily: fonts.bodyBold, fontSize: 14.5, lineHeight: 20, color: colors.text, marginTop: 4 },
  tomorrow: {
    marginTop: 14,
    padding: 14,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: 'rgba(255,229,102,0.3)',
    backgroundColor: 'rgba(255,229,102,0.06)',
  },
  head: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { fontFamily: fonts.bodyExtra, fontSize: 12, letterSpacing: 0.8, color: colors.yellow },
  clock: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.yellow },
  name: { fontFamily: fonts.display, fontSize: 22, color: colors.text, marginTop: 4 },
  meta: { fontFamily: fonts.body, fontSize: 13.5, color: 'rgba(255,255,255,0.75)', marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,229,102,0.35)',
  },
  chipText: { fontFamily: fonts.display, fontSize: 14, letterSpacing: 1, color: colors.yellow },
  toMaster: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.masteryMasteredLight,
    marginTop: 11,
  },
  promise: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.text, marginTop: 11 },
  again: { alignSelf: 'center', minHeight: 32, justifyContent: 'flex-end', marginTop: 6 },
  againText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted },
});
