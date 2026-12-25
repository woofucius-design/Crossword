import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { rippleLight } from '@/theme/platform';
import { Difficulty } from '@/components/Difficulty';
import { getPuzzle, nextStarter, satCount, sizeLabel, starterIds } from '@/data/puzzles';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { useApp } from '@/stores/AppStore';

/**
 * The way into the starter pack from Home. For someone who has never solved
 * anything it is the front door; after that it shrinks to a progress row,
 * and it goes away once the pack is finished.
 */
export function StarterCard() {
  const openPuzzle = useOpenPuzzle();
  const { solvedIds, completions } = useApp();
  const id = nextStarter(solvedIds);
  if (!id) return null;

  const puzzle = getPuzzle(id);
  const ids = starterIds();
  const solved = ids.filter((x) => solvedIds.has(x)).length;
  const newcomer = completions.length === 0;

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
      android_ripple={rippleLight()}
      onPress={() => openPuzzle(id)}
      accessibilityRole="button"
    >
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
        <View style={styles.go}>
          <Ionicons name="play" size={16} color="#06281B" />
          <Text style={styles.goText}>{newcomer ? 'Play' : 'Next'}</Text>
        </View>
      </View>
      <View style={styles.pips} accessibilityLabel={`${solved} of ${ids.length} solved`}>
        {ids.map((x) => (
          <View key={x} style={[styles.pip, solvedIds.has(x) && styles.pipDone]} />
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(52,211,153,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.35)',
    borderRadius: radius.card,
    padding: 14,
    gap: 12,
    marginBottom: 12,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  body: { fontFamily: fonts.body, fontSize: 13.5, color: 'rgba(255,255,255,0.75)', marginTop: 2 },
  go: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.button,
    backgroundColor: colors.mint,
  },
  goText: { fontFamily: fonts.bodyExtra, fontSize: 14, color: '#06281B' },
  pips: { flexDirection: 'row', gap: 4 },
  pip: { flex: 1, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.12)' },
  pipDone: { backgroundColor: colors.mint },
});
