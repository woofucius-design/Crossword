import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, masteryColor, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { PACK_AT } from '@/data/packs';
import { getPuzzle, nextBonus, packs, sizeLabel } from '@/data/puzzles';
import { masterLater, toMaster } from '@/data/retention';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { useApp } from '@/stores/AppStore';

/**
 * Bonus packs: the next puzzle of an open one, or how close the next is.
 * More puzzles are what a keen player wants, and learning words is what gets
 * them. `quiet` is for the results of a puzzle, which have their own buttons:
 * there an open pack is news, so it can be dismissed until another opens.
 * `viaPuzzles` puts the list of puzzles behind the one opened: coming back to
 * the end of an old quiz, a whole puzzle later, is jarring.
 */
export function PackCard({ quiet = false, viaPuzzles = false }: { quiet?: boolean; viaPuzzles?: boolean }) {
  const router = useRouter();
  const openPuzzle = useOpenPuzzle();
  const { packs: open, solvedIds, settings, updateSettings } = useApp();

  const next = nextBonus(solvedIds, open);
  if (next) {
    if (quiet && settings.packSeen >= open) return null;
    // A pack just opened is the news, even with an earlier one unfinished.
    const newest = open - 1;
    const pack =
      quiet && !packs()[newest].some((id) => solvedIds.has(id))
        ? newest
        : packs().findIndex((ids) => ids.includes(next));
    const ids = packs()[pack];
    const solved = ids.filter((id) => solvedIds.has(id)).length;
    const puzzle = getPuzzle(next);
    return (
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>
              {solved === 0 ? `Pack ${pack + 1} is open!` : `Pack ${pack + 1}`}
            </Text>
            <Text style={styles.body}>
              {solved === 0
                ? `You earned ${ids.length} new puzzles.`
                : `Next: Puzzle ${puzzle.number}, ${sizeLabel(puzzle)}`}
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
            <Go
              icon="play"
              label={solved === 0 ? 'Play' : 'Next'}
              onPress={() => {
                if (viaPuzzles) router.navigate('/(tabs)/puzzles');
                openPuzzle(next);
              }}
            />
          )}
        </View>
        <View style={styles.pips} accessibilityLabel={`${solved} of ${ids.length} solved`}>
          {ids.map((id) => (
            <View key={id} style={[styles.pip, solvedIds.has(id) && styles.pipDone]} />
          ))}
        </View>
      </View>
    );
  }

  return <PackGoal quiet={quiet} />;
}

/** How close the next pack is, and the way to get there. */
export function PackGoal({ quiet = false }: { quiet?: boolean }) {
  const router = useRouter();
  const { packs: open, collectedWords } = useApp();
  const goal = PACK_AT[open];
  if (goal === undefined) return null;
  const mastered = collectedWords.filter((w) => w.mastery === 'mastered').length;
  const left = goal - mastered;
  const ready = toMaster(collectedWords);
  const waiting = masterLater(collectedWords);
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>
            {mastered} of {goal} words mastered
          </Text>
          <Text style={styles.body}>
            Master {left} more to open Pack {open + 1}, with {packs()[open].length} new puzzles.
            {ready > 0
              ? ` ${ready} ${ready === 1 ? 'word is' : 'words are'} ready to try now.`
              : waiting > 0
              ? ` ${waiting} ${waiting === 1 ? 'word is' : 'words are'} ready to try after a night's sleep.`
              : ''}
          </Text>
        </View>
        {!quiet && collectedWords.length > 0 && (
          <Go
            label="Quiz"
            onPress={() => router.navigate({ pathname: '/(tabs)/review', params: { mode: 'quiz' } })}
          />
        )}
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.min(100, (mastered / goal) * 100)}%` }]} />
      </View>
    </View>
  );
}

function Go({
  icon,
  label,
  onPress,
}: {
  icon?: 'play';
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.go, pressed && { opacity: 0.8 }]}
      accessibilityRole="button"
    >
      {icon && <Ionicons name={icon} size={16} color="#fff" />}
      <Text style={styles.goText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    gap: 12,
    marginBottom: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: 'rgba(168,85,247,0.4)',
    backgroundColor: 'rgba(168,85,247,0.1)',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  body: {
    fontFamily: fonts.body,
    fontSize: 13.5,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 2,
  },
  go: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.button,
    backgroundColor: '#8B3FD9',
  },
  close: { alignSelf: 'flex-start' },
  goText: { fontFamily: fonts.bodyExtra, fontSize: 14, color: '#fff' },
  pips: { flexDirection: 'row', gap: 4 },
  pip: { flex: 1, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.12)' },
  pipDone: { backgroundColor: masteryColor.mastered },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.12)' },
  fill: { height: 6, borderRadius: 3, backgroundColor: masteryColor.mastered },
});
