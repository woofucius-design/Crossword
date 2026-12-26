import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, masteryColor, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { fmtWait } from '@/data/dates';
import { quizNext, quizReady, stage, type Stage } from '@/data/retention';
import { useApp } from '@/stores/AppStore';

const MIX = { label: 'Mix', says: 'A mix of every step', color: colors.yellow as string };
const STEPS: { label: string; says: string; color: string }[] = [
  { label: 'Meaning', says: 'pick the meaning', color: masteryColor.familiar },
  { label: 'Sentence', says: 'complete a sentence', color: masteryColor.strong },
  { label: 'Recall', says: 'recall the word to master it', color: colors.masteryMasteredLight },
];

/**
 * What to be quizzed on: a mix, or only one step on the way to mastering a word.
 * Always in view, so the way there is too. Each shows how many words are ready,
 * or how long until one is. In a mix, a line marks the step of this question.
 * The steps are named for what they ask; mastery is where they lead, so it stands
 * at the end with the words that got there.
 */
export function QuizPath({
  only,
  current,
  onPick,
}: {
  only?: Stage;
  current?: Stage;
  onPick: (s?: Stage) => void;
}) {
  const { collectedWords } = useApp();
  // The smallest phones have just enough room for every label.
  const tight = useWindowDimensions().width < 360;
  const [, tick] = useState(0);
  const now = Date.now();
  const steps = [MIX, ...STEPS].map((step, i) => {
    const words = i === 0 ? collectedWords : collectedWords.filter((w) => stage(w) === i - 1);
    const ready = words.filter((w) => quizReady(w, now)).length;
    const next = ready > 0 ? undefined : quizNext(words, now);
    return { ...step, ready, wait: next && next.at - now };
  });
  const mastered = collectedWords.filter((w) => w.mastery === 'mastered').length;
  // By the second only while a clock is showing them.
  const ticking = steps.some((s) => s.wait !== undefined && s.wait < 3_600_000);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), ticking ? 1000 : 20_000);
    return () => clearInterval(id);
  }, [ticking]);

  return (
    <View style={[styles.row, tight && { gap: 0 }]} accessibilityRole="radiogroup">
      {steps.map((step, i) => {
        const pick = i === 0 ? undefined : ((i - 1) as Stage);
        const chosen = only === pick;
        const here = !chosen && only === undefined && current === pick;
        const status = step.wait === undefined ? `${step.ready} ready` : `in ${fmtWait(step.wait).replace(/h .*/, 'h')}`;
        return (
          <React.Fragment key={step.label}>
            {i === 1 && <View style={styles.divider} />}
            {i > 1 && <Ionicons name="chevron-forward" size={tight ? 9 : 12} color={colors.textDim} />}
            <Pressable
              onPress={() => onPick(pick)}
              disabled={chosen || step.ready === 0}
              style={({ pressed }) => [
                styles.step,
                chosen && { borderColor: step.color, backgroundColor: 'rgba(255,255,255,0.07)' },
                pressed && { opacity: 0.7 },
              ]}
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen, disabled: step.ready === 0 }}
              accessibilityLabel={`${i === 0 ? '' : `Step ${i}: `}${step.says}. ${step.wait === undefined ? status : `Next one ${status}`}`}
            >
              <Text style={[styles.label, tight && { fontSize: 12 }, (chosen || step.ready > 0) && { color: step.color }]} numberOfLines={1}>
                {step.label}
              </Text>
              <Text style={[styles.count, tight && { fontSize: 11 }]} numberOfLines={1}>{status}</Text>
              <View style={[styles.line, here && { backgroundColor: step.color }]} />
            </Pressable>
          </React.Fragment>
        );
      })}
      <Ionicons name="chevron-forward" size={tight ? 9 : 12} color={colors.textDim} />
      <View style={styles.goal} accessible accessibilityLabel={`${mastered} mastered`}>
        <Text style={styles.goalMark}>◆</Text>
        <Text style={styles.goalCount}>{mastered}</Text>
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
  goal: { minWidth: 26, alignItems: 'center', justifyContent: 'center' },
  goalMark: { fontSize: 14, lineHeight: 18, color: masteryColor.mastered },
  goalCount: { fontFamily: fonts.bodyExtra, fontSize: 12, color: colors.masteryMasteredLight, marginTop: 1, marginBottom: 5 },
  divider: { width: 1, height: 26, marginHorizontal: 3, backgroundColor: colors.border },
  line: { width: 22, height: 2.5, borderRadius: 2, marginTop: 3 },
  label: { fontFamily: fonts.bodyExtra, fontSize: 13, color: colors.textMuted },
  count: { fontFamily: fonts.body, fontSize: 11.5, color: colors.textMuted, marginTop: 1, fontVariant: ['tabular-nums'] },
});
