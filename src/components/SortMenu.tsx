import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { THEN, WORD_SORTS, type WordSort } from '@/data/wordSort';

/** Shows how the list is sorted. Tapping it opens the other ways in place. */
export function SortMenu({ value, then, onChange }: {
  value: WordSort;
  /** The order where words tie: the one before this. */
  then?: WordSort;
  onChange: (s: WordSort) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => setOpen(!open)}
        hitSlop={6}
        style={({ pressed }) => [styles.button, pressed && { opacity: 0.8 }]}
        accessibilityRole="button"
        accessibilityLabel={`Sorted by ${WORD_SORTS[value]}. Change`}
        aria-expanded={open}
      >
        <Ionicons name="swap-vertical" size={15} color={colors.yellow} />
        <Text style={styles.buttonText}>
          {WORD_SORTS[value]}
          {then && value !== 'az' && <Text style={styles.then}>, then {THEN[then]}</Text>}
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={colors.textMuted} />
      </Pressable>
      {open && (
        <View style={styles.menu} accessibilityRole="radiogroup">
          {(Object.keys(WORD_SORTS) as WordSort[]).map((s) => {
            const on = s === value;
            return (
              <Pressable
                key={s}
                onPress={() => {
                  onChange(s);
                  setOpen(false);
                }}
                style={({ pressed }) => [styles.option, pressed && styles.pressed]}
                accessibilityRole="radio"
                aria-checked={on}
              >
                <Text style={[styles.optionText, on && { color: colors.yellow }]}>{WORD_SORTS[s]}</Text>
                {on && <Ionicons name="checkmark" size={17} color={colors.yellow} />}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 12, alignItems: 'flex-start' },
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 },
  buttonText: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.text },
  then: { fontFamily: fonts.body, color: colors.textMuted },
  menu: {
    alignSelf: 'stretch',
    marginTop: 4,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  option: {
    minHeight: 44,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pressed: { backgroundColor: 'rgba(255,255,255,0.06)' },
  optionText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.text },
});
