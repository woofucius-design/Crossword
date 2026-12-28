import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { CardPress } from '@/components/CardPress';
import { Button } from '@/components/Button';
import { Difficulty } from '@/components/Difficulty';
import { getPuzzle, nextStarter, satCount, sizeLabel, starterIds } from '@/data/puzzles';
import { useGamesInProgress } from '@/hooks/useGamesInProgress';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { useApp } from '@/stores/AppStore';

/**
 * The way into the starter pack from Home. For someone who has never solved
 * anything it is the front door; after that it shrinks to a progress row,
 * and it goes away once the pack is finished.
 */
export function StarterCard({ primary = false }: { primary?: boolean }) {
  const openPuzzle = useOpenPuzzle();
  const { solvedIds, completions } = useApp();
  const id = nextStarter(solvedIds);
  const started = useGamesInProgress().has(id ?? '');
  if (!id) return null;

  const puzzle = getPuzzle(id);
  const ids = starterIds();
  const solved = ids.filter((x) => solvedIds.has(x)).length;
  const newcomer = completions.length === 0;

  return (
    <CardPress style={styles.card} onPress={() => openPuzzle(id)}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{newcomer ? 'New here? Start small.' : 'Starter pack'}</Text>
          <Text style={styles.body}>
            {newcomer
              ? `A 3-minute mini with ${satCount(puzzle)} SAT words to collect.`
              : `Next: ${puzzle.name}, ${sizeLabel(puzzle)}, `}
            {!newcomer && <Difficulty of={puzzle} />}
          </Text>
        </View>
        <Button
          small
          icon="play"
          variant={primary ? 'primary' : 'secondary'}
          label={started ? 'Resume' : newcomer ? 'Play' : 'Next'}
          onPress={() => openPuzzle(id)}
        />
      </View>
      <View style={styles.pips} accessibilityLabel={`${solved} of ${ids.length} solved`}>
        {ids.map((x) => (
          <View key={x} style={[styles.pip, solvedIds.has(x) && styles.pipDone]} />
        ))}
      </View>
    </CardPress>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.purpleFill,
    borderWidth: 1,
    borderColor: colors.purpleLine,
    borderRadius: radius.card,
    padding: 14,
    gap: 12,
    marginBottom: 12,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  body: { fontFamily: fonts.body, fontSize: 14, color: colors.textSoft, marginTop: 2 },
  pips: { flexDirection: 'row', gap: 4 },
  pip: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.track },
  pipDone: { backgroundColor: colors.masteryMastered },
});
