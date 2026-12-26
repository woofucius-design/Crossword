import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FitWord } from '@/components/FitWord';
import { colors, masteryColor, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import type { CollectedWord } from '@/types/models';
import { LevelMeter } from './LevelMeter';
import { RarityLabel } from './RarityLabel';
import { TierBadge } from './TierBadge';

interface WordCardProps {
  word: CollectedWord;
  onPress: (word: CollectedWord) => void;
}

export function WordCard({ word, onPress }: WordCardProps) {
  const tint = masteryColor[word.mastery];

  return (
    <Pressable
      onPress={() => onPress(word)}
      style={({ pressed }) => [
        styles.card,
        {
          borderColor:
            word.mastery === 'mastered' ? 'rgba(168,85,247,0.35)' : colors.border,
        },
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={[styles.accent, { backgroundColor: tint }]} />

      <View style={styles.cardTop}>
        <TierBadge tier={word.mastery} />
        <RarityLabel word={word.word} />
      </View>

      <FitWord word={word.word} style={styles.word} />
      <Text style={styles.definition} numberOfLines={2}>
        {word.definition}
      </Text>

      <View style={{ marginTop: 10 }}>
        <LevelMeter tier={word.mastery} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: 12,
    paddingLeft: 14,
    overflow: 'hidden',
  },
  accent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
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
  definition: {
    fontFamily: fonts.serif,
    fontSize: 12.5,
    color: colors.textMuted,
    marginTop: 3,
    lineHeight: 15,
    minHeight: 30,
  },
});
