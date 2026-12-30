import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CardPress } from '@/components/CardPress';
import { Button } from '@/components/Button';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { fmtWait } from '@/data/dates';
import { nWords, QUIZ_WAIT, quizNext, quizReady } from '@/data/retention';
import { standing } from '@/game/yours';
import { useApp } from '@/stores/AppStore';

export interface QuizClock {
  ready: number;
  /** Words a quiz could ask right now. */
  /** When there are none: how long until there are, and how many are coming. */
  wait?: { left: string; soon: boolean; words: number };
}

/** Kept current while on screen, so the count appears as the clock runs out. */
export function useQuizClock(): QuizClock {
  const { collectedWords } = useApp();
  const [, tick] = useState(0);
  const now = Date.now();
  const ready = collectedWords.filter((w) => quizReady(w, now)).length;
  const next = ready > 0 ? undefined : quizNext(collectedWords, now);
  const ticking = !!next && next.at - now < 3_600_000;
  // Longer than the usual rest means waiting for tomorrow.
  const soon = !!next && next.at - now <= QUIZ_WAIT * 60_000;
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), ticking ? 1000 : 20_000);
    return () => clearInterval(id);
  }, [ticking]);
  return { ready, wait: next && { left: fmtWait(next.at - now), soon, words: next.words } };
}

/** How many words are ready to quiz, or a clock until some are. */
export function QuizCard({ onQuiz, onBuild, earlier }: { onQuiz: () => void; onBuild?: () => void; earlier?: boolean }) {
  const { ready, wait } = useQuizClock();
  const master = useToMaster();
  if (ready > 0) {
    return (
      <CardPress onPress={onQuiz} style={styles.card}>
        <Ionicons name="school" size={22} color={colors.masteryMasteredLight} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>
            {nWords(ready)}{earlier ? ' from earlier' : ''} ready to quiz
          </Text>
          <Text style={styles.sub}>{ready === 1 ? 'See if it stuck.' : 'See which ones stuck.'}</Text>
        </View>
        <Button small variant="secondary" label="Quiz" onPress={onQuiz} />
      </CardPress>
    );
  }
  if (master > 0 && onBuild) return <MasterCard words={master} onBuild={onBuild} />;
  if (!wait) return null;
  return (
    <View style={styles.card} accessible>
      <Ionicons name="time-outline" size={26} color={colors.masteryNew} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>Next quiz in {wait.left}</Text>
        <Text style={styles.sub}>{nWords(wait.words)} resting, to see what really sticks</Text>
      </View>
    </View>
  );
}

/** Strong words a puzzle could master now, if one can be built. */
export function useToMaster(): number {
  const { collectedWords, completions } = useApp();
  const { can, ready } = standing(collectedWords, completions);
  return can ? ready : 0;
}

/** The last step: a puzzle, for words the quiz has done all it can with. */
export function MasterCard({ words, onBuild }: { words: number; onBuild: () => void }) {
  return (
    <CardPress onPress={onBuild} style={styles.card}>
      <Ionicons name="grid" size={22} color={colors.masteryMasteredLight} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{nWords(words)} ready to master</Text>
        <Text style={styles.sub}>Get {words === 1 ? 'it' : 'them'} in a puzzle built for you.</Text>
      </View>
      <Button small variant="secondary" label="Build" onPress={onBuild} />
    </CardPress>
  );
}

/** The same clock, large, for a Quiz tab with nothing to ask. */
export function QuizWait({ wait }: { wait: NonNullable<QuizClock['wait']> }) {
  return (
    <View style={styles.big} accessible>
      <Ionicons name="time-outline" size={34} color={colors.masteryNew} />
      <Text style={styles.clock}>{wait.left}</Text>
      <Text style={styles.title}>
        until your next {wait.words === 1 ? 'word is' : 'words are'} ready
      </Text>
      <Text style={[styles.sub, { textAlign: 'center' }]}>
        {wait.soon
          ? `${nWords(wait.words)} resting. A break after a puzzle or a quiz means you're remembering a word, not repeating it.`
          : `${nWords(wait.words)} resting overnight, to see what really stuck.`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  title: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.text, fontVariant: ['tabular-nums'] },
  sub: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.textMuted, marginTop: 2 },
  big: { alignItems: 'center', gap: 6, paddingVertical: 28, paddingHorizontal: 20 },
  clock: { fontFamily: fonts.display, fontSize: 44, color: colors.text, fontVariant: ['tabular-nums'] },
});
