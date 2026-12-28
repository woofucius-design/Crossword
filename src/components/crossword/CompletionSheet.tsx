import React, { useEffect, useState } from 'react';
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
import { buildShareText, challengeLink } from '@/data/share';
import { ReminderOffer } from '@/components/ReminderOffer';
import { ShareSolvesOffer } from '@/components/ShareSolvesOffer';
import { TierBadge } from '@/components/TierBadge';
import { PackCard } from '@/components/PackCard';
import { StreakStrip } from '@/components/StreakStrip';
import { useApp } from '@/stores/AppStore';
import { helpGiven, LEVEL_NAME, type BestWord } from '@/game/bestWord';
import { metWhen, type Remembered } from '@/game/remembered';
import type { Teaser } from '@/game/teasers';
import { QuizCard } from '@/components/QuizStatus';
import { shareMessage } from '@/shareMessage';
import { rarityOf } from '@/data/rarity';
import { maybeUnknown } from '@/data/retention';
import { noteSaid, sendReports } from '@/reports/store';
import { select } from '@/theme/haptics';
import type { Puzzle, PuzzleCompletion, Solve } from '@/types/models';

export interface RecapWord {
  word: string;
  definition: string;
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
  /** Mastered before this puzzle, which a solve never undoes. */
  already?: boolean;
  /** How it was solved, or undefined on a replay. */
  how?: Solve;
}

/** Words that need work come first: those are the definitions to read. */
const HOW: Record<Solve, { label: string; color: string; order: number }> = {
  revealed: { label: 'Revealed', color: colors.redLight, order: 0 },
  crossings: { label: 'Filled by crossings', color: masteryColor.new, order: 3 },
  helped: { label: 'Mostly from crossings', color: masteryColor.learning, order: 1.5 },
  struggled: { label: 'Took some work', color: masteryColor.learning, order: 1 },
  // Said of the solve. "Nearly there" read as a level, and beside a word already
  // mastered as a contradiction.
  partly: { label: 'Got there in the end', color: masteryColor.familiar, order: 2 },
  cold: { label: 'Knew it', color: masteryColor.strong, order: 4 },
  sight: { label: 'Mastered on sight', color: colors.masteryMasteredLight, order: 5 },
};

/** A solve that might make someone wonder why a word is still mastered. */
const KEPT_IN_SPITE: Solve[] = ['partly', 'helped', 'struggled', 'crossings'];

/** Where we may have given too little credit, and too much. */
const UNSURE: Solve[] = ['struggled', 'helped', 'crossings', 'partly'];
const CREDITED: Solve[] = ['sight', 'cold', 'partly'];

/** On sight, yet not mastered: it had been in front of them too recently. The card has
 *  to say so, or it looks like a mistake beside the new words that were. */
const heldBack = (w: RecapWord) => w.how === 'sight' && !!w.waits;

/** "TERSE, LUCID and 3 more" */
function names(words: RecapWord[]): string {
  const shown = words.slice(0, 3).map((w) => w.word);
  const rest = words.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} and ${rest} more` : shown.join(', ');
}

interface CompletionSheetProps {
  visible: boolean;
  puzzleId: string;
  name: string;
  durationSeconds: number;
  hints: number;
  assisted: boolean;
  expert: boolean;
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
  /** On a synonym Sunday, the answers that shared a clue. */
  theme?: Puzzle['theme'];
  streak: number;
  /** The missed day this solve won back. */
  rescued?: string;
  /** How it went against the friend whose link opened this puzzle. */
  result?: string;
  /** What to play after this, if anything is waiting. */
  next?: { label: string; onPress: () => void };
  /** Offer the daily reminder here. */
  offerReminder?: boolean;
  /** When the next daily arrives, once there is none left to play today. */
  tomorrow?: string;
  /** Goes to a quiz of the words that are ready. */
  onQuiz: () => void;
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
  expert,
  words,
  difficulty,
  past,
  best,
  tease,
  remembered,
  theme,
  streak,
  rescued,
  result,
  next,
  tomorrow,
  offerReminder,
  onQuiz,
  onDone,
  onDismiss,
}: CompletionSheetProps) {
  const insets = useSafeAreaInsets();
  const { streak: { earnedToday }, markGuessed, markKnown, recallWord, amendResult, collectedWords, settings } = useApp();
  const levelOf = new Map(collectedWords.map((w) => [w.word, w.mastery]));
  /** Said to have come back, but known all along. */
  const [knewIt, setKnewIt] = useState(!!past?.result?.knewIt);
  const [guessed, setGuessed] = useState<string[]>(past?.result?.guessed ?? []);
  const [known, setKnown] = useState<string[]>(past?.result?.known ?? []);
  /** Our reading of a word was wrong, and they told us. */
  const correct = (word: string, knew: boolean) => {
    const said = { known: knew ? [...known, word] : known, guessed: knew ? guessed : [...guessed, word] };
    setKnown(said.known);
    setGuessed(said.guessed);
    amendResult(puzzleId, said);
    (knew ? markKnown : markGuessed)(word);
    void noteSaid(puzzleId, said).then(() => (settings.shareSolves ? sendReports() : undefined));
  };
  const [copied, setCopied] = useState(false);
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

  const markStyle = useAnimatedStyle(() => ({
    transform: [{ scale: mark.value }],
    opacity: mark.value === 0 ? 0 : 1,
  }));

  const [back, ...alsoBack] = remembered.filter((r) => !guessed.includes(r.word));
  // Not one they have just owned up to guessing, nor the one celebrated above.
  const top = best.find((b) => !b.vocab || (!guessed.includes(b.vocab) && b.vocab !== back?.word));
  const newCount = words.filter((w) => w.isNew).length;
  // Theme words lead within each group; sorting keeps their order.
  const ordered = [...words].sort((a, b) => (a.how && b.how ? HOW[a.how].order - HOW[b.how].order : 0));
  const sight = words.filter((w) => w.how === 'sight' && !w.waits && !w.already && !guessed.includes(w.word));
  const knew = words.filter((w) => (w.how === 'cold' || heldBack(w)) && !w.already && !guessed.includes(w.word));
  const work = ordered.filter(
    (w) =>
      !known.includes(w.word) &&
      (guessed.includes(w.word) || w.how === 'revealed' || (w.how === 'struggled' && maybeUnknown(w.word) && !w.relative)),
  );
  const untested = words.filter((w) => w.how === 'crossings' && !known.includes(w.word) && !w.relative && !w.already);
  const already = words.filter((w) => w.already && w.how !== 'revealed' && !work.includes(w));

  const onShare = async () => {
    select();
    const teasers = tease({ cold: top?.id, back: back?.word });
    const message = buildShareText({
      name, durationSeconds, hints, assisted, expert, streak, difficulty, teasers,
      link: challengeLink(puzzleId, durationSeconds, expert, teasers[0]?.id),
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
          bounces={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 6 }}
        >
          <View style={styles.hero}>
            <Animated.View style={[styles.badge, shadows.gold, markStyle]}>
              <Text style={styles.badgeMark}>◆</Text>
            </Animated.View>
            <Text style={styles.title}>Solved</Text>
            <Text style={styles.subtitle}>
              {name}
              {/* "Expert 5" and "Medium 9×9 #5" have said it. */}
              {name.startsWith(difficulty) ? '' : expert ? ' · Expert clues' : ` · ${difficulty}`}
              {hints === 0 && !assisted ? ' · no hints' : ''}
              {past ? ` · ${solvedOn(past)}` : ''}
            </Text>
          </View>

          {back && (
            <View style={[styles.best, styles.back]} accessible>
              <Text style={[styles.bestLabel, { color: colors.mint }]}>IT CAME BACK TO YOU</Text>
              <FitWord word={back.word} style={styles.bestWord} />
              <Text style={styles.bestFeat}>{metWhen(back.days)} This time you knew it.</Text>
              <Text style={styles.backNext}>
                {knewIt
                  ? "Mastered, then. Thanks for telling us."
                  : back.today
                  ? 'Take a quiz tomorrow to master it.'
                  : back.sight
                  ? "And now it's mastered."
                  : 'It moved up to Strong.'}
              </Text>
              {back.today && !knewIt && !past && (
                <Pressable
                  onPress={() => {
                    setKnewIt(true);
                    recallWord(back.word, true);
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
                  Also back: {alsoBack.slice(0, 3).map((r) => r.word).join(', ')}
                  {alsoBack.length > 3 ? ` and ${alsoBack.length - 3} more` : ''}
                </Text>
              )}
            </View>
          )}
          {top && (
            <View style={styles.best} accessible>
              <Text style={styles.bestLabel}>
                YOUR BEST WORD · {(top.vocab && rarityOf(top.vocab) === 'Arcane' ? 'arcane' : LEVEL_NAME[top.level]).toUpperCase()}
              </Text>
              <FitWord word={top.word} style={styles.bestWord} />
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
          {earnedToday && !past && (
            <Text style={[styles.versus, { color: colors.masteryNew }]}>
              {streak} days! You earned a streak saver.
            </Text>
          )}

          <View style={styles.statsRow}>
            <Stat value={fmtDuration(durationSeconds)} label="Time" tint={colors.text} />
            <Stat value={String(words.length)} label={words.some((w) => rarityOf(w.word) === 'Arcane') ? 'Vocab words' : 'SAT words'} tint={colors.yellow} />
            <Stat value={`${streak}`} label="Day streak" tint={colors.orange} />
          </View>




          <View style={styles.pills}>
            <Pressable
              style={({ pressed }) => [styles.pill, styles.sharePill, pressed && { opacity: 0.8 }]}
              onPress={onShare}
              accessibilityRole="button"
              accessibilityLabel="Share your result"
            >
              <Ionicons name="share-outline" size={17} color={colors.yellow} />
              <Text style={styles.shareText}>{copied ? 'Copied' : 'Share'}</Text>
            </Pressable>
            {next && (
              <Pressable
                style={({ pressed }) => [styles.pill, styles.nextPill, pressed && { opacity: 0.8 }]}
                onPress={next.onPress}
                accessibilityRole="button"
              >
                <Ionicons name="play" size={15} color={colors.mint} />
                <Text style={styles.nextText} numberOfLines={1}>{next.label}</Text>
              </Pressable>
            )}
          </View>

          {/* Shown once ever, so it can afford the good spot. */}
          {offerReminder && <ReminderOffer />}
          {!past && (
            <>
              <ShareSolvesOffer />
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
                  <Text style={styles.themeWord}>{w.word}</Text>  {w.note}
                </Text>
              ))}
            </View>
          )}

          {words.length > 0 && (
            <>
              <View style={styles.recapHeader}>
                <Text style={styles.sectionLabel}>WORDS FROM THIS PUZZLE</Text>
                {newCount > 0 && !past && (
                  <Text style={styles.newSummary}>
                    {newCount} new to your collection
                  </Text>
                )}
              </View>

              {words.some((w) => w.how) && (
                <View style={styles.read}>
                  {sight.length > 0 && (
                    <Text style={styles.readLine}>
                      <Text style={{ color: colors.masteryMasteredLight }}>Mastered on sight: </Text>
                      {names(sight)}
                    </Text>
                  )}
                  {already.length > 0 && (
                    <Text style={styles.readLine}>
                      <Text style={{ color: colors.masteryMasteredLight }}>Already mastered: </Text>
                      {names(already)}
                    </Text>
                  )}
                  {knew.length > 0 && (
                    <Text style={styles.readLine}>
                      <Text style={{ color: masteryColor.strong }}>You knew these cold: </Text>
                      {names(knew)}
                    </Text>
                  )}
                  {work.length > 0 && (
                    <Text style={styles.readLine}>
                      <Text style={{ color: colors.orange }}>Worth another look: </Text>
                      {names(work)}
                    </Text>
                  )}
                  {untested.length > 0 && (
                    <Text style={styles.readLine}>
                      <Text style={{ color: masteryColor.new }}>Not tested, filled by crossings: </Text>
                      {names(untested)}
                    </Text>
                  )}
                  <Text style={styles.readWhy}>
                    Our best guess from how you filled each one in: the letters already there,
                    how often you came back to the clue, wrong tries, and whether you had met the
                    word in an earlier puzzle.
                  </Text>
                </View>
              )}

              {ordered.map((w, i) => (
                <Animated.View
                  key={w.word}
                  entering={FadeInDown.delay(300 + Math.min(i, 8) * 90).duration(320)}
                  style={styles.wordCard}
                >
                  <View style={styles.wordRow}>
                    <Text style={styles.word}>{w.word}</Text>
                    {levelOf.has(w.word) && (
                      <View style={styles.level}>
                        <TierBadge tier={levelOf.get(w.word)!} />
                      </View>
                    )}
                  </View>
                  {w.how && (
                    <Text
                      style={[
                        styles.how,
                        { color: guessed.includes(w.word) ? colors.orange : known.includes(w.word) || heldBack(w) ? HOW.cold.color : HOW[w.how].color },
                      ]}
                    >
                      {guessed.includes(w.word)
                        ? "We'll practice it"
                        : known.includes(w.word)
                        ? 'You know it'
                        : heldBack(w)
                        ? HOW.cold.label
                        : w.already && (w.how === 'sight' || w.how === 'cold')
                        ? 'Still got it'
                        : HOW[w.how].label}
                    </Text>
                  )}
                  {/* For a phrase, their own answer is the first part of the meaning. */}
                  <Text style={styles.definition}>
                    {w.phrase ? `${w.phrase.toLowerCase()}; ` : ''}
                    {w.definition}
                  </Text>
                  {(w.form || w.relative || (heldBack(w) && !past) || (w.already && KEPT_IN_SPITE.includes(w.how!))) && (
                    <Text style={styles.link}>
                      {[
                        w.form && `You solved ${w.form}.`,
                        w.already && KEPT_IN_SPITE.includes(w.how!) &&
                          (work.includes(w)
                            ? "You'd mastered this one before. It gave you trouble, so it's back in your cards."
                            : "You'd mastered this one before, and it stays mastered."),
                        heldBack(w) && !past &&
                          "You got this one on sight, but you'd seen it not long before. Take a quiz tomorrow to master it.",
                        w.relative && `You've mastered ${w.relative}, so this one starts at Strong.`,
                      ].filter(Boolean).join(' ')}
                    </Text>
                  )}
                  {/* Only on a first meeting, and only until they have said. */}
                  {w.isNew && !past && w.how && !guessed.includes(w.word) && !known.includes(w.word) && (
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
                            <Text style={styles.guessText}>{knew ? 'I know this one' : 'I guessed this one'}</Text>
                          </Pressable>
                        ))}
                    </View>
                  )}
                </Animated.View>
              ))}
            </>
          )}

          {/* Not these words: their meanings are right above. */}
          <QuizCard onQuiz={onQuiz} earlier={!past} />

          {!past && (
            <View style={styles.week}>
              <StreakStrip />
            </View>
          )}
          {tomorrow && !past && <Text style={styles.tomorrow}>{tomorrow}</Text>}
        </ScrollView>

        <View style={styles.actions}>
          {past && <Button label="See the grid" variant="secondary" onPress={onDismiss} style={{ flex: 1 }} />}
          <Button label="Done" onPress={onDone} style={{ flex: 1 }} />
        </View>
      </View>
    </Modal>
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
    ...StyleSheet.absoluteFillObject,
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
    borderColor: 'rgba(255,229,102,0.22)',
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.16)',
    marginBottom: 14,
  },
  hero: {
    alignItems: 'center',
  },
  badge: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(255,229,102,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,229,102,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeMark: {
    fontSize: 24,
    color: colors.yellow,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 30,
    color: colors.text,
    marginTop: 12,
    letterSpacing: 0.5,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 12.5,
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
    backgroundColor: 'rgba(168,85,247,0.14)',
  },
  back: { borderColor: 'rgba(52,211,153,0.45)', backgroundColor: 'rgba(52,211,153,0.12)' },
  backNext: { fontFamily: fonts.body, fontSize: 13.5, color: 'rgba(255,255,255,0.75)', marginTop: 3, textAlign: 'center' },
  bestLabel: {
    fontFamily: fonts.bodyExtra,
    fontSize: 11.5,
    letterSpacing: 0.8,
    color: colors.masteryMasteredLight,
  },
  bestWord: { textAlign: 'center', fontFamily: fonts.display, fontSize: 27, color: colors.text, marginTop: 4, letterSpacing: 1 },
  bestClue: { fontFamily: fonts.serif, fontSize: 15.5, lineHeight: 21, color: colors.text, textAlign: 'center', marginTop: 2 },
  bestFeat: { fontFamily: fonts.bodyBold, fontSize: 14.5, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  versus: {
    fontFamily: fonts.bodyExtra,
    fontSize: 16,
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
    fontSize: 19,
  },
  statLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 0.4,
    marginTop: 3,
  },
  shareText: {
    fontFamily: fonts.bodyExtra,
    fontSize: 14,
    color: colors.yellow,
  },
  nextText: { flex: 1, fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.text },
  tomorrow: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 12,
  },
  pills: { flexDirection: 'row', gap: 8, marginTop: 14 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: radius.button,
    borderWidth: 1,
  },
  sharePill: {
    flexGrow: 1,
    borderColor: 'rgba(255,229,102,0.35)',
    backgroundColor: colors.surface,
  },
  nextPill: {
    flexGrow: 2,
    flexShrink: 1,
    borderColor: 'rgba(52,211,153,0.35)',
    backgroundColor: 'rgba(52,211,153,0.1)',
  },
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
  wordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  word: {
    fontFamily: fonts.display,
    fontSize: 17,
    color: colors.yellow,
    letterSpacing: 0.4,
  },
  level: { marginLeft: 'auto' },
  how: {
    marginTop: 1,
    fontFamily: fonts.bodyExtra,
    fontSize: 12.5,
  },
  guess: { alignSelf: 'flex-start', marginTop: 8 },
  link: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 6 },
  correct: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18 },
  guessText: {
    fontFamily: fonts.bodyBold,
    fontSize: 12.5,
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
  themeTitle: { fontFamily: fonts.bodyExtra, fontSize: 16, color: colors.yellow },
  themeLine: {
    marginTop: 9,
    fontFamily: fonts.body,
    fontSize: 14.5,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.85)',
  },
  themeWord: { fontFamily: fonts.bodyExtra, color: colors.text },
  readLine: {
    fontFamily: fonts.bodyBold,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.text,
  },
  readWhy: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.textMuted,
  },
  definition: {
    fontFamily: fonts.serifItalic,
    fontSize: 14,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 5,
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
