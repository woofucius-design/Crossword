import React, { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FitWord } from '@/components/FitWord';
import { LikeWords } from '@/components/Synonyms';
import { StoryCard } from './StoryCard';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button } from '@/components/Button';
import { colors, masteryColor, maxContentWidth, radius, shadows } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { easing } from '@/theme/animations';
import { buildShareText, challengeLink, siteLink } from '@/data/share';
import { isBought } from '@/data/puzzles';
import { ReminderOffer } from '@/components/ReminderOffer';
import { askBeside } from '@/components/askBeside';
import { ShareSolvesOffer } from '@/components/ShareSolvesOffer';
import { ClueWord } from './ClueWord';
import { mayShare } from '@/account/age';
import { TierBadge } from '@/components/TierBadge';
import { useSayLearned } from '@/hooks/useLearnedHere';
import { RarityLabel } from '@/components/RarityLabel';
import { FeedbackLink } from '@/components/Feedback';
import { SaveOffer, useSaveAsk } from '@/components/SaveOffer';
import { PackCard } from '@/components/PackCard';
import { PackUnlocked } from '@/components/PackUnlocked';
import { StreakStrip } from '@/components/StreakStrip';
import { useApp } from '@/stores/AppStore';
import { helpGiven, LEVEL_NAME, type BestWord } from '@/game/bestWord';
import { firstTime, metWhen, type Remembered } from '@/game/remembered';
import type { Teaser } from '@/game/teasers';
import { QuizCard } from '@/components/QuizStatus';
import { shareMessage } from '@/shareMessage';
import { rarityOf } from '@/data/rarity';
import { maybeUnknown, TIER_NAME, TIERS } from '@/data/retention';
import { isBuilt } from '@/data/built';
import { AlsoMet } from './AlsoMet';
import { noteSaid, sendReports } from '@/reports/store';
import { select } from '@/theme/haptics';
import type { MasteryTier, Puzzle, PuzzleCompletion, Solve } from '@/types/models';

export interface RecapWord {
  word: string;
  definition: string;
  /** Its clue, when that is an SAT word too. */
  clueVocab?: { word: string; definition: string };
  /** The phrase it clued, when the word was the clue rather than the answer. */
  phrase?: string;
  /** The form of it they solved, if not the word itself. */
  form?: string;
  /** A mastered word so close that this one starts at Strong. */
  relative?: string;
  /** Collected for the first time in this solve, rather than already owned. */
  isNew: boolean;
  /** Seen earlier today, so it can't be mastered before tomorrow. */
  waits?: boolean;
  /** In a built puzzle, its level before. */
  was?: MasteryTier;
  /** Mastered before this puzzle, which a solve never undoes. */
  already?: boolean;
  /** How it was solved, or undefined on a replay. */
  how?: Solve;
}

/** Words that need work come first: those are the definitions to read. */
/** "Dec 26" */
const shortDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** One line of a word's way from unknown to known. */
function Step({ when, what, now = false }: { when: string; what: string; now?: boolean }) {
  return (
    <View style={styles.step}>
      <View style={[styles.dot, now && { backgroundColor: colors.mint, borderColor: colors.mint }]} />
      <Text style={[styles.stepWhen, now && { color: colors.mint, fontFamily: fonts.bodyExtra }]}>{when}</Text>
      <Text style={[styles.stepWhat, now && { color: colors.text }]}>{what}</Text>
    </View>
  );
}

const HOW: Record<Solve, { label: string; color: string }> = {
  revealed: { label: 'Revealed', color: colors.redLight },
  crossings: { label: 'Filled by crossings', color: masteryColor.new },
  helped: { label: 'Mostly from crossings', color: masteryColor.learning },
  struggled: { label: 'Took some work', color: masteryColor.learning },
  // Said of the solve. "Nearly there" read as a level, and beside a word already
  // mastered as a contradiction.
  partly: { label: 'Got there in the end', color: masteryColor.familiar },
  // One step short of the next. "Knew it" beside a level below Mastered begged the question.
  cold: { label: 'Almost on sight', color: masteryColor.strong },
  sight: { label: 'Mastered on sight', color: colors.masteryMasteredLight },
};

type Shelf = 'beyond' | 'work' | 'slow' | 'untested' | 'nearly' | 'mastered' | 'already' | 'plain';
/** The words' cards, in this order, each under its heading. */
const SHELVES: [id: Shelf, label: string, color: string][] = [
  ['beyond', 'Beyond the SAT', colors.yellow],
  ['work', 'Worth another look', colors.orange],
  ['slow', 'Got there in the end', masteryColor.familiar],
  ['untested', 'Filled by crossings', masteryColor.new],
  ['nearly', 'Nearly mastered', masteryColor.strong],
  ['mastered', 'Mastered', colors.masteryMasteredLight],
  ['already', 'Already mastered', colors.masteryMasteredLight],
  ['plain', '', colors.text],
];

/** The same of a word they had already. Its level is from before, and "MASTERED, Got there
 *  in the end" read as though the one had come of the other. */
const THIS_TIME: Partial<Record<Solve, string>> = {
  revealed: 'Revealed this time',
  crossings: 'Filled by crossings this time',
  helped: 'Mostly from crossings this time',
  struggled: 'Took some work this time',
  partly: 'Slower this time',
};

/** A solve that might make someone wonder why a word is still mastered. */
const KEPT_IN_SPITE: Solve[] = ['partly', 'helped', 'struggled', 'crossings'];

/** Not theirs yet. */
const TROUBLE: Solve[] = ['revealed', 'struggled', 'helped', 'crossings'];

/** Got by themselves, however long it took. */
const OWN: Solve[] = ['sight', 'cold', 'partly', 'struggled'];

/** Where we may have given too little credit, and too much. */
const UNSURE: Solve[] = ['struggled', 'helped', 'crossings', 'partly'];
const CREDITED: Solve[] = ['sight', 'cold', 'partly'];

/** On sight, yet not mastered: it had been in front of them too recently. The card has
 *  to say so, or it looks like a mistake beside the new words that were. */
const heldBack = (w: RecapWord) => w.how === 'sight' && !!w.waits;

/** "TERSE, LUCID and 3 more". A tap on one goes to its card, further down. */
function Names({ words, onGo }: { words: string[]; onGo: (word: string) => void }) {
  // "And 1 more" takes the room of the word itself.
  const shown = words.slice(0, words.length === 4 ? 4 : 3);
  const rest = words.slice(shown.length);
  return (
    <>
      {shown.map((w, i) => (
        <React.Fragment key={w}>
          {i > 0 && ', '}
          <Text onPress={() => onGo(w)} style={styles.toCard} accessibilityRole="link" accessibilityLabel={`${w}, go to its card`}>{w}</Text>
        </React.Fragment>
      ))}
      {rest.length > 0 && (
        <>
          {' and '}
          <Text onPress={() => onGo(rest[0])} style={styles.toCard} accessibilityRole="link">{rest.length} more</Text>
        </>
      )}
    </>
  );
}

interface CompletionSheetProps {
  visible: boolean;
  puzzleId: string;
  name: string;
  durationSeconds: number;
  hints: number;
  assisted: boolean;
  words: RecapWord[];
  difficulty: Puzzle['difficulty'];
  /** Set when looking back at an earlier solve: news and offers are left out. */
  past?: PuzzleCompletion;
  /** Answers to be proud of, best first. */
  best: BestWord[];
  /** Clues to pass on, given the word being shown off and the one that came back. */
  tease: (picks: { cold?: string; back?: string }) => Teaser[];
  /** Words learned here before that came back in this solve. */
  remembered: Remembered[];
  /** Words playing has taught them so far, or 0 not to say. */
  learned: number;
  /** On a synonym Sunday, the answers that shared a clue. */
  theme?: Puzzle['theme'];
  shared?: Puzzle['shared'];
  /** Told with this puzzle's words. */
  story?: Puzzle['story'];
  streak: number;
  /** Over half the answers were given, so it does nothing for a streak. */
  given?: boolean;
  /** Words they knew but first spelled another way, and how. */
  spelled?: Record<string, string>;
  /** The missed day this solve won back. */
  rescued?: string;
  /** How it went against the friend whose link opened this puzzle. */
  result?: string;
  /** They stopped once their own words were in. */
  early?: boolean;
  /** Vocabulary in a built puzzle that wasn't theirs. */
  alsoMet?: { word: string; definition: string }[];
  /** What to play after this, if anything is waiting. */
  next?: { label: string; onPress: () => void };
  /** Offer the daily reminder here. */
  offerReminder?: boolean;
  /** When the next daily arrives, once there is none left to play today. */
  tomorrow?: string;
  /** Goes to a quiz of the words that are ready. */
  onQuiz: () => void;
  /** To the list of words learned here. */
  onLearned: () => void;
  /** To making an account. */
  onSave: () => void;
  /** Into a pack this solve has opened. */
  onPlayPack: (id: string) => void;
  onDone: () => void;
  onDismiss: () => void;
}

/** "Dec 25" */
const solvedOn = (c: PuzzleCompletion) =>
  new Date(c.completedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

function fmtDuration(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

/**
 * Post-solve summary.
 *
 * Solving is the app's emotional peak and, for a vocabulary game, its only
 * guaranteed teaching moment: a student can fill a SAT word purely from
 * crossings without ever reading its clue. So the celebration is the frame,
 * and the definition recap is the substance — this is the screen that has to
 * leave them knowing what the words mean.
 *
 * Dismissible rather than blocking. Backdrop or hardware back returns to the
 * finished grid, which solvers usually want to look at, and the header keeps
 * a way back in.
 */
export function CompletionSheet({
  visible,
  puzzleId,
  name,
  durationSeconds,
  hints,
  assisted,
  words,
  difficulty,
  past,
  best,
  tease,
  remembered,
  learned,
  theme,
  shared,
  story,
  streak,
  given,
  spelled = {},
  rescued,
  result,
  alsoMet = [],
  early = false,
  next,
  tomorrow,
  offerReminder,
  onQuiz,
  onLearned,
  onSave,
  onPlayPack,
  onDone,
  onDismiss,
}: CompletionSheetProps) {
  const insets = useSafeAreaInsets();
  const { streak: { earnedToday, solvedToday }, markGuessed, markKnown, markUnsure, sayKnew, masterWord, amendResult, collectedWords, completions, settings } = useApp();
  const { learned: learnedNow, flip, label: sayLabel } = useSayLearned();
  /** Where each word's card is, to go to it from wherever else the word is named. */
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const places = useRef<Record<string, number>>({});
  /** The card just gone to, lit for a moment so the eye finds it. */
  const [lit, setLit] = useState<string>();
  useEffect(() => {
    if (!lit) return;
    const id = setTimeout(() => setLit(undefined), 1800);
    return () => clearTimeout(id);
  }, [lit]);
  const hasCard = (word?: string): word is string => !!word && words.some((w) => w.word === word);
  const goTo = (word: string) => {
    const y = places.current[word];
    if (y === undefined) return;
    select();
    scroller.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
    setLit(word);
  };
  const levelOf = new Map(collectedWords.map((w) => [w.word, w.mastery]));
  /** Said to have come back, but known all along. */
  const [saidKnew, setKnewIt] = useState(!!past?.result?.knewIt);
  const [guessed, setGuessed] = useState<string[]>(past?.result?.guessed ?? []);
  const [known, setKnown] = useState<string[]>(past?.result?.known ?? []);
  /** Our reading of a word was wrong, and they told us. */
  const correct = (word: string, knew: boolean) => {
    const said = { known: knew ? [...known, word] : known, guessed: knew ? guessed : [...guessed, word] };
    setKnown(said.known);
    setGuessed(said.guessed);
    amendResult(puzzleId, said);
    (knew ? markKnown : markGuessed)(word);
    void noteSaid(puzzleId, said).then(() => (mayShare(settings.shareSolves) ? sendReports() : undefined));
  };
  /** Strong because they have nearly always known words like it. They can say this is not one. */
  const onTrust = new Set(past ? [] : collectedWords.filter((w) => w.assumed && w.claimed && !w.knew).map((w) => w.word));
  /** Strong on their word alone. */
  const toProve = (w: RecapWord) => known.includes(w.word) && levelOf.get(w.word) === 'strong';
  const [copied, setCopied] = useState(false);
  const saveAsk = useSaveAsk();
  // Settled as the sheet opens: saying "not now" shouldn't bring up the next question.
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (visible) setSaving(saveAsk && !past);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const reduceMotion = useReducedMotion();
  const mark = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (!visible) {
      mark.value = reduceMotion ? 1 : 0;
      return;
    }
    AccessibilityInfo.announceForAccessibility?.(
      `Puzzle solved in ${fmtDuration(durationSeconds)}. ${words.length} vocabulary words to review.`,
    );
    if (reduceMotion) {
      mark.value = 1;
      return;
    }
    // Overshoot and settle: the badge should feel stamped on, not faded in.
    mark.value = withDelay(
      90,
      withSequence(
        withTiming(1.12, { duration: 260, easing: easing.swift }),
        withTiming(1, { duration: 160, easing: easing.swift }),
      ),
    );
  }, [visible, reduceMotion, mark, durationSeconds, words.length]);

  // After the results have landed, so the two don't compete.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    setSettled(false);
    if (!visible || past) return;
    const id = setTimeout(() => setSettled(true), 1700);
    return () => clearTimeout(id);
  }, [visible, past]);

  const markStyle = useAnimatedStyle(() => ({
    transform: [{ scale: mark.value }],
    opacity: mark.value === 0 ? 0 : 1,
  }));

  const [back, ...alsoBack] = remembered.filter((r) => !guessed.includes(r.word));
  // Said here or anywhere since, either way.
  const says = back && collectedWords.find((w) => w.word === back.word)?.knew;
  const knewIt = says ? !!says.yes : saidKnew;
  const backLearned = !!back && (!!back.learned || learnedNow.has(back.word));
  // Not one they have just owned up to guessing, nor the one celebrated above.
  const top = best.find((b) => !b.vocab || (!guessed.includes(b.vocab) && b.vocab !== back?.word));
  const newCount = words.filter((w) => w.isNew).length;
  const sorted = [...words].sort((a, b) => a.word.localeCompare(b.word));
  /** Mastered by this solve: on sight, or by getting one that was Strong nearly so. */
  const justMastered = (w: RecapWord) =>
    !w.already && !guessed.includes(w.word) &&
    ((w.how === 'sight' && !w.waits) || (!past && w.how === 'cold' && levelOf.get(w.word) === 'mastered'));
  const mastered = sorted.filter(justMastered);
  const nearly = sorted.filter((w) => (w.how === 'cold' || heldBack(w)) && !w.already && !guessed.includes(w.word) && !justMastered(w));
  const work = sorted.filter(
    (w) =>
      !known.includes(w.word) &&
      (guessed.includes(w.word) || w.how === 'revealed' || (w.how === 'struggled' && maybeUnknown(w.word) && !w.relative)),
  );
  const untested = sorted.filter((w) => w.how === 'crossings' && !known.includes(w.word) && !w.relative && !w.already);
  const already = sorted.filter((w) => w.already && w.how !== 'revealed' && !work.includes(w));
  /** Where a word's card goes. By the solve alone, and not by what they have said of it since:
   *  a card shouldn't move from under the button on it. */
  const shelf = (w: RecapWord): Shelf => {
    if (!w.how) return 'plain';
    // The puzzle kept quiet about one from beyond the SAT, so this is where they find out.
    if (rarityOf(w.word) === 'Arcane' && OWN.includes(w.how)) return 'beyond';
    if (w.how === 'revealed' || (w.how === 'struggled' && maybeUnknown(w.word) && !w.relative)) return 'work';
    if (w.already) return 'already';
    if (w.how === 'crossings') return 'untested';
    if (w.how === 'sight' && !w.waits) return 'mastered';
    if (w.how === 'sight' || w.how === 'cold') return !past && levelOf.get(w.word) === 'mastered' ? 'mastered' : 'nearly';
    return 'slow';
  };
  // What needs reading most comes first, and it is easy to find a word within each.
  const shelves = SHELVES.map(([id, label, color]) => ({ id, label, color, words: sorted.filter((w) => shelf(w) === id) }))
    .filter((x) => x.words.length > 0);

  const onShare = async () => {
    select();
    const teasers = tease({ cold: top?.id, back: back?.word });
    const message = buildShareText({
      name: isBuilt(puzzleId) ? 'puzzle made from my own words' : name, durationSeconds, hints, assisted, streak, difficulty: isBuilt(puzzleId) ? undefined : difficulty, teasers,
      // A friend can't open a puzzle that was paid for.
      link: isBought(puzzleId) || isBuilt(puzzleId) ? siteLink() : challengeLink(puzzleId, durationSeconds, teasers[0]?.id),
    });
    if (!(await shareMessage(message))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onDismiss}
      supportedOrientations={['portrait']}
    >
      <Pressable
        style={styles.backdrop}
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel="Close summary"
      />
      <View
        style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}
        accessibilityViewIsModal
      >
        <View style={styles.handle} />

        <ScrollView
          ref={scroller}
          bounces={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 6 }}
        >
          <View style={styles.hero}>
            <Animated.View style={[styles.badge, shadows.gold, markStyle]}>
              <Ionicons name="checkmark" size={30} color={colors.yellow} />
            </Animated.View>
            <Text style={styles.title}>{early ? 'All your words, done' : 'Solved'}</Text>
            <Text style={styles.subtitle}>
              {name}
              {/* "Expert 5" and "Medium 9×9 #5" have said it. */}
              {isBuilt(puzzleId) || name.startsWith(difficulty) ? '' : ` · ${difficulty}`}
              {hints === 0 && !assisted && !early ? ' · no hints' : ''}
              {past ? ` · ${solvedOn(past)}` : ''}
            </Text>
          </View>

          {back && (
            <View style={[styles.best, styles.back]}>
              <Text style={[styles.bestLabel, { color: colors.mint }]}>
                {backLearned && !back.today && !knewIt
                  ? `YOU LEARNED THIS HERE${['Rare', 'Arcane'].includes(rarityOf(back.word) ?? '') ? ` · ${rarityOf(back.word)!.toUpperCase()}` : ''}`
                  : 'IT CAME BACK TO YOU'}
              </Text>
              <Pressable style={styles.fullWidth} onPress={() => goTo(back.word)} disabled={!hasCard(back.word)} accessibilityRole="link" accessibilityLabel={`${back.word}, go to its card`}>
                <FitWord word={back.word} style={styles.bestWord} />
              </Pressable>
              {backLearned && back.first && back.met && !back.today && !knewIt ? (
                <View style={styles.path}>
                  <Step when={shortDay(back.met)} what={firstTime(back)} />
                  {!!back.practiced && (
                    <Step when="Since then" what={back.practiced === 1 ? 'One quiz question' : `${back.practiced} quiz questions`} />
                  )}
                  <Step when={past ? 'This time' : 'Today'} what={back.sight ? 'Straight from the clue' : 'You knew it from the clue'} now />
                </View>
              ) : (
                <Text style={styles.bestFeat}>{metWhen(back.days)} This time you knew it.</Text>
              )}
              <Text style={styles.backNext}>
                {knewIt
                  ? back.today ? 'Mastered, then. Thanks for telling us.' : "Thanks for telling us. It won't count as learned here."
                  : back.today
                  ? 'Know it again another day and it\'s mastered.'
                  : back.held
                  ? 'You had mastered it, and it held.'
                  : back.sight
                  ? "And now it's mastered."
                  : 'It moved up to Strong.'}
              </Text>
              {/* Worth saying once it adds up to something. */}
              {learned >= 5 && backLearned && !back.today && !knewIt && (
                <Pressable onPress={onLearned} hitSlop={8} style={styles.learned} accessibilityRole="link">
                  <Text style={styles.learnedText}>{learned} words learned here so far</Text>
                  <Ionicons name="chevron-forward" size={15} color={colors.mint} />
                </Pressable>
              )}
              {(back.today ? !past : backLearned) && !knewIt && (
                <Pressable
                  onPress={() => {
                    setKnewIt(true);
                    if (back.today) masterWord(back.word);
                    sayKnew(back.word, true);
                    amendResult(puzzleId, { knewIt: true });
                  }}
                  hitSlop={8}
                  style={styles.guess}
                  accessibilityRole="button"
                >
                  <Text style={styles.guessText}>I already knew this word</Text>
                </Pressable>
              )}
              {alsoBack.length > 0 && (
                <Text style={styles.backNext}>
                  {backLearned && !back.today ? 'Learned here too' : 'Also back'}: <Names words={alsoBack.map((r) => r.word)} onGo={goTo} />
                </Text>
              )}
            </View>
          )}
          {top && (
            <View style={styles.best}>
              <Text style={styles.bestLabel}>
                YOUR BEST WORD · {(top.vocab && rarityOf(top.vocab) === 'Arcane' ? 'arcane' : LEVEL_NAME[top.level]).toUpperCase()}
              </Text>
              <Pressable style={styles.fullWidth} onPress={() => goTo(top.vocab!)} disabled={!hasCard(top.vocab)} accessibilityRole={hasCard(top.vocab) ? 'link' : undefined} accessibilityLabel={top.word}>
                <FitWord word={top.word} style={styles.bestWord} />
              </Pressable>
              <Text style={styles.bestClue}>“{top.clue}”</Text>
              <Text style={styles.bestFeat}>{top.length} letters, {helpGiven(top.given)}</Text>
            </View>
          )}

          {result && <Text style={styles.versus}>{result}</Text>}
          {rescued && (
            <Text style={[styles.versus, { color: colors.orange }]}>
              {rescued} counts again. Your streak is {streak} {streak === 1 ? 'day' : 'days'}, thanks to your friend!
            </Text>
          )}
          {given && (
            <Text style={[styles.versus, { color: colors.textMuted }]}>
              More than half the answers were revealed, so this one doesn't count for your streak.
              {solvedToday ? '' : ' Solve another puzzle today to keep it going.'}
            </Text>
          )}
          {earnedToday && !past && (
            <Text style={[styles.versus, { color: colors.masteryNew }]}>
              {streak} days! You earned a streak saver.
            </Text>
          )}

          <View style={styles.statsRow}>
            <Stat value={fmtDuration(durationSeconds)} label="Time" tint={colors.text} />
            <Stat value={String(words.length)} label={isBuilt(puzzleId) ? 'Your words' : words.some((w) => rarityOf(w.word) === 'Arcane') ? 'Vocab words' : 'SAT words'} tint={colors.yellow} />
            <Stat value={`${streak}`} label="Day streak" tint={colors.orange} />
          </View>

          {/* Right under the score, where it is seen. */}
          {!past && askBeside(completions.length, saving) && <ShareSolvesOffer />}

          <View style={styles.pills}>
            <Button
              variant="secondary"
              icon="share-outline"
              label={copied ? 'Copied' : 'Share'}
              accessibilityLabel="Share your result"
              onPress={onShare}
              style={{ flexGrow: 1 }}
            />
            {past && <Button label="See the grid" variant="secondary" onPress={onDismiss} style={{ flexGrow: 1 }} />}
          </View>

          {/* One request at a time, and losing everything matters most. */}
          {saving && saveAsk && <SaveOffer onSave={onSave} />}
          {offerReminder && !saving && <ReminderOffer />}
          {!past && (
            <>
              <View style={{ marginTop: 14 }}>
                <PackCard quiet />
              </View>
            </>
          )}

          {theme && (
            <View style={styles.theme}>
              <Text style={styles.themeTitle}>
                One clue, {['', '', 'two', 'three', 'four', 'five', 'six'][theme.words.length]} answers:{' '}
                "{theme.clue}"
              </Text>
              <Text style={styles.readWhy}>They all fit it, but they aren't the same:</Text>
              {theme.words.map((w) => (
                <Text key={w.word} style={styles.themeLine}>
                  <Text style={[styles.themeWord, hasCard(w.word) && styles.toCard]} onPress={hasCard(w.word) ? () => goTo(w.word) : undefined}>{w.word}</Text>  {w.note}
                </Text>
              ))}
            </View>
          )}

          {shared && (
            <View style={styles.theme}>
              <Text style={styles.themeTitle}>What they share: {shared.part}</Text>
              <Text style={styles.readWhy}>It means {shared.means}. The rest says the difference:</Text>
              {shared.words.map((w) => (
                <Text key={w.word} style={styles.themeLine}>
                  <Text style={[styles.themeWord, hasCard(w.word) && styles.toCard]} onPress={hasCard(w.word) ? () => goTo(w.word) : undefined}>{w.word}</Text>  {w.note}
                </Text>
              ))}
            </View>
          )}

          {story && (
            <StoryCard
              story={story}
              meanings={new Map(words.map((w) => [w.word, w.definition ?? '']))}
              onCard={goTo}
              trouble={words.filter((w) => w.how && TROUBLE.includes(w.how)).map((w) => w.word)}
              hidden={!!past}
            />
          )}

          {words.length > 0 && (
            <>
              <View style={styles.recapHeader}>
                <Text style={styles.sectionLabel}>{isBuilt(puzzleId) ? 'YOUR WORDS IN THIS PUZZLE' : 'WORDS FROM THIS PUZZLE'}</Text>
                {newCount > 0 && !past && (
                  <Text style={styles.newSummary}>
                    {newCount} new to your collection
                  </Text>
                )}
              </View>

              {words.some((w) => w.how) && (
                <View style={styles.read}>
                  {mastered.length > 0 && (
                    <Text style={styles.readLine}>
                      <Text style={{ color: colors.masteryMasteredLight }}>
                        {mastered.every((w) => w.how === 'sight') ? 'Mastered on sight: ' : 'Mastered: '}
                      </Text>
                      <Names words={mastered.map((w) => w.word)} onGo={goTo} />
                    </Text>
                  )}
                  {already.length > 0 && (
                    <Text style={styles.readLine}>
                      <Text style={{ color: colors.masteryMasteredLight }}>Already mastered: </Text>
                      <Names words={already.map((w) => w.word)} onGo={goTo} />
                    </Text>
                  )}
                  {nearly.length > 0 && (
                    <Text style={styles.readLine}>
                      <Text style={{ color: masteryColor.strong }}>Nearly mastered: </Text>
                      <Names words={nearly.map((w) => w.word)} onGo={goTo} />
                    </Text>
                  )}
                  {work.length > 0 && (
                    <Text style={styles.readLine}>
                      <Text style={{ color: colors.orange }}>Worth another look: </Text>
                      <Names words={work.map((w) => w.word)} onGo={goTo} />
                    </Text>
                  )}
                  {untested.length > 0 && (
                    <Text style={styles.readLine}>
                      <Text style={{ color: masteryColor.new }}>Not tested, filled by crossings: </Text>
                      <Names words={untested.map((w) => w.word)} onGo={goTo} />
                    </Text>
                  )}
                  <Text style={styles.readWhy}>
                    Our best guess, from the letters you had and how often you came back to the clue.
                  </Text>
                </View>
              )}

              {shelves.flatMap((x) => x.words.map((w, n) => ({ w, head: n === 0 && shelves.length > 1 && x.label ? x : undefined }))).map(({ w, head }, i) => (
                <React.Fragment key={w.word}>
                {head && <Text style={[styles.shelf, { color: head.color }]} accessibilityRole="header">{head.label}</Text>}
                <Animated.View
                  entering={FadeInDown.delay(300 + Math.min(i, 8) * 90).duration(320)}
                  onLayout={(e) => {
                    places.current[w.word] = e.nativeEvent.layout.y;
                  }}
                  style={[styles.wordCard, lit === w.word && styles.lit]}
                >
                  <View style={styles.wordRow}>
                    <Text style={styles.word}>{w.word}</Text>
                    <RarityLabel word={w.word} size={13} />
                  </View>
                  {/* Laid out as a word's own card is: what it is, how well they know it, what it
                      means. The level has the colour, and what led to it follows in plain type. */}
                  <View style={[styles.levelRow, { marginTop: 6 }]}>
                    {levelOf.has(w.word) && (
                      <Level now={levelOf.get(w.word)!} learned={learnedNow.has(w.word)} was={past || guessed.includes(w.word) || known.includes(w.word) ? undefined : w.was} />
                    )}
                    {/* Mastered, though not on sight: the level says all there is to say. */}
                    {w.how && !(w.how === 'cold' && justMastered(w) && !known.includes(w.word)) && (
                      <Text style={styles.how}>
                        {guessed.includes(w.word)
                          ? "We'll practice it"
                          : known.includes(w.word)
                          ? 'You knew it'
                          : w.already && (w.how === 'sight' || w.how === 'cold')
                          ? 'Still got it'
                          : heldBack(w) || (w.how === 'sight' && levelOf.get(w.word) === 'mastered')
                          ? 'On sight'
                          : (!w.isNew && THIS_TIME[w.how]) || HOW[w.how].label}
                      </Text>
                    )}
                  </View>
                  {/* For a phrase, their own answer is the first part of the meaning. */}
                  <Text style={styles.definition}>
                    {w.phrase ? `${w.phrase.toLowerCase()}; ` : ''}
                    {w.definition}
                  </Text>
                  <LikeWords word={w.word} under={`${w.phrase ?? ''} ${w.definition ?? ''}`} style={styles.like} />
                  {(onTrust.has(w.word) || toProve(w) || spelled[w.word] || w.form || w.relative || (heldBack(w) && !past) || (w.already && KEPT_IN_SPITE.includes(w.how!))) && (
                    <Text style={styles.link}>
                      {[
                        onTrust.has(w.word) && "You usually know words like this, so it starts at Strong. From tomorrow, a puzzle can test you on it.",
                        toProve(w) && "From tomorrow, a puzzle can test you on it. Get it there and it's Mastered.",
                        spelled[w.word] && `Watch the spelling: ${w.form ?? w.word}, not ${spelled[w.word]}.`,
                        w.form && `You solved ${w.form}.`,
                        w.already && KEPT_IN_SPITE.includes(w.how!) &&
                          (work.includes(w)
                            ? "You mastered this one earlier. It gave you trouble, so it's back in your cards."
                            : w.how === 'crossings'
                            ? 'You mastered this one earlier, and it stays mastered.'
                            : "You mastered this one earlier. A puzzle built for you will bring it back."),
                        heldBack(w) && !past &&
                          "You got this one on sight, but you'd seen it not long before. Know it again another day and it's mastered.",
                        w.relative && `You've mastered ${w.relative}, so this one starts at Strong.`,
                      ].filter(Boolean).join(' ')}
                    </Text>
                  )}
                  {w.clueVocab && <ClueWord {...w.clueVocab} />}
                  {/* Not one got on sight the first time they ever saw it: nothing was learned yet. */}
                  {levelOf.get(w.word) === 'mastered' && !(w.isNew && !past) && (
                    <Pressable
                      onPress={() => flip(w.word)}
                      hitSlop={8}
                      style={styles.guess}
                      accessibilityRole="button"
                      accessibilityLabel={`${sayLabel(w.word)} ${w.word}`}
                    >
                      <Text style={styles.guessText}>{sayLabel(w.word)}</Text>
                    </Pressable>
                  )}
                  {/* One met before, or looked back at, that isn't Strong yet: the same as on its card. */}
                  {(!w.isNew || past) && ['new', 'learning', 'familiar'].includes(levelOf.get(w.word) ?? '') && !guessed.includes(w.word) && (
                    <Pressable
                      onPress={() => correct(w.word, true)}
                      hitSlop={8}
                      style={styles.guess}
                      accessibilityRole="button"
                      accessibilityLabel={`I already knew ${w.word}`}
                    >
                      <Text style={styles.guessText}>I already knew it</Text>
                    </Pressable>
                  )}
                  {/* Only on a first meeting, and only until they have said. */}
                  {w.isNew && onTrust.has(w.word) && (
                    <Pressable
                      onPress={() => markUnsure(w.word)}
                      hitSlop={8}
                      style={styles.guess}
                      accessibilityRole="button"
                      accessibilityLabel={`I don't know ${w.word} well`}
                    >
                      <Text style={styles.guessText}>I don't know it well</Text>
                    </Pressable>
                  )}
                  {w.isNew && !past && w.how && !onTrust.has(w.word) && !guessed.includes(w.word) && !known.includes(w.word) && (
                    <View style={styles.correct}>
                      {[true, false]
                        .filter((knew) => (knew ? !w.relative && UNSURE.includes(w.how!) : CREDITED.includes(w.how!)))
                        .map((knew) => (
                          <Pressable
                            key={String(knew)}
                            onPress={() => correct(w.word, knew)}
                            hitSlop={8}
                            style={styles.guess}
                            accessibilityRole="button"
                            accessibilityLabel={knew ? `I know ${w.word} well` : `I guessed ${w.word}`}
                          >
                            <Text style={styles.guessText}>{knew ? 'I already knew it' : 'I guessed this one'}</Text>
                          </Pressable>
                        ))}
                    </View>
                  )}
                </Animated.View>
                </React.Fragment>
              ))}
            </>
          )}

          {alsoMet.length > 0 && <AlsoMet words={alsoMet} />}

          {/* Not these words: their meanings are right above. */}
          <QuizCard onQuiz={onQuiz} earlier={!past} />

          {!past && (
            <View style={styles.week}>
              <StreakStrip />
            </View>
          )}
          {tomorrow && !past && <Text style={styles.tomorrow}>{tomorrow}</Text>}
          <FeedbackLink label="Something off? Tell us" place={{ from: 'results', puzzle: puzzleId }} />
        </ScrollView>

        <View style={styles.actions}>
          {/* Where to go from here stays in reach however far down they have read. */}
          <Button label="Done" variant={next ? 'secondary' : 'primary'} onPress={onDone} style={{ flex: 1 }} />
          {next && <Button icon="play" label={next.label} onPress={next.onPress} style={{ flex: 1.6 }} />}
        </View>
      </View>
      {/* Inside this one: iOS won't put a second sheet beside the first. */}
      <PackUnlocked ready={settled} onPlay={onPlayPack} />
    </Modal>
  );
}

/** How well a word is known, and in a built puzzle, which is for that, where it was before. */
function Level({ was, now, learned }: { was?: MasteryTier; now: MasteryTier; learned?: boolean }) {
  if (!was || was === now) return <TierBadge tier={now} learned={learned} />;
  return (
    <View style={styles.levelRow} accessible accessibilityLabel={`From ${TIER_NAME[was]} to ${learned ? 'Learned here' : TIER_NAME[now]}`}>
      <Text style={styles.from}>{TIER_NAME[was]} →</Text>
      <TierBadge tier={now} learned={learned} />
    </View>
  );
}

function Stat({ value, label, tint }: { value: string; label: string; tint: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: tint }]} maxFontSizeMultiplier={1.4}>
        {value}
      </Text>
      <Text style={styles.statLabel} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(4,10,18,0.72)',
  },
  sheet: {
    marginTop: 'auto',
    width: '100%',
    maxWidth: maxContentWidth,
    alignSelf: 'center',
    maxHeight: '92%',
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.modal,
    borderTopRightRadius: radius.modal,
    borderWidth: 1,
    borderColor: colors.goldLine,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.track,
    marginBottom: 14,
  },
  hero: {
    alignItems: 'center',
  },
  badge: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.goldFill,
    borderWidth: 1,
    borderColor: colors.goldLine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.text,
    marginTop: 12,
    letterSpacing: 0.5,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 2,
  },
  best: {
    alignItems: 'center',
    marginTop: 14,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: 'rgba(216,180,254,0.45)',
    backgroundColor: colors.purpleFill,
  },
  back: { borderColor: colors.mintLine, backgroundColor: colors.mintFill },
  path: { alignSelf: 'stretch', maxWidth: 330, marginTop: 8, marginBottom: 5, gap: 5 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  dot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: colors.textMuted },
  stepWhen: { width: 76, fontFamily: fonts.body, fontSize: 14, color: colors.textMuted },
  stepWhat: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 14, color: colors.textSoft },
  backNext: { fontFamily: fonts.body, fontSize: 14, color: colors.textSoft, marginTop: 3, textAlign: 'center' },
  bestLabel: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    letterSpacing: 0.8,
    color: colors.masteryMasteredLight,
  },
  bestWord: { textAlign: 'center', fontFamily: fonts.display, fontSize: 28, color: colors.text, marginTop: 4, letterSpacing: 1 },
  bestClue: { fontFamily: fonts.serif, fontSize: 15, lineHeight: 21, color: colors.text, textAlign: 'center', marginTop: 2 },
  bestFeat: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.textSoft, marginTop: 2 },
  versus: {
    fontFamily: fonts.bodyExtra,
    fontSize: 17,
    color: colors.mint,
    textAlign: 'center',
    marginTop: 14,
  },
  statsRow: {
    flexDirection: 'row',
    marginTop: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontFamily: fonts.display,
    fontSize: 20,
  },
  statLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 0.4,
    marginTop: 3,
  },
  learned: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 9 },
  learnedText: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.mint, textDecorationLine: 'underline' },
  tomorrow: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 12,
  },
  pills: { flexDirection: 'row', gap: 8, marginTop: 14 },
  week: {
    marginTop: 14,
    padding: 14,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  recapHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 8,
  },
  shelf: { fontFamily: fonts.bodyExtra, fontSize: 15, lineHeight: 20, marginTop: 14, marginBottom: 8 },
  sectionLabel: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 0.6,
  },
  newSummary: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.mint,
  },
  wordCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 13,
    marginBottom: 8,
  },
  lit: { borderColor: colors.yellow, backgroundColor: colors.goldFill },
  /** FitWord measures the room it has: one that shrank to the word would shrink the word. */
  fullWidth: { alignSelf: 'stretch' },
  toCard: { textDecorationLine: 'underline', textDecorationColor: colors.textMuted },
  // Beside the word, or under one too long to share its line.
  wordRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 9 },
  word: {
    fontFamily: fonts.display,
    fontSize: 17,
    color: colors.yellow,
    letterSpacing: 0.4,
  },
  levelRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  from: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textMuted },
  how: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.textSoft },
  guess: { alignSelf: 'flex-start', marginTop: 8 },
  link: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 6 },
  correct: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18 },
  guessText: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: colors.textMuted,
    textDecorationLine: 'underline',
  },
  read: { gap: 5, marginBottom: 12 },
  theme: {
    marginTop: 16,
    padding: 14,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: 'rgba(255,230,109,0.35)',
    backgroundColor: 'rgba(255,230,109,0.07)',
  },
  themeTitle: { fontFamily: fonts.bodyExtra, fontSize: 17, color: colors.yellow },
  themeLine: {
    marginTop: 9,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 20,
    color: colors.textSoft,
  },
  themeWord: { fontFamily: fonts.bodyExtra, color: colors.text },
  readLine: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.text,
  },
  readWhy: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 17,
    color: colors.textMuted,
  },
  like: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  definition: {
    fontFamily: fonts.serif,
    fontSize: 14,
    color: colors.textSoft,
    marginTop: 8,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
