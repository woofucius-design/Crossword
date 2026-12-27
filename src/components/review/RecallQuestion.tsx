import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Button } from '@/components/Button';
import { Keyboard } from '@/components/crossword/Keyboard';
import { HAS_KEYBOARD } from '@/theme/platform';
import { colors, masteryColor, maxContentWidth, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';

const GAP = 3;

/**
 * The last question before mastery: name the word from its meaning, given its
 * length and first letter. Nothing to choose from, so one right answer is
 * enough, and a miss costs nothing. Another word that fits the meaning isn't a
 * miss either: it gets another try, with one more letter to rule it out. Asking for
 * help is a miss, since they have met the word before: the letters shown then are for
 * working it out, which teaches more than reading it. Mount one for each question.
 */
export function RecallQuestion({
  word,
  definition,
  also = [],
  nextLabel,
  onAnswer,
  onNext,
  onNeedRoom,
}: {
  word: string;
  definition: string;
  /** Other words that fit it. */
  also?: string[];
  nextLabel: string;
  /** Once, as soon as it is known. */
  onAnswer: (right: boolean) => void;
  onNext: () => void;
  onNeedRoom?: () => void;
}) {
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  /** How many letters are filled in from the start. */
  const [given, setGiven] = useState(1);
  /** A good answer that wasn't the word. */
  const [other, setOther] = useState<string>();
  /** Everything after the given letters. */
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<'right' | 'wrong' | 'helped'>();
  /** They have asked for letters, so today's try is over. */
  const [asked, setAsked] = useState(false);

  const guess = word.slice(0, given) + typed;
  const full = guess.length === word.length;

  const type = useCallback(
    (letter: string) => {
      if (!result) setTyped((t) => (t.length + given < word.length ? t + letter : t));
    },
    [result, word, given],
  );
  const erase = useCallback(() => {
    if (!result) setTyped((t) => t.slice(0, -1));
  }, [result]);

  const answer = (right: boolean) => {
    if (result) return;
    setResult(!right ? 'wrong' : asked ? 'helped' : 'right');
    if (!asked) onAnswer(right);
  };

  const check = () => {
    if (result || !full) return;
    if (guess === word || !also.includes(guess)) return answer(guess === word);
    setOther(guess);
    // As far as the first letter that tells the two apart.
    setGiven([...word].findIndex((ch, i) => ch !== guess[i]) + 1);
    setTyped('');
  };

  /** The next letter they don't have. What they had right before it stays. */
  const showLetter = () => {
    if (result) return;
    const next = [...word].findIndex((ch, i) => ch !== guess[i]);
    if (next < 0) return check();
    if (!asked) onAnswer(false);
    setAsked(true);
    // The last letter left is the answer. Nearly theirs, if they typed some of it.
    if (next === word.length - 1) return setResult(given < next ? 'helped' : 'wrong');
    setGiven(next + 1);
    setTyped('');
    setOther(undefined);
  };

  /** Something to read, so it waits for them. */
  const over = result === 'wrong' || result === 'helped';
  const enter = () => (over ? onNext() : check());

  // A real keyboard, on the web. The tabs stay mounted behind a puzzle, so
  // listen only while this one is on screen.
  const latest = useRef({ type, erase, enter });
  latest.current = { type, erase, enter };
  useEffect(() => {
    if (Platform.OS !== 'web' || !focused) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[a-z]$/i.test(e.key)) latest.current.type(e.key.toUpperCase());
      else if (e.key === 'Backspace') latest.current.erase();
      else if (e.key === 'Enter') latest.current.enter();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [focused]);

  const room = Math.min(width, maxContentWidth) - spacing.screen * 2;
  const size = Math.min(42, Math.floor((room - GAP * (word.length - 1)) / word.length));
  const shown = result ? word : guess;

  return (
    <View>
      <View style={styles.card}>
        <Text style={styles.label}>◆ RECALL IT TO MASTER IT</Text>
        <Text style={styles.meaning}>{definition}</Text>
      </View>

      <View
        style={styles.squares}
        accessible
        accessibilityLabel={`${word.length} letters, starting with ${word.slice(0, given)}. So far: ${guess.split('').join(' ')}`}
      >
        {word.split('').map((_, i) => (
          <View
            key={i}
            style={[
              styles.square,
              { width: size, height: Math.max(size, 30) },
              i < given && styles.given,
              !result && i === guess.length && styles.cursor,
              result === 'right' && { backgroundColor: masteryColor.mastered },
              over && { backgroundColor: colors.mint },
            ]}
          >
            <Text
              style={[
                styles.letter,
                { fontSize: size * 0.56 },
                result === 'right' && { color: colors.text },
              ]}
              allowFontScaling={false}
            >
              {shown[i] ?? ''}
            </Text>
          </View>
        ))}
      </View>

      <Text
        style={[styles.note, result === 'right' && { color: colors.masteryMasteredLight }]}
        accessibilityLiveRegion="polite"
      >
        {result === 'right'
          ? `${word} is mastered!`
          : result === 'helped'
          ? `Yes, ${word}! Try it by yourself tomorrow.`
          : result === 'wrong'
          ? `${full ? `You wrote ${guess}. ` : ''}It's ${word}. Try it again tomorrow.`
          : other
          ? `${other} fits too! We're after another word.`
          : asked
          ? 'Back tomorrow. Can you work it out?'
          : ' '}
      </Text>

      {over ? (
        <View onLayout={onNeedRoom}>
          <Button label={nextLabel} onPress={onNext} />
        </View>
      ) : (
        <View style={result && { opacity: 0 }} pointerEvents={result ? 'none' : 'auto'}>
          <View style={styles.actions}>
            <Pressable onPress={showLetter} style={styles.pass} accessibilityRole="button">
              <Text style={styles.passText}>
                {!asked ? "I don't know" : given === word.length - 1 ? 'Show the word' : 'Show another letter'}
              </Text>
            </Pressable>
            <Button
              label="Check"
              disabled={!full}
              onPress={check}
              style={{ flex: 1 }}
            />
          </View>
          {/* On a small phone the keys would start below the screen. */}
          {!HAS_KEYBOARD && (
            <View onLayout={onNeedRoom}>
              <Keyboard onKey={type} onDelete={erase} />
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 10,
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 8,
    borderRadius: radius.cardLarge,
    borderWidth: 1,
    borderColor: 'rgba(168,85,247,0.4)',
    backgroundColor: colors.card,
  },
  label: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11.5,
    letterSpacing: 0.8,
    color: colors.masteryMasteredLight,
    textAlign: 'center',
  },
  meaning: {
    fontFamily: fonts.serifItalic,
    fontSize: 18,
    lineHeight: 26,
    color: colors.text,
    textAlign: 'center',
  },
  squares: { flexDirection: 'row', justifyContent: 'center', gap: GAP, marginTop: 16 },
  square: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
    backgroundColor: '#F8F4EE',
  },
  given: { backgroundColor: '#DDD3C4' },
  cursor: { backgroundColor: '#FFD84C' },
  letter: { fontFamily: fonts.display, color: '#0D1B2A' },
  note: {
    minHeight: 22,
    marginVertical: 10,
    fontFamily: fonts.bodyBold,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.text,
    textAlign: 'center',
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  pass: { minHeight: 46, paddingHorizontal: 12, justifyContent: 'center' },
  passText: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.textMuted },
});
