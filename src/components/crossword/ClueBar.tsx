import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import type { PuzzleWord } from '@/types/models';

interface ClueBarProps {
  word: PuzzleWord;
  expert?: boolean;
  /** Second clue, once the player has asked for it. */
  extraClue?: string;
  onTurn: () => void;
  onStep: (by: 1 | -1) => void;
}

/** The current clue. Arrows walk the clue list; tapping the clue turns. */
export function ClueBar({ word, expert, extraClue, onTurn, onStep }: ClueBarProps) {
  const vocab = word.isSATVocab;
  const clue = (expert && word.expertClue) || word.clue;
  // Experts work out for themselves that an answer is more than one word.
  const parts = word.phrase?.split(' ').length ?? 1;
  const size = parts > 1 && !expert ? `${word.length}, ${parts} words` : `${word.length}`;
  return (
    <View style={styles.bar}>
      <StepButton icon="chevron-back" label="Previous clue" onPress={() => onStep(-1)} />
      <Pressable
        style={styles.clueWrap}
        onPress={onTurn}
        accessibilityRole="button"
        accessibilityLabel={`${word.number} ${word.direction}. ${clue}. ${word.length} letters${parts > 1 && !expert ? `, ${parts} words` : ''}.`}
        accessibilityHint="Switches between across and down"
      >
        <View style={styles.metaRow}>
          <Text style={[styles.meta, vocab && { color: colors.yellow }]}>
            {word.number} {word.direction.toUpperCase()}
          </Text>
          {vocab && <Text style={styles.vocabTag}>★ SAT WORD</Text>}
        </View>
        <Text style={styles.clue} numberOfLines={3}>
          {clue} <Text style={styles.count}>({size})</Text>
        </Text>
        {extraClue && <Text style={styles.extra}>Also: {extraClue}</Text>}
      </Pressable>
      <StepButton icon="chevron-forward" label="Next clue" onPress={() => onStep(1)} />
    </View>
  );
}

function StepButton({
  icon,
  label,
  onPress,
}: {
  icon: 'chevron-back' | 'chevron-forward';
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.step, pressed && { opacity: 0.6 }]}
    >
      <Ionicons name={icon} size={22} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 64,
  },
  step: { width: 44, alignItems: 'center', justifyContent: 'center' },
  clueWrap: { flex: 1, justifyContent: 'center', paddingVertical: 8 },
  metaRow: { flexDirection: 'row', gap: 8, marginBottom: 1 },
  meta: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 0.6,
  },
  vocabTag: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: colors.yellow,
    letterSpacing: 0.4,
  },
  clue: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.text,
    lineHeight: 20,
  },
  count: { fontFamily: fonts.body, color: colors.textMuted },
  extra: {
    fontFamily: fonts.serifItalic,
    fontSize: 13,
    lineHeight: 18,
    color: colors.yellow,
    marginTop: 2,
  },
});
