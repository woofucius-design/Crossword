import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { MARK, rarityOf, type Rarity } from '@/data/rarity';

/** Shades, not hues: the colours on a word say how well it is known. */
const TINT: Record<Rarity, string> = {
  Common: colors.textMuted,
  Uncommon: colors.textSoft,
  Rare: colors.text,
  Arcane: colors.text,
};

/** With `about`, it also says what the rarest name means, in the same breath and type. */
export function RarityLabel({ word, size = 11.5, about }: { word: string; size?: number; about?: boolean }) {
  const rarity = rarityOf(word);
  if (!rarity) return null;
  const name = MARK[rarity] ? `${MARK[rarity]} ${rarity}` : rarity;
  return (
    <Text
      style={[styles.text, { fontSize: size, color: TINT[rarity] }, MARK[rarity] && styles.rare]}
      numberOfLines={1}
      accessibilityLabel={`${rarity} word`}
    >
      {about && rarity === 'Arcane' ? `${name}, beyond the SAT` : name}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.bodyBold },
  rare: { fontFamily: fonts.bodyExtra },
});
