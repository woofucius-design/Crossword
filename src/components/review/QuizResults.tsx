import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { TierBadge } from '@/components/TierBadge';
import { nWords, TIER_NAME, TIERS } from '@/data/retention';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import type { CollectedWord, MasteryTier } from '@/types/models';

/** A word as the quiz left it, and the level it had before. */
export interface Asked { word: CollectedWord; was: MasteryTier; right: boolean }

/** What a quiz did to each word, from its old level to its new one. */
export function QuizResults({ asked, onPress }: { asked: Asked[]; onPress: (word: CollectedWord) => void }) {
  const up = (a: Asked) => TIERS.indexOf(a.word.mastery) > TIERS.indexOf(a.was);
  const missed = asked.filter((a) => !a.right);
  const moved = asked.filter((a) => a.right && up(a));
  const same = asked.filter((a) => a.right && !up(a));
  return (
    <View style={{ alignSelf: 'stretch', gap: 20, marginTop: 24 }}>
      <Group icon="arrow-up-circle" color={colors.mint} title={`${nWords(moved.length)} moved up`} list={moved} onPress={onPress} />
      <Group icon="close-circle" color={colors.orange} title={`${nWords(missed.length)} missed`} list={missed} onPress={onPress} />
      <Group icon="checkmark-circle" color={colors.mint} title={`${nWords(same.length)} right, same level`} list={same} onPress={onPress} />
    </View>
  );
}

function Group({ icon, color, title, list, onPress }: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
  title: string;
  list: Asked[];
  onPress: (word: CollectedWord) => void;
}) {
  if (list.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      <View style={styles.head}>
        <Ionicons name={icon} size={20} color={color} />
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
      </View>
      {list.map(({ word, was }) => (
        <Pressable
          key={word.word}
          onPress={() => onPress(word)}
          accessibilityRole="button"
          accessibilityLabel={`${word.word}. ${was === word.mastery ? `Still ${TIER_NAME[was]}` : `From ${TIER_NAME[was]} to ${TIER_NAME[word.mastery]}`}. ${word.definition}`}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}
        >
          <View style={styles.top}>
            <Text style={styles.word}>{word.word}</Text>
            <View style={styles.levels}>
              {was !== word.mastery && (
                <>
                  <View style={{ opacity: 0.75 }}><TierBadge tier={was} /></View>
                  <Ionicons name="arrow-forward" size={15} color={colors.textMuted} />
                </>
              )}
              <TierBadge tier={word.mastery} />
            </View>
          </View>
          <Text style={styles.definition} numberOfLines={2}>{word.definition}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  row: { padding: 12, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  // A long word takes a line of its own, with its levels under it.
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 10, rowGap: 6 },
  word: { fontFamily: fonts.display, fontSize: 17, color: colors.text, letterSpacing: 0.4 },
  levels: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  definition: { fontFamily: fonts.serif, fontSize: 14, lineHeight: 19, color: colors.textMuted, marginTop: 5 },
});
