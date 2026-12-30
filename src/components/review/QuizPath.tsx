import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, masteryColor, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { fmtWait } from '@/data/dates';
import { masterReady, quizNext, quizReady, sleptAt, stage, type Stage } from '@/data/retention';
import { useApp } from '@/stores/AppStore';

const STEPS: { label: string; says: string; color: string }[] = [
  { label: 'Meaning', says: 'pick what it means in a sentence', color: masteryColor.familiar },
  { label: 'Blank', says: 'fill in a blank with it', color: masteryColor.strong },
  { label: 'Puzzle', says: 'get it in a puzzle to master it', color: colors.masteryMasteredLight },
];

/**
 * The way to master a word, always in view: the steps it goes through, how
 * many words are ready for each, or how long until one is, and the words that
 * have made it. The current question's step is lit. Nothing here is a choice:
 * a quiz is always a mix.
 */
export function QuizPath({ current }: { current?: Stage }) {
  const { collectedWords } = useApp();
  // The smallest phones have just enough room for every label.
  const tight = useWindowDimensions().width < 360;
  const [, tick] = useState(0);
  const now = Date.now();
  const steps = STEPS.map((step, i) => {
    const words = collectedWords.filter((w) => stage(w) === i);
    // The last step is no question here, so it has a clock of its own.
    const last = i === 2;
    const ready = words.filter((w) => (last ? masterReady(w, now) : quizReady(w, now))).length;
    const at = ready > 0 || words.length === 0 ? undefined : last ? Math.min(...words.map(sleptAt)) : quizNext(words, now)?.at;
    return { ...step, ready, wait: at && at - now };
  });
  const mastered = collectedWords.filter((w) => w.mastery === 'mastered').length;
  // By the second only while a clock is showing them.
  const ticking = steps.some((s) => s.wait !== undefined && s.wait < 3_600_000);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), ticking ? 1000 : 20_000);
    return () => clearInterval(id);
  }, [ticking]);

  const arrow = <Ionicons name="chevron-forward" size={tight ? 10 : 13} color={colors.textDim} />;
  return (
    <View style={styles.row}>
      {steps.map((step, i) => {
        const on = current === i;
        const status = step.wait === undefined ? `${step.ready} ready` : `in ${fmtWait(step.wait).replace(/h .*/, 'h')}`;
        return (
          <React.Fragment key={step.label}>
            {i > 0 && arrow}
            <View
              style={[styles.step, on && { borderColor: step.color, backgroundColor: 'rgba(255,255,255,0.07)' }]}
              accessible
              accessibilityLabel={`Step ${i + 1}: ${step.says}. ${step.wait === undefined ? status : `Next one ${status}`}${on ? '. This question' : ''}`}
            >
              <Text style={[styles.label, tight && { fontSize: 13 }, (on || step.ready > 0) && { color: step.color }]} numberOfLines={1}>
                {step.label}
              </Text>
              <Text style={styles.count} numberOfLines={1}>{status}</Text>
            </View>
          </React.Fragment>
        );
      })}
      {arrow}
      <View style={styles.step} accessible accessibilityLabel={`${mastered} mastered`}>
        <Text style={[styles.label, tight && { fontSize: 13 }, { color: colors.masteryMasteredLight }]} numberOfLines={1}>
          Mastered
        </Text>
        <Text style={[styles.count, styles.total]}>{mastered}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 2, marginBottom: 14 },
  step: {
    // As wide as its words, then an equal share of what is left.
    flexGrow: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  total: { fontFamily: fonts.bodyExtra, color: colors.masteryMasteredLight },
  label: { fontFamily: fonts.bodyExtra, fontSize: 13, color: colors.textMuted },
  count: { fontFamily: fonts.body, fontSize: 11, color: colors.textMuted, marginTop: 1, fontVariant: ['tabular-nums'] },
});
