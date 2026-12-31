import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { CardPress } from '@/components/CardPress';
import { Difficulty } from '@/components/Difficulty';
import { sizeLabel } from '@/data/puzzles';
import type { Underway } from '@/data/savedGames';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/** More than this is a list, and the Puzzles tab has that. */
const SHOWN = 3;

/** Puzzles left part way, the last one played first. */
export function KeepGoing({ games, primary = false }: { games: Underway[]; primary?: boolean }) {
  const openPuzzle = useOpenPuzzle();
  if (games.length === 0) return null;
  const more = games.length - SHOWN;
  return (
    <View style={styles.card}>
      <Text style={styles.overline}>IN PROGRESS</Text>
      {games.slice(0, SHOWN).map(({ puzzle, filled }, i) => {
        const pct = Math.round(filled * 100);
        return (
          <CardPress
            key={puzzle.id}
            onPress={() => openPuzzle(puzzle.id)}
            style={[styles.row, i > 0 && styles.ruled]}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{puzzle.name}</Text>
              <Text style={styles.body}>
                {puzzle.kind !== 'built' && <><Difficulty of={puzzle} /> · </>}{sizeLabel(puzzle)} · {pct}% filled
              </Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${pct}%` }]} />
              </View>
            </View>
            <Button
              small
              icon="play"
              variant={primary && i === 0 ? 'primary' : 'secondary'}
              label="Resume"
              accessibilityLabel={`Resume ${puzzle.name}`}
              onPress={() => openPuzzle(puzzle.id)}
            />
          </CardPress>
        );
      })}
      {more > 0 && <Text style={styles.more}>{more} more in Puzzles</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 14,
    paddingTop: 13,
    paddingBottom: 4,
    marginBottom: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.goldLine,
    backgroundColor: colors.surface,
  },
  overline: { fontFamily: fonts.bodyExtra, fontSize: 11, letterSpacing: 0.9, color: colors.yellow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  ruled: { borderTopWidth: 1, borderTopColor: colors.border },
  title: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.textSoft, marginTop: 1 },
  track: { height: 5, borderRadius: 3, backgroundColor: colors.track, marginTop: 8, overflow: 'hidden' },
  fill: { height: 5, borderRadius: 3, backgroundColor: colors.yellow },
  more: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted, paddingBottom: 10 },
});
