import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, masteryColor, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import type { Stage } from '@/data/retention';

const STEPS: { label: string; says: string; color: string }[] = [
  { label: 'Meaning', says: 'pick the meaning', color: masteryColor.familiar },
  { label: 'Sentence', says: 'complete a sentence', color: masteryColor.strong },
  { label: '◆ Master', says: 'name the word to master it', color: colors.masteryMasteredLight },
];

/**
 * The way to master a word, always in view: the three questions it goes through,
 * how many words are ready for each, and which one this is. Tapping a step
 * starts a quiz with those words.
 */
export function QuizPath({
  ready,
  current,
  onPick,
}: {
  ready: [number, number, number];
  current?: Stage;
  onPick: (s: Stage) => void;
}) {
  return (
    <View style={styles.row}>
      {STEPS.map((step, i) => {
        const on = current === i;
        return (
          <React.Fragment key={step.label}>
            {i > 0 && <Ionicons name="chevron-forward" size={14} color={colors.textDim} />}
            <Pressable
              onPress={() => onPick(i as Stage)}
              disabled={ready[i] === 0}
              style={({ pressed }) => [
                styles.step,
                on && { borderColor: step.color, backgroundColor: 'rgba(255,255,255,0.06)' },
                pressed && { opacity: 0.7 },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: ready[i] === 0 }}
              accessibilityLabel={`Step ${i + 1}: ${step.says}. ${ready[i]} ready`}
            >
              <Text style={[styles.label, (on || ready[i] > 0) && { color: step.color }]} numberOfLines={1}>
                {step.label}
              </Text>
              <Text style={styles.count}>{ready[i]} ready</Text>
            </Pressable>
          </React.Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 14 },
  step: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  label: { fontFamily: fonts.bodyExtra, fontSize: 13.5, color: colors.textMuted },
  count: { fontFamily: fonts.body, fontSize: 12, color: colors.textMuted, marginTop: 1 },
});
