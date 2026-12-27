import React from 'react';
import { StyleSheet, Text, type TextStyle } from 'react-native';
import { relativesOf } from '@/data/puzzles';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/** The words that come with this one: know RESILIENT, and you know RESILIENCE. */
export function Relatives({ word, style }: { word: string; style?: TextStyle }) {
  const family = relativesOf(word).slice(0, 3);
  if (family.length === 0) return null;
  return (
    <Text style={[styles.text, style]}>
      Same family: <Text style={styles.words}>{family.join(', ').toLowerCase()}</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  words: { fontFamily: fonts.bodyExtra, color: colors.text },
});
