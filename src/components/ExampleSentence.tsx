import React from 'react';
import { StyleSheet, Text, type TextStyle } from 'react-native';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { wordInContext } from '@/data/puzzles';
import { sentenceKnown } from '@/data/retention';
import type { CollectedWord } from '@/types/models';

/** The word in use, once a quiz has no more need of the sentence. */
export function ExampleSentence({ word, style }: { word: CollectedWord; style?: TextStyle }) {
  const sentence = sentenceKnown(word) ? wordInContext(word.word)?.[0] : undefined;
  if (!sentence) return null;
  const [before, after] = sentence.split('_');
  return (
    <Text style={[styles.sentence, style]}>
      “{before}
      <Text style={styles.word}>{word.word.toLowerCase()}</Text>
      {after}”
    </Text>
  );
}

const styles = StyleSheet.create({
  sentence: { fontFamily: fonts.serifItalic, fontSize: 15, lineHeight: 22, color: 'rgba(255,255,255,0.75)' },
  word: { fontFamily: fonts.bodyExtra, color: colors.yellow },
});
