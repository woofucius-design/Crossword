import React from 'react';
import { StyleSheet, Text, type TextStyle } from 'react-native';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { wordInContext, wordInUse } from '@/data/puzzles';
import { sentenceKnown } from '@/data/retention';
import type { CollectedWord } from '@/types/models';

/** The word in use, in a sentence no quiz has any more need of. */
export const exampleOf = (w: CollectedWord): string | undefined =>
  sentenceKnown(w) ? wordInContext(w.word)?.[0] : w.mastery === 'familiar' ? wordInUse(w.word)?.[0] : undefined;

export function ExampleSentence({ word, style }: { word: CollectedWord; style?: TextStyle }) {
  const sentence = exampleOf(word);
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
  sentence: { fontFamily: fonts.serifItalic, fontSize: 15, lineHeight: 22, color: colors.textSoft },
  word: { fontFamily: fonts.bodyExtra, color: colors.yellow },
});
