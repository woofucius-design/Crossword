import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button } from '@/components/Button';
import { isBuilt } from '@/data/built';
import { nWords } from '@/data/retention';
import { prepare, taken, useBuilder } from '@/game/builder';
import { LEAST, standing, TO_UNLOCK } from '@/game/yours';
import { useGamesUnderway } from '@/hooks/useGamesInProgress';
import { useOpenPuzzle } from '@/hooks/useOpenPuzzle';
import { useApp } from '@/stores/AppStore';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

/**
 * A crossword made on the spot from words the player is still learning, and the last step to
 * mastering one. It asks the most of all: a word has to come back from a clue they may not
 * have seen, with nothing to choose from.
 */
export function BuildTab({ onPlay }: { onPlay: () => void }) {
  const { collectedWords, completions, hydrated } = useApp();
  const openPuzzle = useOpenPuzzle();
  const job = useBuilder();
  const [left] = useGamesUnderway().filter((g) => isBuilt(g.puzzle.id));
  const { learning, strong, ready, open, can } = standing(collectedWords, completions);
  const made = job.state === 'ready' ? job.words : [];
  /** Of those in the puzzle, how many it could master. */
  const last = made.filter((x) => collectedWords.some((w) => w.word === x && w.mastery === 'strong')).length;
  /** They have asked for it, and it opens as soon as it is done. */
  const [waiting, setWaiting] = useState(false);

  // Before they ask, so that there is seldom anything to wait for.
  useFocusEffect(
    useCallback(() => {
      if (hydrated && can) prepare(collectedWords, completions);
      return () => setWaiting(false);
      // Words change with every answer. What matters is how they are on coming here.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hydrated, can]),
  );
  const start = useCallback(
    (id: string) => {
      setWaiting(false);
      openPuzzle(id);
      // Not under them: the button would change as the puzzle slides in.
      setTimeout(taken, 600);
    },
    [openPuzzle],
  );
  useEffect(() => {
    if (!waiting) return;
    if (job.state === 'ready') start(job.id);
    if (job.state === 'failed') setWaiting(false);
  }, [waiting, job, start]);

  if (!open) {
    return (
      <Card title="Your own crosswords" icon="construct-outline">
        <Text style={styles.body}>
          This is where words get mastered. Once {TO_UNLOCK} of yours are Strong, we'll build a crossword around them.
          Quizzes and puzzles get them there.
        </Text>
        <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: TO_UNLOCK, now: strong }}>
          <View style={[styles.bar, { width: `${Math.min(100, (strong / TO_UNLOCK) * 100)}%` }]} />
        </View>
        <Text style={styles.count}>{strong} of {TO_UNLOCK} words Strong</Text>
        <Button label="Play a puzzle" icon="play" onPress={onPlay} style={{ marginTop: 14 }} />
      </Card>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      {left && (
        <Card title="Pick up where you left off" icon="time-outline">
          <Text style={styles.body}>Your puzzle is {Math.round(left.filled * 100)}% filled in.</Text>
          <Button label="Keep going" icon="play" onPress={() => openPuzzle(left.puzzle.id)} style={{ marginTop: 14 }} />
        </Card>
      )}
      {can ? (
        <Card title={left ? 'Or start a new one' : 'A crossword made for you'} icon="construct-outline">
          <Text style={styles.body}>
            {job.state === 'ready'
              ? made.length === 1
                ? `It's built around one long word of yours, marked ★.`
                : `It has ${made.length} of your words, marked ★${last === 0 ? '' : last === made.length ? ', all of them Strong' : `, and ${last} ${last === 1 ? 'is' : 'are'} Strong`}.`
              : `It's built around your own words, marked ★${ready > 0 ? ', Strong ones first' : ''}.`}{' '}
            Get a Strong one mostly from its clue and it's mastered. The others move up a level.
          </Text>
          {job.state === 'failed' ? (
            <>
              <Text style={styles.note}>We couldn't fit your words together this time.</Text>
              <Button label="Try again" variant="secondary" onPress={() => prepare(collectedWords, completions)} style={{ marginTop: 12 }} />
            </>
          ) : waiting ? (
            <View style={styles.waiting} accessibilityLiveRegion="polite">
              <ActivityIndicator color={colors.yellow} />
              <Text style={styles.waitingText}>Building your puzzle…</Text>
            </View>
          ) : (
            <Button
              label="Build my puzzle"
              icon="play"
              variant={left ? 'secondary' : 'primary'}
              onPress={() => (job.state === 'ready' ? start(job.id) : (prepare(collectedWords, completions), setWaiting(true)))}
              style={{ marginTop: 14 }}
            />
          )}
        </Card>
      ) : (
        <Card title="Your words are resting" icon="moon-outline">
          <Text style={styles.body}>
            {learning < LEAST
              ? `You're down to ${nWords(learning)} in progress. Meet a few more in a puzzle and we'll build you another.`
              : `A word only counts once you've slept on it, and you saw most of yours today. Come back tomorrow for a new puzzle.`}
          </Text>
          <Button label="Play something else" variant="secondary" icon="play" onPress={onPlay} style={{ marginTop: 14 }} />
        </Card>
      )}
    </View>
  );
}

function Card({ title, icon, children }: { title: string; icon: React.ComponentProps<typeof Ionicons>['name']; children: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Ionicons name={icon} size={21} color={colors.yellow} />
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, borderRadius: radius.cardLarge, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  head: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 19, color: colors.text },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.textSoft, marginTop: 7 },
  note: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.text, marginTop: 10 },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden', marginTop: 14 },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.mint },
  count: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted, marginTop: 7 },
  waiting: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 50, marginTop: 14 },
  waitingText: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.text },
});
