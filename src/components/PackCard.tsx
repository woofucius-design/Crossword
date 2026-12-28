import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button } from '@/components/Button';
import { CardPress } from '@/components/CardPress';
import { Difficulty } from '@/components/Difficulty';
import { colors, masteryColor, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { packGoal, packProgress } from '@/data/packs';
import { getPuzzle, nextBonus, packs, sizeLabel } from '@/data/puzzles';
import { masterLater, toMaster } from '@/data/retention';
import { useGamesInProgress } from '@/hooks/useGamesInProgress';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { useApp } from '@/stores/AppStore';

/**
 * Packs earned by mastering words: the next puzzle of an open one, and always how
 * close the next is. More puzzles are what a keen player wants, and learning words
 * is what gets them. `quiet` is for the results of a puzzle, which have their own
 * buttons: there an open pack is news, so it can be dismissed until another opens.
 * `viaPuzzles` puts the list of puzzles behind the one opened: coming back to
 * the end of an old quiz, a whole puzzle later, is jarring.
 */
export function PackCard({
  quiet = false,
  viaPuzzles = false,
  primary = false,
  hasQuiz = true,
}: {
  quiet?: boolean;
  viaPuzzles?: boolean;
  /** Whether playing on is the main thing to do here. */
  primary?: boolean;
  hasQuiz?: boolean;
}) {
  const router = useRouter();
  const openPuzzle = useOpenPuzzle();
  const { packs: open, solvedIds, settings, updateSettings } = useApp();

  const next = nextBonus(solvedIds, open);
  const started = useGamesInProgress();
  // A pack just opened is the news, even with an earlier one unfinished. One already
  // begun isn't: the button above leads there.
  const newest = open - 1;
  const news = open > settings.packSeen && !packs()[newest]?.some((id) => solvedIds.has(id));
  if (!next || (quiet && !news)) return <PackGoal quiet={quiet || !hasQuiz} />;

  const pack = quiet ? newest : packs().findIndex((ids) => ids.includes(next));
  const ids = packs()[pack];
  const solved = ids.filter((id) => solvedIds.has(id)).length;
  const puzzle = getPuzzle(next);
  const play = () => {
    if (viaPuzzles) router.navigate('/(tabs)/puzzles');
    openPuzzle(next);
  };
  const inside = (
    <>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>
            {solved === 0 ? `Pack ${pack + 1} is open!` : `Pack ${pack + 1}`}
          </Text>
          <Text style={styles.body}>
            {solved === 0 ? (
              `You earned ${ids.length} new puzzles.`
            ) : (
              <>
                Next: Puzzle {puzzle.number}, {sizeLabel(puzzle)}, <Difficulty of={puzzle} />
              </>
            )}
          </Text>
        </View>
        {quiet ? (
          <Pressable
            onPress={() => updateSettings({ packSeen: open })}
            hitSlop={12}
            style={styles.close}
            accessibilityRole="button"
            accessibilityLabel={`Dismiss Pack ${pack + 1}`}
          >
            <Ionicons name="close" size={20} color={colors.textMuted} />
          </Pressable>
        ) : (
          <Button
            small
            icon="play"
            variant={primary ? 'primary' : 'secondary'}
            label={started.has(next) ? 'Resume' : solved === 0 ? 'Play' : 'Next'}
            onPress={play}
          />
        )}
      </View>
      <View style={styles.pips} accessibilityLabel={`${solved} of ${ids.length} solved`}>
        {ids.map((id) => (
          <View key={id} style={[styles.pip, solvedIds.has(id) && styles.pipDone]} />
        ))}
      </View>
      {!quiet && <NextPack />}
    </>
  );
  // Said after a solve, it is news with a way to close it, not a way in.
  if (quiet) return <View style={styles.card}>{inside}</View>;
  return <CardPress onPress={play} style={styles.card}>{inside}</CardPress>;
}

/** One line under an open pack: the one after it is already on its way. */
function NextPack() {
  const { packs: open, collectedWords } = useApp();
  if (open >= packs().length) return null;
  const mastered = collectedWords.filter((w) => w.mastery === 'mastered').length;
  const left = packGoal(open) - mastered;
  return (
    <View style={styles.after}>
      <View style={styles.afterRow}>
        <Text style={styles.afterText}>
          Pack {open + 1} in <Text style={styles.afterCount}>{left}</Text> more {left === 1 ? 'word' : 'words'}
        </Text>
        <Text style={styles.afterText}>
          {mastered} of {packGoal(open)} mastered
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${packProgress(mastered, open) * 100}%` }]} />
      </View>
    </View>
  );
}

/** How close the next pack is, and the way to get there. */
export function PackGoal({ quiet = false }: { quiet?: boolean }) {
  const router = useRouter();
  const { packs: open, collectedWords } = useApp();
  if (open >= packs().length) return null;
  const goal = packGoal(open);
  const mastered = collectedWords.filter((w) => w.mastery === 'mastered').length;
  const left = goal - mastered;
  const ready = toMaster(collectedWords);
  const waiting = masterLater(collectedWords);
  return (
    <View style={styles.card} accessible={quiet}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>
            Pack {open + 1} in <Text style={{ color: colors.masteryMasteredLight }}>{left}</Text> more{' '}
            {left === 1 ? 'word' : 'words'}
          </Text>
          <Text style={styles.body}>
            Master {goal} words for {packs()[open].length} new puzzles.
            {ready > 0
              ? ` ${ready} ${ready === 1 ? 'is' : 'are'} ready to try now.`
              : waiting > 0
              ? ` ${waiting} ${waiting === 1 ? 'is' : 'are'} ready to try after a night's sleep.`
              : ''}
          </Text>
        </View>
        {!quiet && collectedWords.length > 0 && (
          <Button
            small
            variant="secondary"
            label="Quiz"
            onPress={() => router.navigate({ pathname: '/(tabs)/review', params: { mode: 'quiz' } })}
          />
        )}
      </View>
      <View>
        <View style={[styles.track, styles.thick]}>
          <View style={[styles.fill, styles.thick, { width: `${packProgress(mastered, open) * 100}%` }]} />
        </View>
        <View style={styles.ends}>
          <Text style={styles.end}>{mastered} mastered</Text>
          <Text style={styles.end}>{goal}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    gap: 12,
    marginBottom: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.purpleLine,
    backgroundColor: colors.purpleFill,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  body: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 19,
    color: colors.textSoft,
    marginTop: 2,
  },
  close: { alignSelf: 'flex-start' },
  pips: { flexDirection: 'row', gap: 4 },
  pip: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.track },
  pipDone: { backgroundColor: masteryColor.mastered },
  after: { gap: 7, paddingTop: 11, borderTopWidth: 1, borderTopColor: colors.track },
  afterRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 10 },
  afterText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted },
  afterCount: { fontFamily: fonts.bodyExtra, color: colors.masteryMasteredLight },
  track: { height: 6, borderRadius: 5, backgroundColor: colors.track },
  fill: { height: 6, borderRadius: 5, backgroundColor: masteryColor.mastered },
  thick: { height: 10 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 5 },
  end: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted },
});
