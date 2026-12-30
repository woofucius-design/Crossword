import React, { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button } from '@/components/Button';
import type { QuizClock } from '@/components/QuizStatus';
import { nWords } from '@/data/retention';
import { LEAST, TO_UNLOCK } from '@/game/yours';
import { useOwnPuzzle } from '@/hooks/useOwnPuzzle';
import { colors, masteryColor, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

interface MasteryPathProps {
  /** Words collected so far. */
  words: number;
  clock: QuizClock;
  /** Words to study on cards. */
  studying: number;
  /** Came here to have a puzzle built, so there is nothing to ask. */
  auto: boolean;
  onAuto: () => void;
  onPlay: () => void;
  onQuiz: () => void;
  onCards: () => void;
}

/**
 * How a word gets mastered, as the way to do it: three steps, each with how many words are at
 * it and the button that sees to them. The buttons look alike: each is the thing to do at its
 * step.
 */
export function MasteryPath({ words, clock, studying, auto, onAuto, onPlay, onQuiz, onCards }: MasteryPathProps) {
  const { learning, strong, ready, open, can, left, waiting, failed, build, goOn } = useOwnPuzzle();
  useEffect(() => {
    if (!auto) return;
    onAuto();
    // One left part way is theirs to choose.
    if (can && !left) build();
    // Once, on arriving.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);
  // The smallest phones have room for the number alone.
  const tight = useWindowDimensions().width < 360;
  const count = (n: number) => (tight ? String(n) : `${n} ready`);
  const puzzleNow = !!left || can;
  const quizNow = clock.ready > 0;
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.card}>
        <Text style={styles.head} accessibilityRole="header">How a word gets mastered</Text>

        <Step n={1} color={colors.yellow} on title="Meet it in a puzzle">
          <Text style={styles.says}>Get it on sight and it's <Mastered /> right away.</Text>
          {words === 0 && <Button label="Play a puzzle" icon="play" onPress={onPlay} style={styles.button} />}
        </Step>

        <Step n={2} color={masteryColor.strong} on={quizNow} title="Pass two quizzes">
          <Text style={styles.says}>
            What it means, then a blank to fill. Now it's <Text style={[styles.level, { color: masteryColor.strong }]}>Strong</Text>.
          </Text>
          {quizNow ? (
            <Button
              label={`Take a quiz · ${count(clock.ready)}`}
              icon="play"
              onPress={onQuiz}
              style={styles.button}
            />
          ) : (
            <Text style={styles.wait}>
              {clock.wait
                ? `${nWords(clock.wait.words)} resting. Ready in ${clock.wait.left}.`
                : words === 0
                ? 'Your words will wait for you here.'
                : 'No words to quiz. New ones come from puzzles.'}
            </Text>
          )}
        </Step>

        <Step n={3} color={colors.masteryMasteredLight} on={puzzleNow} title="Get it in your own puzzle" last>
          <Text style={styles.says}>
            Built around your Strong words. Get one mostly from its clue and it's <Mastered />.
          </Text>
          {left && (
            <Button label={`Keep going · ${Math.round(left.filled * 100)}% done`} icon="play" onPress={() => goOn()} style={styles.button} />
          )}
          {!open ? (
            <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: TO_UNLOCK, now: strong }}>
              <Text style={styles.wait}>Opens at {TO_UNLOCK} Strong words. You have {strong}.</Text>
              <View style={styles.track}>
                <View style={[styles.bar, { width: `${Math.min(100, (strong / TO_UNLOCK) * 100)}%` }]} />
              </View>
            </View>
          ) : waiting ? (
            <View style={styles.waiting} accessibilityLiveRegion="polite">
              <ActivityIndicator color={colors.yellow} />
              <Text style={styles.waitingText}>Building your puzzle…</Text>
            </View>
          ) : can ? (
            <>
              {failed && <Text style={styles.wait}>We couldn't fit your words together this time.</Text>}
              <Button
                label={failed ? 'Try again' : left ? 'Build a new one' : ready > 0 ? `Build my puzzle · ${count(ready)}` : 'Build my puzzle'}
                icon={left || failed ? undefined : 'play'}
                variant={left || failed ? 'secondary' : 'primary'}
                onPress={build}
                style={styles.button}
              />
            </>
          ) : (
            <Text style={styles.wait}>
              {learning < LEAST
                ? `You're down to ${nWords(learning)} in progress. Meet a few more and we'll build you another.`
                : 'Your words are resting. They only count once you\'ve slept on them, so come back tomorrow.'}
            </Text>
          )}
        </Step>
      </View>

      {words > 0 && (
        <Pressable onPress={onCards} style={({ pressed }) => [styles.cards, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Ionicons name="albums-outline" size={22} color={colors.textMuted} />
          <View style={{ flex: 1 }}>
            <Text style={styles.cardsTitle}>Study cards</Text>
            <Text style={styles.cardsSays}>{studying > 0 ? `${nWords(studying)} that gave you trouble` : 'Go over older words'}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
      )}
    </View>
  );
}

const Mastered = () => <Text style={[styles.level, { color: colors.masteryMasteredLight }]}>Mastered</Text>;

function Step({ n, color, on, title, last, children }: {
  n: number;
  color: string;
  /** There is something to do at it. */
  on: boolean;
  title: string;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.step}>
      <View style={styles.rail}>
        <View style={[styles.dot, { borderColor: on ? color : colors.track }, on && { backgroundColor: color }]}>
          <Text style={[styles.number, { color: on ? colors.bg : colors.textMuted }]}>{n}</Text>
        </View>
        {!last && <View style={styles.line} />}
      </View>
      <View style={[{ flex: 1 }, !last && { paddingBottom: 22 }]}>
        <Text style={styles.title}>{title}</Text>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, borderRadius: radius.cardLarge, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  head: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.textMuted, marginBottom: 14 },
  step: { flexDirection: 'row', gap: 13 },
  rail: { width: 34, alignItems: 'center' },
  dot: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  number: { fontFamily: fonts.display, fontSize: 16 },
  line: { flex: 1, width: 2, marginVertical: 5, backgroundColor: colors.track },
  title: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24, color: colors.text, marginTop: 5 },
  says: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.textSoft, marginTop: 2 },
  level: { fontFamily: fonts.bodyExtra },
  button: { marginTop: 11 },
  wait: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 20, color: colors.textMuted, marginTop: 9, fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden', marginTop: 7 },
  bar: { height: 8, borderRadius: 4, backgroundColor: masteryColor.strong },
  waiting: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 50, marginTop: 11 },
  waitingText: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.text },
  cards: {
    flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 62, paddingHorizontal: 16, paddingVertical: 11,
    borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  cardsTitle: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.text },
  cardsSays: { fontFamily: fonts.body, fontSize: 14, color: colors.textMuted, marginTop: 1 },
});
