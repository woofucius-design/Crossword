import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Button } from '@/components/Button';
import { PackCard } from '@/components/PackCard';
import { Keyboard } from '@/components/crossword/Keyboard';
import { answerCorrect, answerWrong } from '@/theme/haptics';
import { HAS_KEYBOARD } from '@/theme/platform';
import { colors, masteryColor, maxContentWidth, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import type { CollectedWord } from '@/types/models';

interface MasteryTabProps {
  words: CollectedWord[];
  /** Words that will be ready tomorrow: seen or missed today. */
  tomorrow: number;
  onProve: (word: string, right: boolean) => void;
  onAgain: () => void;
  onNeedRoom?: () => void;
}

const GAP = 3;

/**
 * The way to go after mastery: name the word from its meaning, given its
 * length and first letter. Harder than the quiz, so one right answer is
 * enough, and a miss costs nothing.
 *
 * `words` must be a fixed list for the session, as in QuizTab.
 */
export function MasteryTab({ words, tomorrow, onProve, onAgain, onNeedRoom }: MasteryTabProps) {
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const [index, setIndex] = useState(0);
  /** Everything after the given first letter. */
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<'right' | 'wrong'>();
  const [won, setWon] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  const word = words[index]?.word ?? '';
  const guess = word.slice(0, 1) + typed;
  const full = !!word && guess.length === word.length;

  const next = useCallback(() => {
    setIndex((i) => i + 1);
    setTyped('');
    setResult(undefined);
  }, []);

  const type = useCallback(
    (letter: string) => {
      if (!result) setTyped((t) => (t.length + 1 < word.length ? t + letter : t));
    },
    [result, word],
  );
  const erase = useCallback(() => {
    if (!result) setTyped((t) => t.slice(0, -1));
  }, [result]);

  const answer = (right: boolean) => {
    if (result || !word) return;
    setResult(right ? 'right' : 'wrong');
    onProve(word, right);
    if (right) {
      answerCorrect();
      setWon((w) => [...w, word]);
      timer.current = setTimeout(next, 1300);
    } else answerWrong();
  };

  const enter = () => {
    if (result === 'wrong') next();
    else if (!result && full) answer(guess === word);
  };

  // A real keyboard, on the web. The tabs stay mounted behind a puzzle, so
  // listen only while this one is on screen.
  const latest = useRef({ type, erase, enter });
  latest.current = { type, erase, enter };
  useEffect(() => {
    if (Platform.OS !== 'web' || !focused || !word) return;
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
  }, [focused, word]);

  if (words.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.mark}>◆</Text>
        <Text style={styles.title}>
          {tomorrow > 0
            ? `${tomorrow} ${tomorrow === 1 ? 'word' : 'words'} ready tomorrow`
            : 'Nothing to master yet'}
        </Text>
        <Text style={styles.body}>
          {tomorrow > 0
            ? "You've seen them today, so they're still fresh. Come back and name them tomorrow, when it proves something."
            : 'Words show up here once you know them fairly well. Solve a puzzle, or take a quiz to move yours up.'}
        </Text>
      </View>
    );
  }

  if (index >= words.length) {
    const missed = words.filter((w) => !won.includes(w.word));
    return (
      <View style={styles.center}>
        <Text style={styles.mark}>◆</Text>
        <Text style={styles.title}>
          {won.length === 0
            ? 'Good effort'
            : `${won.length} ${won.length === 1 ? 'word' : 'words'} mastered`}
        </Text>
        {won.length > 0 && <Text style={styles.wonWords}>{won.join(', ')}</Text>}
        {missed.length > 0 && (
          <Text style={styles.body}>
            Try again tomorrow: {missed.map((w) => w.word).join(', ')}. Nothing lost.
          </Text>
        )}
        <View style={{ alignSelf: 'stretch', marginTop: 14 }}>
          <PackCard />
        </View>
        <Button label="Keep going" onPress={onAgain} style={{ marginTop: 18, alignSelf: 'stretch' }} />
      </View>
    );
  }

  const room = Math.min(width, maxContentWidth) - spacing.screen * 2;
  const size = Math.min(42, Math.floor((room - GAP * (word.length - 1)) / word.length));
  const shown = result ? word : guess;

  return (
    <View>
      <Text style={styles.counter}>
        Word {index + 1} of {words.length}
      </Text>
      <View style={styles.card}>
        <Text style={styles.meaning}>{words[index].definition}</Text>
      </View>

      <View
        style={styles.squares}
        accessible
        accessibilityLabel={`${word.length} letters, starting with ${word[0]}. So far: ${guess.split('').join(' ')}`}
      >
        {word.split('').map((_, i) => (
          <View
            key={i}
            style={[
              styles.square,
              { width: size, height: Math.max(size, 30) },
              i === 0 && styles.given,
              !result && i === guess.length && styles.cursor,
              result === 'right' && { backgroundColor: masteryColor.mastered },
              result === 'wrong' && { backgroundColor: colors.mint },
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
          : result === 'wrong'
          ? `${full ? `You wrote ${guess}. ` : ''}It's ${word}. Try it again tomorrow.`
          : ' '}
      </Text>

      {result === 'wrong' ? (
        <View onLayout={onNeedRoom}>
          <Button
            label={index + 1 < words.length ? 'Next word' : 'See how I did'}
            onPress={next}
          />
        </View>
      ) : (
        <View style={result && { opacity: 0 }} pointerEvents={result ? 'none' : 'auto'}>
          <View style={styles.actions}>
            <Pressable onPress={() => answer(false)} style={styles.pass} accessibilityRole="button">
              <Text style={styles.passText}>I don't know</Text>
            </Pressable>
            <Button
              label="Check"
              disabled={!full}
              onPress={() => answer(guess === word)}
              style={{ flex: 1 }}
            />
          </View>
          {!HAS_KEYBOARD && <Keyboard onKey={type} onDelete={erase} />}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  counter: {
    fontFamily: fonts.bodyBold,
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
  },
  card: {
    marginTop: 10,
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderRadius: radius.cardLarge,
    borderWidth: 1,
    borderColor: 'rgba(168,85,247,0.4)',
    backgroundColor: colors.card,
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
  center: { alignItems: 'center', paddingVertical: 32, gap: 8 },
  mark: { fontSize: 44, color: masteryColor.mastered },
  title: { fontFamily: fonts.display, fontSize: 24, color: colors.text, textAlign: 'center' },
  body: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textMuted,
    textAlign: 'center',
  },
  wonWords: {
    fontFamily: fonts.bodyExtra,
    fontSize: 15,
    lineHeight: 22,
    color: colors.masteryMasteredLight,
    textAlign: 'center',
  },
});
