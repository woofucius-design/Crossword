import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { fmtWait } from '@/data/dates';
import { nWords, QUIZ_WAIT, quizNext, quizReady } from '@/data/retention';
import { useApp } from '@/stores/AppStore';

export interface QuizClock {
  /** Words a quiz could ask right now. */
  ready: number;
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
export function QuizCard({ onQuiz, earlier }: { onQuiz: () => void; earlier?: boolean }) {
  const { ready, wait } = useQuizClock();
  if (ready > 0) {
    return (
      <Pressable
        onPress={onQuiz}
        style={({ pressed }) => [styles.card, styles.ready, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
      >
        <View style={styles.count}>
          <Text style={styles.countText}>{ready}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>
            {ready === 1 ? 'word' : 'words'}{earlier ? ' from earlier' : ''} ready to quiz
          </Text>
          <Text style={styles.sub}>{ready === 1 ? 'See if it stuck' : 'See which ones stuck'}</Text>
        </View>
        <Text style={styles.go}>Quiz me</Text>
      </Pressable>
    );
  }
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
          : `${nWords(wait.words)} already Strong. Recall them after a night's sleep and they're mastered.`}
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
    marginTop: 14,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  ready: { borderColor: 'rgba(96,165,250,0.4)', backgroundColor: 'rgba(96,165,250,0.12)' },
  count: {
    minWidth: 38,
    height: 38,
    paddingHorizontal: 8,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.masteryNew,
  },
  countText: { fontFamily: fonts.display, fontSize: 18, color: '#0B1B33' },
  title: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.text, fontVariant: ['tabular-nums'] },
  sub: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: colors.textMuted, marginTop: 2 },
  go: { fontFamily: fonts.bodyExtra, fontSize: 14.5, color: colors.yellow },
  big: { alignItems: 'center', gap: 6, paddingVertical: 28, paddingHorizontal: 20 },
  clock: { fontFamily: fonts.display, fontSize: 44, color: colors.text, fontVariant: ['tabular-nums'] },
});
