import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuizClock } from '@/components/QuizStatus';
import { isBuilt } from '@/data/built';
import { standing, TO_UNLOCK } from '@/game/yours';
import { useGamesUnderway } from '@/hooks/useGamesInProgress';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { useApp } from '@/stores/AppStore';
import { colors, masteryColor, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/** The two things that move words up, side by side on Home and in their order: a quiz takes
 *  them to Strong, and a puzzle of their own masters them. Each goes straight to it. */
export function MasteryTiles() {
  const { collectedWords, completions } = useApp();
  const router = useRouter();
  const openPuzzle = useOpenPuzzle();
  const clock = useQuizClock();
  const [left] = useGamesUnderway().filter((g) => isBuilt(g.puzzle.id));
  const { strong, ready, open, can } = standing(collectedWords, completions);
  if (collectedWords.length === 0) return null;
  /** Their words in the one they have begun. How full its grid is says nothing of what it is for. */
  const inIt = left ? left.puzzle.words.filter((w) => w.isSATVocab).length : 0;
  const review = (mode: string) => router.navigate({ pathname: '/(tabs)/review', params: { mode } });
  const isStrong = <Text style={[styles.level, { color: masteryColor.strong }]}>Strong</Text>;
  const isMastered = <Text style={[styles.level, { color: colors.masteryMasteredLight }]}>Mastered</Text>;
  return (
    <View style={styles.row}>
      <Tile
        title="Quiz"
        count={clock.ready > 0 ? String(clock.ready) : undefined}
        color={masteryColor.strong}
        onPress={() => review(clock.ready > 0 ? 'quiz' : 'steps')}
      >
        {clock.ready > 0 ? <>on the way to {isStrong}</> : clock.wait ? `${clock.wait.words} resting, ready in ${clock.wait.left}` : 'New words come from puzzles'}
      </Tile>
      <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
      <Tile
        title="Puzzle"
        count={left ? String(inIt) : !open ? `${strong}/${TO_UNLOCK}` : can && ready > 0 ? String(ready) : undefined}
        color={colors.masteryMasteredLight}
        onPress={() => (left ? openPuzzle(left.puzzle.id) : review(can ? 'go' : 'steps'))}
      >
        {left ? (
          <>on the way to {isMastered}. Keep going</>
        ) : !open ? (
          <>{isStrong} words open a puzzle that gets them to {isMastered}</>
        ) : can ? (
          <>on the way to {isMastered}</>
        ) : (
          <>Rest today, {isMastered} from tomorrow</>
        )}
      </Tile>
    </View>
  );
}

function Tile({ title, count, color, onPress, children }: {
  title: string; count?: string; color: string; onPress: () => void; children: React.ReactNode;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.tile, pressed && { opacity: 0.85 }]}>
      <View style={styles.top}>
        <Text style={styles.title}>{title}</Text>
        {count && <Text style={[styles.count, { color }]}>{count}</Text>}
      </View>
      <Text style={styles.says}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 12 },
  tile: {
    flex: 1, alignSelf: 'stretch', minHeight: 84, paddingHorizontal: 13, paddingVertical: 11,
    borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  title: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  count: { fontFamily: fonts.display, fontSize: 20, fontVariant: ['tabular-nums'] },
  says: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.textSoft, marginTop: 3, fontVariant: ['tabular-nums'] },
  level: { fontFamily: fonts.bodyExtra },
});
