import React from 'react';
import { StyleSheet, Text, type TextStyle } from 'react-native';
import { hookFor, relativesOf } from '@/data/puzzles';
import { useApp } from '@/stores/AppStore';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import type { CollectedWord } from '@/types/models';

/**
 * What to hang a word on: an everyday word it shares an origin with, and the taught
 * ones that come with it. Know RESILIENT, and you know RESILIENCE. A collected one
 * opens when tapped; the rest are only named, as something to come across.
 */
export function Relatives({
  word,
  style,
  familyOnly,
  onOpen,
}: {
  word: string;
  style?: TextStyle;
  /** Without the everyday word, where there is no room for it. */
  familyOnly?: boolean;
  onOpen?: (word: CollectedWord) => void;
}) {
  const { collectedWords } = useApp();
  const hook = familyOnly ? undefined : hookFor(word);
  const have = (w: string) => collectedWords.find((c) => c.word === w);
  const all = relativesOf(word);
  const family = [...all.filter(have), ...all.filter((w) => !have(w))].slice(0, 3);
  return (
    <>
      {hook && (
        <Text style={[styles.text, style]}>
          Think of <Text style={styles.words}>{hook[0]}</Text>: {hook[1]}.
        </Text>
      )}
      {family.length > 0 && (
        <Text style={[styles.text, style]}>
          Same family:{' '}
          {family.map((w, i) => {
            const mine = onOpen && have(w);
            return (
              <React.Fragment key={w}>
                {i > 0 && ', '}
                {mine ? (
                  <Text
                    style={[styles.words, styles.link]}
                    onPress={() => onOpen(mine)}
                    accessibilityRole="link"
                    accessibilityHint="Opens this word"
                  >
                    {w.toLowerCase()}
                  </Text>
                ) : (
                  <Text style={styles.words}>{w.toLowerCase()}</Text>
                )}
              </React.Fragment>
            );
          })}
        </Text>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  words: { fontFamily: fonts.bodyExtra, color: colors.text },
  link: { color: colors.yellow, textDecorationLine: 'underline' },
});
