import React from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';
import { closeTo, freshLikes } from '@/data/puzzles';
import { TIERS } from '@/data/retention';
import { useApp } from '@/stores/AppStore';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import type { CollectedWord } from '@/types/models';

/** "Like: mourn, regret". Everyday words only: another hard one beside a new one gets mixed up with it.
 *  `under` is the meaning it goes under, whose own words it doesn't say again. */
export function LikeWords({ word, under, style }: { word: string; under: string; style?: TextStyle }) {
  const like = freshLikes(word, under);
  if (like.length === 0) return null;
  return (
    <Text style={[styles.text, style]}>
      Like: <Text style={styles.words}>{like.join(', ')}</Text>
    </Text>
  );
}

const known = (w?: CollectedWord): w is CollectedWord => !!w && TIERS.indexOf(w.mastery) >= TIERS.indexOf('familiar');
const MOST = 2;

/**
 * Other words of theirs that are close to this one, each with what sets the two apart. Only once
 * they know both: two like words learned together are taken for each other, while two they know
 * are worth telling apart. A tap opens the other.
 */
export function CloseWords({ word, onOpen, style }: { word: string; onOpen: (word: CollectedWord) => void; style?: TextStyle }) {
  const { collectedWords } = useApp();
  const mine = (w: string) => collectedWords.find((c) => c.word === w);
  if (!known(mine(word))) return null;
  const close = closeTo(word).flatMap(({ word: w, note }) => {
    const other = mine(w);
    return known(other) ? [{ other, note }] : [];
  });
  return (
    <View>
      {close.slice(0, MOST).map(({ other, note }) => (
        <Text key={other.word} style={[styles.text, style]}>
          You also know{' '}
          <Text
            style={[styles.words, styles.link]}
            onPress={() => onOpen(other)}
            accessibilityRole="link"
            accessibilityHint="Opens this word"
          >
            {other.word.toLowerCase()}
          </Text>
          . {note}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  words: { fontFamily: fonts.bodyExtra, color: colors.text },
  link: { color: colors.yellow, textDecorationLine: 'underline' },
});
