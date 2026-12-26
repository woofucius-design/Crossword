import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { masteryColor } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { TIER_NAME } from '@/data/retention';
import type { MasteryTier } from '@/types/models';

/** How well a word is known, in the same words and colours everywhere. */
export function TierBadge({ tier }: { tier: MasteryTier }) {
  const tint = masteryColor[tier];
  return (
    <View style={[styles.badge, { backgroundColor: tint + '22' }]}>
      <Text style={[styles.text, { color: tint }]}>{TIER_NAME[tier].toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  text: { fontFamily: fonts.bodyExtra, fontSize: 11, letterSpacing: 0.5 },
});
