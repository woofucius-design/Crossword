import React from 'react';
import { Text } from 'react-native';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import type { Puzzle } from '@/types/models';

const TINT: Record<Puzzle['difficulty'], string> = {
  Easy: colors.mint,
  Medium: colors.yellow,
  Hard: colors.orange,
  Expert: colors.masteryMasteredLight,
};

/** A puzzle's difficulty, for use inside a line of text. */
export function Difficulty({ of }: { of: Pick<Puzzle, 'difficulty'> }) {
  return (
    <Text style={{ fontFamily: fonts.bodyExtra, color: TINT[of.difficulty] }}>{of.difficulty}</Text>
  );
}
