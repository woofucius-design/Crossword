import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { TierBadge } from '@/components/TierBadge';
import { useApp } from '@/stores/AppStore';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/**
 * Under a word in the results whose clue was an SAT word too: BRUSQUE, for CURT. It
 * doesn't count, or a puzzle's words would no longer match its yellow clues, and
 * crossings may have given the answer without it. But it is right there to learn.
 */
export function ClueWord({ word, definition }: { word: string; definition: string }) {
  const [open, setOpen] = useState(false);
  const { collectedWords, lookedAt } = useApp();
  const mine = collectedWords.find((w) => w.word === word);
  const name = word[0] + word.slice(1).toLowerCase();
  return (
    <View style={open && styles.open}>
      <Pressable
        onPress={() => {
          setOpen(!open);
          // Its meaning was just on screen, so a quiz on it should wait.
          if (!open && mine) lookedAt(word);
        }}
        hitSlop={8}
        style={styles.row}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <Text style={styles.say}>
          Its clue, <Text style={styles.word}>{name}</Text>, is a vocab word too
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color={colors.textMuted} />
      </Pressable>
      {open && (
        <>
          <Text style={styles.definition}>{definition}</Text>
          {mine ? (
            <View style={{ alignSelf: 'flex-start' }}><TierBadge tier={mine.mastery} /></View>
          ) : (
            <Text style={styles.note}>Not in your collection yet</Text>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
  say: { flexShrink: 1, fontFamily: fonts.body, fontSize: 13, color: colors.textMuted },
  word: { fontFamily: fonts.bodyExtra, color: colors.yellow },
  open: {
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingBottom: 11,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  definition: { fontFamily: fonts.serif, fontSize: 14, lineHeight: 20, color: colors.text },
  note: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted },
});
