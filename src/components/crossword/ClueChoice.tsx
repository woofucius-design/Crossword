import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/**
 * Which clues to solve with. Offered only before the first letter: an Expert
 * solve is one that never saw the standard clues.
 */
export function ClueChoice({
  expert,
  onChange,
}: {
  expert: boolean;
  onChange: (expert: boolean) => void;
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row} accessibilityRole="radiogroup">
        {[false, true].map((value) => {
          const on = value === expert;
          return (
            <Pressable
              key={String(value)}
              onPress={() => onChange(value)}
              style={[styles.option, on && (value ? styles.expertOn : styles.on)]}
              accessibilityRole="radio"
              aria-checked={on}
            >
              <Text style={[styles.label, on && { color: value ? '#fff' : colors.text }]}>
                {value ? 'Expert clues' : 'Standard clues'}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.note}>
        {expert
          ? // Elsewhere clues give the word count. Leaving it out unannounced misleads.
            'Same answers, trickier clues. They won\'t say when an answer is more than one word.'
          : 'Want a challenge? Expert has the same answers with trickier clues.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 7, marginTop: 10 },
  row: {
    flexDirection: 'row',
    padding: 3,
    gap: 3,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  option: {
    flex: 1,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.button - 3,
  },
  on: { backgroundColor: colors.card },
  expertOn: { backgroundColor: '#8B3FD9' },
  label: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.textMuted },
  note: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
  },
});
