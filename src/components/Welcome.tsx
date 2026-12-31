import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { CardPress } from '@/components/CardPress';
import { MiniGrid } from '@/components/MiniGrid';
import { dailyId, getPuzzle, satCount, starterIds } from '@/data/puzzles';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { colors, radius, shadows } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/**
 * Home for someone who has never solved one here: a single thing to do, small enough to
 * finish. A daily beside it looks like the main event, and is a hard place to begin, so for
 * now it is only a way past for those who know what they are doing.
 */
export function Welcome({ started, onLogin }: { started: boolean; /** Where there are accounts. */ onLogin?: () => void }) {
  const openPuzzle = useOpenPuzzle();
  const [first] = starterIds();
  const puzzle = getPuzzle(first);
  return (
    <>
      <Text style={styles.title}>Learn big words from small crosswords.</Text>
      <Text style={styles.pitch}>Every SAT word you solve is yours to keep.</Text>
      <CardPress style={[styles.card, shadows.card]} onPress={() => openPuzzle(first)}>
        <MiniGrid solution={puzzle.solution} size={112} />
        <Text style={styles.cardTitle}>Your first puzzle</Text>
        <Text style={styles.meta}>A 7×7 mini · about 3 minutes · {satCount(puzzle)} SAT words</Text>
        <Button icon="play" label={started ? 'Keep going' : 'Start'} onPress={() => openPuzzle(first)} style={styles.button} />
        <Text style={styles.ease}>Never done a crossword? This is the place to start, and there's a hint whenever you want one.</Text>
      </CardPress>
      <Text style={styles.other}>
        Done plenty of these?{' '}
        <Text style={styles.link} accessibilityRole="link" onPress={() => openPuzzle(dailyId())}>
          Go to today's puzzle
        </Text>
      </Text>
      {/* On a new device an old player looks like a new one. */}
      {onLogin && (
        <Text style={styles.other}>
          Already playing?{' '}
          <Text style={styles.link} accessibilityRole="link" onPress={onLogin}>
            Log in
          </Text>{' '}
          to get your words back.
        </Text>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.display, fontSize: 27, lineHeight: 33, color: colors.text, marginTop: 10 },
  pitch: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.textSoft, marginTop: 8, marginBottom: 18 },
  card: {
    alignItems: 'center',
    padding: 20,
    marginBottom: 18,
    borderRadius: radius.cardLarge,
    borderWidth: 1,
    borderColor: colors.purpleLine,
    backgroundColor: colors.purpleFill,
  },
  cardTitle: { fontFamily: fonts.display, fontSize: 22, color: colors.text, marginTop: 16 },
  meta: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textSoft, marginTop: 4, textAlign: 'center' },
  button: { alignSelf: 'stretch', marginTop: 16 },
  ease: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textMuted, marginTop: 14, textAlign: 'center' },
  other: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.textSoft, textAlign: 'center', marginBottom: 12 },
  link: { fontFamily: fonts.bodyExtra, color: colors.yellow, textDecorationLine: 'underline' },
});
