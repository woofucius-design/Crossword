import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, masteryColor, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { fmtWait } from '@/data/dates';
import { quizNext, quizReady, stage, type Stage } from '@/data/retention';
import { useApp } from '@/stores/AppStore';

const STEPS: { label: string; says: string; color: string }[] = [
  { label: 'Meaning', says: 'pick the meaning', color: masteryColor.familiar },
  { label: 'Sentence', says: 'complete a sentence', color: masteryColor.strong },
  { label: '◆ Master', says: 'name the word to master it', color: colors.masteryMasteredLight },
];

/**
 * The way to master a word, always in view: the three questions it goes through,
 * how many words are ready for each, or how long until one is, and which step this
 * is. Tapping a step starts a quiz with those words.
 */
export function QuizPath({
  current,
  onPick,
}: {
  current?: Stage;
  onPick: (s: Stage) => void;
}) {
  const { collectedWords } = useApp();
  const [, tick] = useState(0);
  const now = Date.now();
  const steps = STEPS.map((step, i) => {
    const words = collectedWords.filter((w) => stage(w) === i);
    const ready = words.filter((w) => quizReady(w, now)).length;
    const next = ready > 0 ? undefined : quizNext(words, now);
    return { ...step, ready, wait: next && next.at - now };
  });
  // By the second only while a clock is showing them.
  const ticking = steps.some((s) => s.wait !== undefined && s.wait < 3_600_000);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), ticking ? 1000 : 20_000);
    return () => clearInterval(id);
  }, [ticking]);

  return (
    <View style={styles.row}>
      {steps.map((step, i) => {
        const on = current === i;
        const status = step.wait === undefined ? `${step.ready} ready` : `in ${fmtWait(step.wait)}`;
        return (
          <React.Fragment key={step.label}>
            {i > 0 && <Ionicons name="chevron-forward" size={14} color={colors.textDim} />}
            <Pressable
              onPress={() => onPick(i as Stage)}
              disabled={step.ready === 0}
              style={({ pressed }) => [
                styles.step,
                on && { borderColor: step.color, backgroundColor: 'rgba(255,255,255,0.06)' },
                pressed && { opacity: 0.7 },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: step.ready === 0 }}
              accessibilityLabel={`Step ${i + 1}: ${step.says}. ${step.wait === undefined ? status : `Next one ${status}`}`}
            >
              <Text style={[styles.label, (on || step.ready > 0) && { color: step.color }]} numberOfLines={1}>
                {step.label}
              </Text>
              <Text style={styles.count}>{status}</Text>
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
  count: { fontFamily: fonts.body, fontSize: 12, color: colors.textMuted, marginTop: 1, fontVariant: ['tabular-nums'] },
});
