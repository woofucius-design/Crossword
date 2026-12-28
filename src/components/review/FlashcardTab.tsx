import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { ExampleSentence } from '@/components/ExampleSentence';
import { FitWord } from '@/components/FitWord';
import { Relatives } from '@/components/Relatives';
import { WordDetailSheet } from '@/components/WordDetailSheet';
import { useIsFocused } from '@react-navigation/native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Button } from '@/components/Button';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { durations, easing } from '@/theme/animations';
import { HAS_KEYBOARD, NEEDS_BACKFACE_GUARD } from '@/theme/platform';
import { getPuzzle, wordInContext } from '@/data/puzzles';
import { daysSince, lastSeen, nWords, sentenceKnown, studyReason } from '@/data/retention';
import type { CollectedWord } from '@/types/models';

interface FlashcardTabProps {
  /** A fixed list for the session. */
  words: CollectedWord[];
  /** Nothing collected at all yet. */
  empty: boolean;
  /** Words to study not yet gone through on this visit. */
  left: number;
  /** Words kept out of the deck, because the quiz can ask for them now. */
  recallable: number;
  /** These are older words to go over, not ones to study. */
  refreshing: boolean;
  /** How many older words the next refresher would have. */
  refreshable: number;
  onRefresh: () => void;
  onReview: (word: string, gotIt: boolean) => void;
  /** Deals the next words, or the same ones again. Remounts this. */
  onNext: () => void;
  onAgain: () => void;
}

/** Why a word is in the deck. */
const because = (w: CollectedWord): string =>
  ({ missed: 'You missed this one', struggled: 'Gave you trouble in a puzzle' })[studyReason(w)!] ?? lastMet(w);

const lastMet = (w: CollectedWord): string => {
  const days = daysSince(new Date(lastSeen(w)).toISOString());
  return days === 0 ? 'A quick refresher' : `Last seen ${days === 1 ? 'yesterday' : `${days} days ago`}`;
};

/** Where it was met, and the clue it had there: a better hook than a definition
 *  alone. Nothing if that puzzle has since been replaced. */
function whereMet(w: CollectedWord): string | undefined {
  const puzzle = getPuzzle(w.puzzleId);
  if (puzzle.id !== w.puzzleId) return undefined;
  const met = puzzle.words.find((x) => x.vocab === w.word);
  return met && `${puzzle.name}: “${met.clue}”`;
}

/**
 * Cards for the words a player has shown they don't know. Tapping a card always just turns
 * it over, either way, so nobody loses one by tapping to look again. The
 * buttons move on. One still being learned comes round once more at the end, and
 * stays a word to study.
 */
export function FlashcardTab({ words, empty, left, recallable, refreshing, refreshable, onRefresh, onReview, onNext, onAgain }: FlashcardTabProps) {
  const [queue, setQueue] = useState(words);
  /** Words that weren't known. Each comes round once more, at the end. */
  const [unknown, setUnknown] = useState<string[]>([]);
  const [flipped, setFlipped] = useState(false);
  /** A word of the same family, opened from the card. */
  const [relative, setRelative] = useState<CollectedWord | null>(null);
  /** The answer has been seen, so the buttons stay when it is turned back. */
  const [opened, setOpened] = useState(false);
  const rotation = useSharedValue(0);
  const focused = useIsFocused();

  const card = queue[0];
  const secondLook = !!card && unknown.includes(card.word);

  // backfaceVisibility alone is unreliable on Android — the hidden face
  // often shows through or renders mirrored mid-flip — so there each face
  // is also switched off by opacity as the card passes 90 degrees. iOS
  // hands the faces over smoothly on its own, and forcing the same binary
  // cut there turns the flip into a snap.
  const frontStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1000 }, { rotateY: `${rotation.value}deg` }],
    opacity: NEEDS_BACKFACE_GUARD ? (rotation.value < 90 ? 1 : 0) : 1,
  }));
  const backStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1000 }, { rotateY: `${rotation.value + 180}deg` }],
    opacity: NEEDS_BACKFACE_GUARD ? (rotation.value < 90 ? 0 : 1) : 1,
  }));

  const flip = () => {
    rotation.value = withTiming(flipped ? 0 : 180, {
      duration: durations.cardFlip,
      easing: easing.flip,
    });
    setFlipped(!flipped);
    setOpened(true);
  };

  const answer = (gotIt: boolean) => {
    if (!card || !opened) return;
    // Knowing it moments after reading it says nothing, so a second look counts
    // for nothing: the word stays one to study.
    if (!secondLook) onReview(card.word, gotIt);
    const back = !gotIt && !secondLook;
    if (back) setUnknown((u) => [...u, card.word]);
    rotation.value = 0;
    setFlipped(false);
    setOpened(false);
    setQueue(([first, ...rest]) => (back ? [...rest, first] : rest));
  };

  const latest = useRef({ flip, answer });
  latest.current = { flip, answer };
  useEffect(() => {
    // With a relative open the keys belong to its sheet.
    if (Platform.OS !== 'web' || !focused || !card || relative) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === ' ') latest.current.flip();
      else if (e.key === 'ArrowLeft') latest.current.answer(false);
      else if (e.key === 'ArrowRight') latest.current.answer(true);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [focused, card, relative]);

  const refresher = refreshable > 0 && (
    <Button label={`Refresh ${nWords(refreshable)}`} variant="secondary" onPress={onRefresh} style={styles.next} />
  );

  if (words.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.emoji}>{empty ? '📇' : '✨'}</Text>
        <Text style={styles.title}>{empty ? 'No cards yet' : 'Nothing to study right now'}</Text>
        <Text style={styles.body}>
          {recallable > 0
            ? `${nWords(recallable)} ${recallable === 1 ? 'is' : 'are'} ready to recall. Try the quiz first: a card would give the answer away.`
            : `${empty ? 'Solve a puzzle to collect some words. ' : ''}Words you miss in a quiz or struggle with in a puzzle will be here to study.`}
        </Text>
        {refresher}
      </View>
    );
  }

  if (!card) {
    return (
      <View style={styles.center}>
        <Text style={styles.emoji}>{unknown.length > 0 ? '📚' : '🎉'}</Text>
        <Text style={styles.title}>
          {unknown.length > 0
            ? `${nWords(unknown.length)} still to learn`
            : `You know ${words.length === 1 ? 'it' : 'them all'}`}
        </Text>
        <Text style={styles.body}>
          {unknown.length > 0
            ? `${unknown.length === 1 ? "It's" : "They're"} in your words to study until you get ${unknown.length === 1 ? 'it' : 'them'} right in a quiz.`
            : refreshing
            ? 'Only a quiz can tell for sure, so it will still check in time.'
            : `Give ${words.length === 1 ? 'it' : 'them'} half an hour, then let a quiz check.`}
        </Text>
        {left > 0 ? (
          <Button label={`Next ${nWords(left)}`} onPress={onNext} style={styles.next} />
        ) : (
          <Button label="Go again" variant="secondary" onPress={onAgain} style={styles.next} />
        )}
        {left === 0 && refresher}
      </View>
    );
  }

  // One reminder is enough, and all the card has room for.
  const example = sentenceKnown(card) && !!wordInContext(card.word);
  const met = example ? undefined : whereMet(card);
  const got = words.length - queue.length;
  return (
    <View>
      <View style={styles.progressRow}>
        {words.map((w, i) => (
          <View key={w.word} style={[styles.segment, i < got && { backgroundColor: colors.mint }]} />
        ))}
      </View>
      <Text style={styles.counter}>{got === 0 ? `${words.length} to go` : `${got} done, ${queue.length} to go`}</Text>

      <Pressable
        onPress={flip}
        style={styles.cardWrap}
        accessibilityRole="button"
        accessibilityLabel={flipped ? `${card.word}: ${card.definition}. ${met ?? ''}` : card.word}
        accessibilityHint="Turns the card over"
      >
        <Animated.View style={[styles.card, styles.cardFront, frontStyle]}>
          <Text style={styles.because}>{secondLook ? 'One more look' : because(card)}</Text>
          <FitWord word={card.word} style={styles.frontWord} />
          <Text style={styles.hint}>{HAS_KEYBOARD ? 'Tap or press Space to flip' : 'Tap to flip'}</Text>
        </Animated.View>
        <Animated.View style={[styles.card, styles.cardBack, backStyle]}>
          <Text style={styles.backWord}>{card.word}</Text>
          <Text style={styles.backDef}>{card.definition}</Text>
          <ExampleSentence word={card} style={styles.example} />
          <Relatives
            word={card.word}
            style={styles.family}
            familyOnly={example}
            onOpen={flipped ? setRelative : undefined}
          />
          {met && <Text style={styles.met}>{met}</Text>}
        </Animated.View>
      </Pressable>

      {/* Always takes its room, so the card doesn't jump. */}
      <View style={[styles.answerRow, !opened && { opacity: 0 }]} pointerEvents={opened ? 'auto' : 'none'}>
        {secondLook ? (
          <Button label={queue.length > 1 ? 'Next' : 'Done'} onPress={() => answer(false)} style={{ flex: 1 }} />
        ) : (
          <>
            <Button label="Still learning" variant="secondary" onPress={() => answer(false)} style={{ flex: 1 }} />
            <Button label="I know it" onPress={() => answer(true)} style={{ flex: 1 }} />
          </>
        )}
      </View>
      {opened && !secondLook && <Text style={styles.foot}>"Still learning" shows it once more at the end.</Text>}
      <WordDetailSheet word={relative} onClose={() => setRelative(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', paddingVertical: 36, gap: 8 },
  emoji: { fontSize: 44 },
  title: { fontFamily: fonts.display, fontSize: 22, color: colors.text, textAlign: 'center' },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.textMuted, textAlign: 'center' },
  next: { marginTop: 14, alignSelf: 'stretch' },
  progressRow: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.1)' },
  counter: {
    fontFamily: fonts.bodyBold,
    fontSize: 12.5,
    color: colors.textMuted,
    marginTop: 8,
    textAlign: 'center',
  },
  cardWrap: { height: 240, marginTop: 14 },
  card: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    borderRadius: radius.cardLarge,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
    backfaceVisibility: 'hidden',
  },
  cardFront: { backgroundColor: colors.card, borderColor: 'rgba(255,229,102,0.25)' },
  cardBack: { backgroundColor: colors.surface, borderColor: colors.border, gap: 10 },
  because: {
    position: 'absolute',
    top: 18,
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: colors.orange,
  },
  frontWord: { textAlign: 'center', fontFamily: fonts.display, fontSize: 34, color: colors.yellow, letterSpacing: 0.5 },
  hint: { position: 'absolute', bottom: 18, fontFamily: fonts.body, fontSize: 12.5, color: colors.textMuted },
  backWord: { fontFamily: fonts.display, fontSize: 17, color: colors.yellow, letterSpacing: 0.4 },
  backDef: {
    fontFamily: fonts.serifItalic,
    fontSize: 18,
    lineHeight: 26,
    color: colors.text,
    textAlign: 'center',
  },
  example: { textAlign: 'center' },
  family: { textAlign: 'center' },
  met: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: colors.textMuted, textAlign: 'center' },
  answerRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  foot: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, textAlign: 'center', marginTop: 10 },
});
