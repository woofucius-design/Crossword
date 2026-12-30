import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { FitWord } from '@/components/FitWord';
import { Button } from '@/components/Button';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { paceOf, speedOf, type Speed } from '@/data/pace';
import { applyReview, nWords, stage, TIER_NAME, type Stage } from '@/data/retention';
import { EmptyState } from '@/components/EmptyState';
import { PackCard } from '@/components/PackCard';
import { PackUnlocked } from '@/components/PackUnlocked';
import { WordCard } from '@/components/WordCard';
import { WordDetailSheet } from '@/components/WordDetailSheet';
import { useKeys } from '@/hooks/useKeys';
import { HAS_KEYBOARD } from '@/theme/platform';
import { QuizPath } from './QuizPath';
import { RecallQuestion } from './RecallQuestion';
import { buildQuestions } from '@/data/quiz';
import { useApp } from '@/stores/AppStore';
import { answerCorrect, answerWrong } from '@/theme/haptics';
import { MasterCard, QuizWait, useToMaster, type QuizClock } from '@/components/QuizStatus';
import type { CollectedWord } from '@/types/models';

interface QuizTabProps {
  words: CollectedWord[];
  /** Words still ready to be asked, or how long until some are. */
  clock: QuizClock;
  onReview: (word: string, gotIt: boolean, answer?: { pace: number; speed: Speed }) => void;
  /** The answer to a word named from its meaning. */
  onRecall: (word: string, right: boolean) => void;
  /** Deals a new session, which remounts this. */
  onAgain: () => void;
  /** Goes to the cards, where what was missed comes first. */
  onStudy: () => void;
  /** To have a puzzle built, for words that are ready to master. */
  onBuild: () => void;
  /** Off to a puzzle, when there are no words to ask about. */
  onPlay: () => void;
  /** Into a pack that has just opened. */
  onPlayPack: (id: string) => void;
  /** Something new appeared at the bottom that has to be seen. */
  onNeedRoom?: () => void;
}

const PREFIX = ['A', 'B', 'C', 'D'];

/** Says when a word moves up. Nothing is ever said about being slow. */
function noteFor(w: CollectedWord, speed: Speed): { text: string; color: string } | undefined {
  const { mastery } = applyReview(w, true, Date.now(), speed);
  if (w.mastery === 'mastered') return { text: 'Still got it.', color: colors.masteryMasteredLight };
  if (mastery === w.mastery) return undefined;
  const level = TIER_NAME[mastery];
  return speed === 'quick'
    ? { text: `Quick! ${w.word} is now ${level}.`, color: colors.yellow }
    : { text: `${w.word} is now ${level}.`, color: colors.mint };
}

/** `words` must be a fixed list for the session: answering changes a word's
 *  retention, and a list that re-sorted would swap the question mid-answer. */
export function QuizTab({ words, clock, onReview, onRecall, onAgain, onStudy, onBuild, onPlay, onPlayPack, onNeedRoom }: QuizTabProps) {
  const questions = useMemo(() => buildQuestions(words), [words]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const [mastered, setMastered] = useState<string[]>([]);
  const [missed, setMissed] = useState<string[]>([]);
  /** A word opened from the results. */
  const [detail, setDetail] = useState<CollectedWord | null>(null);
  const { quizPace, collectedWords } = useApp();
  const toMaster = useToMaster();
  /** What the last answer did for the word. */
  const [note, setNote] = useState<{ text: string; color: string }>();
  // When this question appeared, or null once something interrupted it.
  const shownAt = useRef<number | null>(null);
  useEffect(() => {
    shownAt.current = Date.now();
    const sub = AppState.addEventListener('change', () => {
      shownAt.current = null;
    });
    return () => sub.remove();
  }, [index]);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  // Long enough to read the score first.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => setSettled(true), 900);
    return () => clearTimeout(id);
  }, [done]);

  // Set below to what the keys do on the screen being drawn.
  const onKey = useRef<(key: string, onControl: boolean) => boolean>(() => false);
  useKeys((key, onControl) => onKey.current(key, onControl));
  onKey.current = () => false;
  /** Enter, unless it is meant for something they have tabbed to. */
  const onEnter = (act: () => void) => (key: string, onControl: boolean) => {
    if (key !== 'Enter' || onControl) return false;
    act();
    return true;
  };

  const path = (current?: Stage) => <QuizPath current={current} />;

  const more =
    clock.ready > 0 ? null : toMaster > 0 ? (
      // The quiz has done all it can with these.
      <View style={{ alignSelf: 'stretch', marginTop: 18 }}>
        <MasterCard words={toMaster} onBuild={onBuild} />
        {clock.wait && <QuizWait wait={clock.wait} />}
      </View>
    ) : clock.wait ? (
      <QuizWait wait={clock.wait} />
    ) : (
      <EmptyState
        icon="school-outline"
        title={collectedWords.length > 0 ? 'All caught up' : 'No words yet'}
        body={`Solve a puzzle to collect ${collectedWords.length > 0 ? 'more ' : ''}words, and quizzes will check which ones stick.`}
      >
        <Button label="Play a puzzle" icon="play" onPress={onPlay} />
      </EmptyState>
    );

  if (words.length === 0) {
    if (collectedWords.length === 0) return more;
    if (!more) onKey.current = onEnter(onAgain);
    return more ? (
      <View>
        {path()}
        {more}
      </View>
    ) : (
      // The clock ran out while they watched.
      <View style={styles.results}>
        {path()}
        <Text style={styles.restTitle}>{nWords(clock.ready)} ready</Text>
        <Button label="Start the quiz" hint="Enter" onPress={onAgain} style={{ marginTop: 18, alignSelf: 'stretch' }} />
      </View>
    );
  }

  const q = questions[index];

  const next = () => {
    // Enter can get there before the clock does, and mustn't then skip one.
    clearTimeout(timer.current);
    // A choice that was clicked keeps the focus, and Enter would pick the same one again.
    if (Platform.OS === 'web') (document.activeElement as HTMLElement | null)?.blur();
    if (index + 1 >= questions.length) {
      setDone(true);
      return;
    }
    setIndex(index + 1);
    setPicked(null);
    setNote(undefined);
  };

  const recall = (right: boolean) => {
    onRecall(q.word, right);
    if (!right) {
      setMissed((m) => [...m, q.word]);
      return answerWrong();
    }
    answerCorrect();
    setScore((s) => s + 1);
    setMastered((m) => [...m, q.word]);
    timer.current = setTimeout(next, 1300);
  };

  const choose = (optionIndex: number) => {
    if (picked !== null) return;
    setPicked(optionIndex);
    const correct = optionIndex === q.correctIndex;
    if (correct) setScore((s) => s + 1);
    if (correct) answerCorrect();
    else {
      answerWrong();
      setMissed((m) => [...m, q.word]);
    }
    const toRead = (q.sentence ?? q.use ?? q.word).length + q.options.join('').length;
    const pace =
      shownAt.current === null ? undefined : paceOf(Date.now() - shownAt.current, toRead);
    const speed = speedOf(pace, quizPace);
    onReview(q.word, correct, pace === undefined ? undefined : { pace, speed });
    const before = words.find((w) => w.word === q.word)!;
    setNote(correct ? noteFor(before, speed) : undefined);
    // A miss waits for the player: that is when there is something to read.
    if (correct) timer.current = setTimeout(next, 1100);
  };

  if (done) {
    const pct = Math.round((score / questions.length) * 100);
    // As they are now, and the missed ones first: those are the ones to look at.
    const asked = questions
      .flatMap((x) => collectedWords.find((w) => w.word === x.word) ?? [])
      .sort((a, b) => Number(missed.includes(b.word)) - Number(missed.includes(a.word)));
    // The gold button. Not at once: Enter may have been meant for the last question.
    if (settled && (!more || score < questions.length)) onKey.current = onEnter(more ? onStudy : onAgain);
    return (
      <View style={styles.results}>
        {path()}
        <Text style={styles.resultPct}>{pct}%</Text>
        <Text style={styles.resultLabel}>
          {score} of {questions.length} correct
        </Text>
        {mastered.length > 0 && (
          <Text style={styles.masteredWords}>
            ◆ {nWords(mastered.length)} mastered
          </Text>
        )}
        {/* What to do next comes before the cards, which can fill a screen. */}
        <View style={styles.actions}>
          {score < questions.length && (
            <Button
              label={`Study the ${questions.length - score === 1 ? 'one' : questions.length - score} you missed`}
              variant={more ? 'primary' : 'secondary'}
              hint={more ? 'Enter' : undefined}
              onPress={onStudy}
            />
          )}
          {!more && <Button label="Next words" hint="Enter" onPress={onAgain} />}
        </View>
        <Text style={styles.cardsTitle}>Words in this quiz</Text>
        <View style={styles.cards}>
          {pairs(asked).map((row) => (
            <View key={row[0].word} style={styles.cardRow}>
              {row.map((w) => (
                <WordCard key={w.word} word={w} onPress={setDetail} right={!missed.includes(w.word)} was={words.find((x) => x.word === w.word)?.mastery} />
              ))}
              {/* As much padding as a card, or the last one comes out wider. */}
              {row.length === 1 && <View style={{ flex: 1, paddingHorizontal: 12, borderWidth: 1, borderColor: 'transparent' }} />}
            </View>
          ))}
        </View>
        {mastered.length > 0 && (
          <View style={{ alignSelf: 'stretch', marginTop: 14 }}>
            <PackCard viaPuzzles />
          </View>
        )}
        {more}
        <WordDetailSheet word={detail} onClose={() => setDetail(null)} />
        <PackUnlocked ready={settled} onPlay={onPlayPack} />
      </View>
    );
  }

  const last = index + 1 >= questions.length;
  const counter = (
    <>
      {path(stage(words.find((w) => w.word === q.word)!))}
      <Text style={styles.counter}>
        Question {index + 1} of {questions.length}
      </Text>
    </>
  );

  if (q.recall) {
    return (
      <View>
        {counter}
        <RecallQuestion
          key={index}
          word={q.word}
          definition={q.definition}
          also={q.also}
          nextLabel={last ? 'See my score' : 'Next question'}
          onAnswer={recall}
          onNext={next}
          onNeedRoom={onNeedRoom}
        />
      </View>
    );
  }

  onKey.current = (key, onControl) => {
    const pick = PREFIX.indexOf(key.toUpperCase());
    if (pick >= 0 && pick < q.options.length) {
      choose(pick);
      return true;
    }
    // Before an answer, Enter is for a choice they have tabbed to.
    return picked !== null && onEnter(next)(key, false);
  };

  return (
    <View>
      {counter}
      <View style={styles.wordCard}>
        {q.sentence ? (
          <Blank sentence={q.sentence} word={picked === null ? undefined : q.word} />
        ) : q.use ? (
          <Blank sentence={q.use} word={q.word} />
        ) : (
          <FitWord word={q.word} style={styles.word} />
        )}
      </View>
      <Text style={styles.prompt}>
        {q.sentence ? (
          'Which word completes the sentence?'
        ) : q.use ? (
          <>What does <Text style={styles.asked}>{q.word.toLowerCase()}</Text> most nearly mean here?</>
        ) : (
          'Which definition fits?'
        )}
        {HAS_KEYBOARD && ' Click it or type its letter.'}
      </Text>

      {q.options.map((option, i) => {
        const isCorrect = i === q.correctIndex;
        const isPicked = i === picked;
        let bg: string = colors.surface;
        let border: string = colors.border;
        if (picked !== null) {
          if (isCorrect) {
            bg = colors.mintFill;
            border = colors.mint;
          } else if (isPicked) {
            bg = 'rgba(239,68,68,0.15)';
            border = colors.red;
          }
        }
        return (
          <Pressable
            key={i}
            onPress={() => choose(i)}
            accessibilityRole="button"
            accessibilityLabel={`${PREFIX[i]}. ${option}`}
            style={[styles.option, { backgroundColor: bg, borderColor: border }]}
          >
            <View style={styles.optionPrefix}>
              <Text style={styles.optionPrefixText}>{PREFIX[i]}</Text>
            </View>
            <Text style={[styles.optionText, q.sentence !== undefined && styles.optionWord]}>{option}</Text>
          </Pressable>
        );
      })}
      {picked !== null && picked !== q.correctIndex ? (
        <View onLayout={onNeedRoom}>
          {q.sentence && (
            <Text style={styles.meaning}>
              <Text style={styles.meaningWord}>{q.word}: </Text>
              {q.definition}
            </Text>
          )}
          <Button
            label={last ? 'See my score' : 'Next question'}
            hint="Enter"
            onPress={next}
            style={{ marginTop: 6 }}
          />
        </View>
      ) : (
        <Text style={[styles.note, note && { color: note.color }]} accessibilityLiveRegion="polite">
          {note?.text ?? ' '}
        </Text>
      )}
    </View>
  );
}

/** The sentence, with the word in place once it has been answered. */
function Blank({ sentence, word }: { sentence: string; word?: string }) {
  const [before, after] = sentence.split('_');
  // Opening a sentence, or a quotation, it needs a capital.
  const shown = word && (/(^|[.!?“"])\s*$/.test(before) ? word[0] + word.slice(1).toLowerCase() : word.toLowerCase());
  return (
    <Text style={styles.sentence} accessibilityLabel={`${before} ${word ? shown : 'blank'} ${after}`}>
      {before}
      <Text style={shown ? styles.filledIn : styles.gap}>{shown ?? '\u00A0______\u00A0'}</Text>
      {after}
    </Text>
  );
}

const pairs = <T,>(items: T[]): T[][] =>
  Array.from({ length: Math.ceil(items.length / 2) }, (_, i) => items.slice(2 * i, 2 * i + 2));

const styles = StyleSheet.create({
  actions: { alignSelf: 'stretch', gap: 10, marginTop: 16 },
  cardsTitle: {
    alignSelf: 'flex-start',
    fontFamily: fonts.display,
    fontSize: 17,
    color: colors.text,
    marginTop: 22,
    marginBottom: 10,
  },
  cards: { alignSelf: 'stretch', gap: 8 },
  cardRow: { flexDirection: 'row', gap: 8 },
  sentence: {
    fontFamily: fonts.serif,
    fontSize: 17,
    lineHeight: 27,
    color: colors.text,
    paddingHorizontal: 6,
  },
  gap: { color: colors.yellow },
  filledIn: { fontFamily: fonts.bodyExtra, color: colors.yellow },
  asked: { fontFamily: fonts.bodyExtra, color: colors.yellow },
  optionWord: { fontFamily: fonts.bodyExtra, letterSpacing: 0.4 },
  meaning: { fontFamily: fonts.serif, fontSize: 15, lineHeight: 21, color: colors.text, marginVertical: 6 },
  meaningWord: { fontFamily: fonts.bodyExtra, color: colors.mint },
  masteredWords: {
    fontFamily: fonts.bodyExtra,
    fontSize: 15,
    lineHeight: 22,
    color: colors.masteryMasteredLight,
    textAlign: 'center',
    marginTop: 10,
  },
  restTitle: { fontFamily: fonts.display, fontSize: 20, color: colors.text, marginTop: 8 },
  counter: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
  },
  wordCard: {
    backgroundColor: colors.card,
    borderRadius: radius.cardLarge,
    borderWidth: 1,
    borderColor: colors.goldLine,
    paddingVertical: 26,
    paddingHorizontal: 14,
    alignItems: 'center',
    marginTop: 10,
  },
  word: { textAlign: 'center',
    fontFamily: fonts.display,
    fontSize: 34,
    color: colors.yellow,
    letterSpacing: 0.5,
  },
  prompt: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 14,
    marginBottom: 8,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: 13,
    marginBottom: 8,
  },
  optionPrefix: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionPrefixText: {
    fontFamily: fonts.display,
    fontSize: 13,
    color: colors.textMuted,
  },
  optionText: {
    flex: 1,
    fontFamily: fonts.serif,
    fontSize: 13,
    color: colors.text,
    lineHeight: 18,
  },
  note: {
    minHeight: 22,
    marginTop: 6,
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    textAlign: 'center',
    color: 'transparent',
  },
  results: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  resultPct: {
    fontFamily: fonts.display,
    fontSize: 44,
    color: colors.mint,
    marginTop: 8,
  },
  resultLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 4,
  },
});
