import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { rarityOf, type Rarity } from '@/data/rarity';

/** Shades, not hues: the colours on a word say how well it is known. */
const TINT: Record<Rarity, string> = {
  Common: colors.textMuted,
  Uncommon: 'rgba(255,255,255,0.8)',
  Rare: colors.text,
  Arcane: colors.text,
};

/** The two worth a mark. */
const MARK: Partial<Record<Rarity, string>> = { Rare: '✦', Arcane: '❖' };

export function RarityLabel({ word, size = 11.5 }: { word: string; size?: number }) {
  const rarity = rarityOf(word);
  if (!rarity) return null;
  return (
    <Text
      style={[styles.text, { fontSize: size, color: TINT[rarity] }, MARK[rarity] && styles.rare]}
      numberOfLines={1}
      accessibilityLabel={`${rarity} word`}
    >
      {MARK[rarity] ? `${MARK[rarity]} ${rarity}` : rarity}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.bodyBold },
  rare: { fontFamily: fonts.bodyExtra },
});
