import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { FitWord } from '@/components/FitWord';
import { colors, masteryColor, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { TIER_NAME, TIERS } from '@/data/retention';
import type { CollectedWord, MasteryTier } from '@/types/models';
import { LevelMeter } from './LevelMeter';
import { RarityLabel } from './RarityLabel';
import { TierBadge } from './TierBadge';

interface WordCardProps {
  word: CollectedWord;
  onPress: (word: CollectedWord) => void;
  /** After a quiz: whether they got it. */
  right?: boolean;
  /** And the level it had before that. */
  was?: MasteryTier;
}

export function WordCard({ word, onPress, right, was }: WordCardProps) {
  const now = TIER_NAME[word.mastery];
  const down = was !== undefined && TIERS.indexOf(word.mastery) < TIERS.indexOf(was);
  return (
    <Pressable
      onPress={() => onPress(word)}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.card,
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={styles.cardTop}>
        <TierBadge tier={word.mastery} />
        {right === undefined ? (
          <RarityLabel word={word.word} />
        ) : (
          <Ionicons
            name={right ? 'checkmark-circle' : 'close-circle'}
            size={19}
            color={right ? colors.mint : colors.orange}
            accessibilityLabel={right ? 'Correct' : 'Missed'}
          />
        )}
      </View>

      <FitWord word={word.word} style={styles.word} />
      <Text style={styles.definition} numberOfLines={2}>
        {word.definition}
      </Text>

      <View style={{ marginTop: 10 }}>
        <LevelMeter tier={word.mastery} />
      </View>
      {/* Where it got to, and from where: that is what a quiz was for. */}
      {was !== undefined && (
        <Text
          style={[styles.moved, was !== word.mastery && { color: down ? colors.orange : word.mastery === 'mastered' ? colors.masteryMasteredLight : masteryColor[word.mastery] }]}
          accessibilityLabel={was === word.mastery ? `Still ${now}` : `From ${TIER_NAME[was]} to ${now}`}
        >
          {was === word.mastery ? `Still ${now}` : `${TIER_NAME[was]} → ${now}`}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    overflow: 'hidden',
  },
  cardTop: {
    flexDirection: 'row',
    // On the smallest phones the rarity takes a line of its own.
    flexWrap: 'wrap',
    columnGap: 6,
    rowGap: 4,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  word: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 17,
    marginTop: 8,
    letterSpacing: 0.4,
  },
  moved: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted, marginTop: 7 },
  definition: {
    fontFamily: fonts.serif,
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 3,
    lineHeight: 17,
    minHeight: 34,
  },
});
