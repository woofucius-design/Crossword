import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenBackground } from '@/components/ScreenBackground';
import { Grid, computeCellSize, type CellRenderState } from '@/components/crossword/Grid';
import { Keyboard } from '@/components/crossword/Keyboard';
import { ClueBar } from '@/components/crossword/ClueBar';
import { HintSheet, type Hint } from '@/components/crossword/HintSheet';
import { CollectionToast } from '@/components/crossword/CollectionToast';
import { CompletionSheet, type RecapWord } from '@/components/crossword/CompletionSheet';
import { colors, maxContentWidth, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { durations } from '@/theme/animations';
import { getPuzzle, puzzleTitle } from '@/data/puzzles';
import { clearGame, loadGame, saveGame } from '@/data/savedGames';
import { clueOrder, isFull, isWordCorrect, keyOf, wordCells } from '@/game/logic';
import { activeWordOf, useGame } from '@/game/useGame';
import { useClock } from '@/game/useClock';
import { fmtClock, localISODate } from '@/data/dates';
import { useApp } from '@/stores/AppStore';
import { useAndroidBack } from '@/hooks/useAndroidBack';
import { rippleLight } from '@/theme/platform';
import { puzzleSolved, vocabCollected, wordSolved } from '@/theme/haptics';
import type { Puzzle, PuzzleWord, SavedGame } from '@/types/models';

/** Cells stop growing past a comfortable thumb target. */
const MAX_CELL = 44;
/** From here up the clue list sits beside the grid instead of under it. */
const WIDE = 860;

/** A mouse and keyboard are attached, so the on-screen keys are just clutter. */
const HAS_KEYBOARD =
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

/**
 * How long to hold the finished grid before the summary slides up. Tied to
 * the word-ripple so the last word visibly finishes flashing first: the win
 * should read as earned by the grid, not interrupted by a sheet.
 */
const SUMMARY_DELAY = durations.wordRippleFlash + 400;

/** Loads any unfinished game before mounting the board, so play resumes
 *  exactly where it stopped. */
export default function PuzzleScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const { hydrated } = useApp();
  const puzzle = useMemo(() => getPuzzle(date ?? ''), [date]);
  const [loaded, setLoaded] = useState<{ date: string; game: SavedGame | null }>();

  useEffect(() => {
    let live = true;
    void loadGame(puzzle.date).then((game) => {
      if (live) setLoaded({ date: puzzle.date, game });
    });
    return () => {
      live = false;
    };
  }, [puzzle.date]);

  if (!hydrated || loaded?.date !== puzzle.date) {
    return <ScreenBackground floatingWords={false}>{null}</ScreenBackground>;
  }
  return <Board key={puzzle.date} puzzle={puzzle} saved={loaded.game} />;
}

function Board({ puzzle, saved }: { puzzle: Puzzle; saved: SavedGame | null }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { profile, collectWord, collectedWords, recordCompletion } = useApp();

  const [game, dispatch] = useGame(puzzle, saved);
  const { letters, cursor, wrong, revealed, hints, solved } = game;
  const clock = useClock(saved?.seconds ?? 0, !solved);

  const [fresh, setFresh] = useState<string[]>(saved?.fresh ?? []);
  const [toastWord, setToastWord] = useState<PuzzleWord | null>(null);
  const [showHints, setShowHints] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [reclued, setReclued] = useState<string[]>([]);

  const active = activeWordOf(puzzle, cursor);
  // Most keystrokes finish no word. Keeping the same Set then lets the clue
  // lists skip rendering, which is most of the cost of a key press.
  const correctRef = useRef<Set<string>>(new Set());
  const correct = useMemo(() => {
    const now = puzzle.words.filter((w) => isWordCorrect(w, letters)).map((w) => w.id);
    const before = correctRef.current;
    if (now.length !== before.size || now.some((id) => !before.has(id))) {
      correctRef.current = new Set(now);
    }
    return correctRef.current;
  }, [puzzle, letters]);
  const progress = correct.size / puzzle.words.length;
  const stuck = !solved && isFull(puzzle, letters);

  // ── Layout ──────────────────────────────────────────────────
  const wide = width >= WIDE;
  const big = puzzle.size.cols > 11;
  const gutter = big ? 4 : spacing.screen;
  const cellSize = Math.min(
    computeCellSize(Math.min(width, maxContentWidth) - gutter * 2, puzzle.size.cols),
    // Beside the clues the grid can only be as tall as the window.
    wide ? computeCellSize(height - (HAS_KEYBOARD ? 190 : 360), puzzle.size.rows) : MAX_CELL,
    MAX_CELL,
  );

  // Keep the cursor's row on screen: on small phones the bottom of a big
  // grid sits behind the keyboard.
  const scroller = useRef<ScrollView>(null);
  const view = useRef({ top: 0, height: 0, grid: 0 });
  useEffect(() => {
    const { top, height: visible, grid: gridTop } = view.current;
    if (!visible) return;
    const rowTop = gridTop + cursor.row * (cellSize + 2);
    const rowBottom = rowTop + cellSize * 1.5;
    if (rowTop < top) scroller.current?.scrollTo({ y: Math.max(0, rowTop - cellSize) });
    else if (rowBottom > top + visible) scroller.current?.scrollTo({ y: rowBottom - visible });
  }, [cursor.row, cellSize]);

  // ── Newly finished words ────────────────────────────────────
  const [ripples, setRipples] = useState<
    Record<string, { key: number; delay: number; vocab: boolean }>
  >({});
  const seen = useRef(correct);
  useEffect(() => {
    const done = puzzle.words.filter((w) => correct.has(w.id) && !seen.current.has(w.id));
    seen.current = correct;
    if (done.length === 0) return;

    const stamp = Date.now();
    setRipples((prev) => {
      const next = { ...prev };
      for (const w of done) {
        wordCells(w).forEach((c, i) => {
          next[keyOf(c)] = {
            key: stamp,
            delay: i * durations.wordRipplePerCell,
            vocab: w.isSATVocab,
          };
        });
      }
      return next;
    });

    const added = done.filter(
      (w) => w.isSATVocab && !collectedWords.some((c) => c.word === w.answer),
    );
    for (const w of added) collectWord(w, puzzle.date);
    if (added.length > 0) setFresh((f) => [...f, ...added.map((w) => w.answer)]);

    // One cue per event: stacked, these read as a single muddy buzz.
    if (solved) puzzleSolved();
    else if (added.length > 0) {
      vocabCollected();
      setToastWord(added[0]);
    } else wordSolved();
    // Reacts to words becoming correct; everything else is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [correct]);

  // ── Saving ──────────────────────────────────────────────────
  const untouched = useRef(letters);
  const save = useCallback(() => {
    // A board nobody has typed on has nothing to say about the saved game.
    if (letters === untouched.current) return;
    if (solved || Object.keys(letters).length === 0) return clearGame(puzzle.date);
    saveGame(puzzle.date, { letters, seconds: clock.current, hints, revealed, fresh });
  }, [solved, letters, hints, revealed, fresh, puzzle.date, clock]);
  useEffect(save, [save]);

  // Leaving mid-thought still has to bank the seconds since the last letter.
  const latestSave = useRef(save);
  latestSave.current = save;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') latestSave.current();
    });
    return () => {
      sub.remove();
      latestSave.current();
    };
  }, []);

  // A puzzle begun at 23:50 and finished after midnight counts for both days.
  const openedOn = useRef(localISODate());

  // ── Finish ──────────────────────────────────────────────────
  const freshNow = useRef(fresh);
  freshNow.current = fresh;
  useEffect(() => {
    if (!solved) return;
    setToastWord(null);
    // Recorded now rather than when the sheet closes, so a solve survives
    // the app being killed on the summary.
    recordCompletion({
      puzzleDate: puzzle.date,
      puzzleNumber: puzzle.number,
      durationSeconds: clock.current,
      wordsCollected: freshNow.current.length,
      hints,
      completedAt: new Date().toISOString(),
      days: [...new Set([openedOn.current, localISODate()])],
    });
    const id = setTimeout(() => setShowSummary(true), SUMMARY_DELAY);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solved]);

  // Theme words first: they are what the puzzle was built around.
  const recapWords = useMemo<RecapWord[]>(
    () =>
      puzzle.words
        .filter((w) => w.isSATVocab)
        .sort((a, b) => Number(!!b.isMarquee) - Number(!!a.isMarquee))
        .map((w) => ({
          word: w.answer,
          definition: w.definition || w.clue,
          isNew: fresh.includes(w.answer),
        })),
    [puzzle, fresh],
  );

  // ── Input ───────────────────────────────────────────────────
  const onCellPress = useCallback(
    (row: number, col: number) => dispatch({ type: 'tap', pos: { row, col } }),
    [dispatch],
  );
  const onSelectWord = useCallback(
    (word: PuzzleWord) => dispatch({ type: 'select', word }),
    [dispatch],
  );
  const onKey = useCallback(
    (letter: string) => dispatch({ type: 'type', letter }),
    [dispatch],
  );
  const onDelete = useCallback(() => dispatch({ type: 'erase' }), [dispatch]);
  const dismissToast = useCallback(() => setToastWord(null), []);

  const onHint = (hint: Hint) => {
    setShowHints(false);
    if (hint === 'reclue') setReclued((r) => [...r, active.id]);
    else if (hint === 'check') dispatch({ type: 'check' });
    else dispatch({ type: 'reveal', scope: hint });
  };

  const sheetOpen = showHints || showSummary;
  useEffect(() => {
    if (Platform.OS !== 'web' || sheetOpen) return;
    // Capture phase, and no lingering focus: a clicked square would otherwise
    // keep DOM focus and swallow Space and Enter as clicks on itself.
    const dropFocus = () =>
      setTimeout(() => (document.activeElement as HTMLElement | null)?.blur?.());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const arrows: Record<string, [number, number]> = {
        ArrowUp: [-1, 0],
        ArrowDown: [1, 0],
        ArrowLeft: [0, -1],
        ArrowRight: [0, 1],
      };
      if (/^[a-z]$/i.test(e.key)) dispatch({ type: 'type', letter: e.key.toUpperCase() });
      else if (e.key === 'Backspace') dispatch({ type: 'erase' });
      else if (e.key === ' ') dispatch({ type: 'turn' });
      else if (e.key === 'Tab') dispatch({ type: 'step', by: e.shiftKey ? -1 : 1 });
      else if (arrows[e.key]) {
        const [dRow, dCol] = arrows[e.key];
        dispatch({ type: 'move', dRow, dCol });
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('mouseup', dropFocus);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('mouseup', dropFocus);
    };
  }, [dispatch, sheetOpen]);

  const leave = useCallback(() => {
    // Opened from a link there is nothing to go back to.
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/home');
  }, [router]);

  useAndroidBack(
    useCallback(() => {
      // The sheets are Modals and handle back themselves.
      leave();
      return true;
    }, [leave]),
  );

  // ── Render ──────────────────────────────────────────────────
  const cellStates = useMemo(() => {
    const inWord = new Set(wordCells(active).map(keyOf));
    const states: Record<string, CellRenderState> = {};
    puzzle.solution.forEach((line, r) =>
      line.forEach((ch, c) => {
        const key = `${r},${c}`;
        states[key] = {
          letter: letters[key] ?? '',
          isBlack: ch === '#',
          isSelected: cursor.row === r && cursor.col === c,
          isWordHighlight: inWord.has(key),
          isWrong: wrong.includes(key),
          isRevealed: revealed.includes(key),
          number: puzzle.cells[key]?.number,
          popKey: game.pops[key] ?? 0,
          rippleKey: ripples[key]?.key ?? 0,
          rippleDelay: ripples[key]?.delay ?? 0,
          rippleVocab: ripples[key]?.vocab ?? false,
        };
      }),
    );
    return states;
  }, [puzzle, letters, cursor, active, wrong, revealed, game.pops, ripples]);

  const columns = useMemo(() => {
    const order = clueOrder(puzzle);
    return (['across', 'down'] as const).map((d) => ({
      title: d.toUpperCase(),
      words: order.filter((w) => w.direction === d),
    }));
  }, [puzzle]);
  const clueLists = (
    <View style={styles.clueColumns}>
      {columns.map((col) => (
        <ClueColumn
          key={col.title}
          title={col.title}
          words={col.words}
          activeId={active.id}
          correct={correct}
          onSelect={onSelectWord}
        />
      ))}
    </View>
  );

  const clueBar = (
    <ClueBar
      word={active}
      extraClue={reclued.includes(active.id) ? active.altClue : undefined}
      onTurn={() => dispatch({ type: 'turn' })}
      onStep={(by) => dispatch({ type: 'step', by })}
    />
  );

  const grid = (
    <Grid
      rows={puzzle.size.rows}
      cols={puzzle.size.cols}
      cellSize={cellSize}
      states={cellStates}
      onCellPress={onCellPress}
    />
  );

  const status = stuck ? (
    <Pressable
      style={styles.stuck}
      onPress={() => dispatch({ type: 'check' })}
      disabled={wrong.length > 0}
      accessibilityRole="button"
    >
      <Text style={styles.stuckText}>
        {wrong.length > 0
          ? `${wrong.length} ${wrong.length === 1 ? 'letter needs' : 'letters need'} another look.`
          : "So close. The grid is full, but something's off."}
      </Text>
      {wrong.length === 0 && <Text style={styles.stuckCta}>Check it</Text>}
    </Pressable>
  ) : null;

  return (
    <ScreenBackground floatingWords={false} maxWidth={wide ? 1120 : undefined}>
      <View style={{ flex: 1, paddingTop: insets.top + 4 }}>
        <View style={styles.header}>
          <Pressable
            onPress={leave}
            hitSlop={12}
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {puzzleTitle(puzzle)} #{puzzle.number}
            </Text>
            <Text style={styles.headerDate}>
              {correct.size} of {puzzle.words.length} words
            </Text>
          </View>
          {solved ? (
            <Pressable
              style={styles.solvedChip}
              onPress={() => setShowSummary(true)}
              accessibilityRole="button"
              accessibilityLabel="Show puzzle summary"
              hitSlop={8}
            >
              <Text style={styles.solvedText}>✓ {fmtClock(clock.current)}</Text>
            </Pressable>
          ) : (
            <>
              <ClockChip clock={clock} />
              <Pressable
                onPress={() => setShowHints(true)}
                hitSlop={8}
                style={styles.iconButton}
                accessibilityRole="button"
                accessibilityLabel="Hints"
              >
                <Ionicons name="bulb-outline" size={22} color={colors.yellow} />
              </Pressable>
            </>
          )}
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
        </View>

        {wide ? (
          <View style={styles.wideRow}>
            <View style={{ gap: 12 }}>
              {clueBar}
              {status}
              {grid}
            </View>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }}>
              {clueLists}
            </ScrollView>
          </View>
        ) : (
          <>
            <View style={styles.clueBarPinned}>{clueBar}</View>
            <ScrollView
              ref={scroller}
              onLayout={(e) => (view.current.height = e.nativeEvent.layout.height)}
              onScroll={(e) => (view.current.top = e.nativeEvent.contentOffset.y)}
              scrollEventThrottle={32}
              contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 16 }}
              showsVerticalScrollIndicator={false}
            >
              {status}
              <View onLayout={(e) => (view.current.grid = e.nativeEvent.layout.y)}>{grid}</View>
              <View style={{ paddingHorizontal: big ? 10 : 0 }}>{clueLists}</View>
            </ScrollView>
          </>
        )}

        {!HAS_KEYBOARD && !solved && (
          <View style={[styles.keyboardWrap, { paddingBottom: Math.max(insets.bottom, 8) }]}>
            <Keyboard onKey={onKey} onDelete={onDelete} />
          </View>
        )}

        {toastWord && !sheetOpen && (
          <CollectionToast key={toastWord.id} word={toastWord} onDismiss={dismissToast} />
        )}

        <HintSheet
          visible={showHints}
          canReclue={!!active.altClue && !reclued.includes(active.id)}
          onPick={onHint}
          onClose={() => setShowHints(false)}
        />

        <CompletionSheet
          visible={showSummary}
          title={puzzleTitle(puzzle)}
          puzzleNumber={puzzle.number}
          durationSeconds={clock.current}
          hints={hints}
          words={recapWords}
          streak={profile.streak}
          onReview={() => {
            setShowSummary(false);
            // Back down to the tabs already underneath; replace would stack a
            // second copy of them on every solve.
            router.dismissTo({
              pathname: '/(tabs)/review',
              params: { focus: recapWords.map((w) => w.word).join(',') },
            });
          }}
          onDone={() => {
            setShowSummary(false);
            leave();
          }}
          onDismiss={() => setShowSummary(false)}
        />
      </View>
    </ScreenBackground>
  );
}

/** Ticks on its own so the seconds never re-render the grid. */
function ClockChip({ clock }: { clock: React.MutableRefObject<number> }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, []);
  return <Text style={styles.clock}>{fmtClock(clock.current)}</Text>;
}

const ClueColumn = React.memo(function ClueColumn({
  title,
  words,
  activeId,
  correct,
  onSelect,
}: {
  title: string;
  words: PuzzleWord[];
  activeId: string;
  correct: Set<string>;
  onSelect: (w: PuzzleWord) => void;
}) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.clueColTitle}>{title}</Text>
      {words.map((w) => (
        <ClueRow
          key={w.id}
          word={w}
          active={w.id === activeId}
          done={correct.has(w.id)}
          onSelect={onSelect}
        />
      ))}
    </View>
  );
});

const ClueRow = React.memo(function ClueRow({
  word,
  active,
  done,
  onSelect,
}: {
  word: PuzzleWord;
  active: boolean;
  done: boolean;
  onSelect: (w: PuzzleWord) => void;
}) {
  return (
    <Pressable
      onPress={() => onSelect(word)}
      android_ripple={rippleLight()}
      style={[styles.clueRow, active && styles.clueRowActive]}
    >
      <Text style={[styles.clueNum, word.isSATVocab && { color: colors.yellow }]}>
        {word.number}
      </Text>
      <Text
        style={[
          styles.clueText,
          active && { color: colors.text },
          done && styles.clueTextDone,
        ]}
      >
        {word.clue}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.screen,
    paddingBottom: 8,
  },
  iconButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: fonts.display, fontSize: 16, color: colors.text },
  headerDate: { fontFamily: fonts.body, fontSize: 12.5, color: 'rgba(255,255,255,0.6)' },
  clock: {
    fontFamily: fonts.displayMedium,
    fontSize: 15,
    color: colors.text,
    minWidth: 44,
    textAlign: 'right',
  },
  solvedChip: {
    backgroundColor: 'rgba(52,211,153,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.4)',
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  solvedText: { fontFamily: fonts.bodyExtra, fontSize: 13, color: colors.mint },
  progressTrack: {
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.06)',
    marginHorizontal: spacing.screen,
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: { height: 3, backgroundColor: colors.mint },
  stuck: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: 'rgba(255,107,53,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,107,53,0.4)',
    borderRadius: radius.card,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 8,
  },
  stuckText: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 13.5, color: colors.text },
  stuckCta: { fontFamily: fonts.bodyExtra, fontSize: 13.5, color: colors.yellow },
  wideRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 28,
    paddingHorizontal: spacing.screen,
    paddingTop: 6,
  },
  clueColumns: { flexDirection: 'row', gap: 14, marginTop: 14 },
  clueColTitle: {
    fontFamily: fonts.bodyExtra,
    fontSize: 12.5,
    color: colors.yellow,
    letterSpacing: 0.9,
    marginBottom: 4,
  },
  clueRow: {
    flexDirection: 'row',
    gap: 7,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  clueRowActive: { backgroundColor: colors.surface },
  clueNum: {
    fontFamily: fonts.display,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted,
    minWidth: 18,
  },
  clueText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 13.5,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.72)',
  },
  clueTextDone: { textDecorationLine: 'line-through', color: 'rgba(255,255,255,0.35)' },
  clueBarPinned: { paddingHorizontal: spacing.screen, paddingBottom: 8 },
  keyboardWrap: {
    paddingTop: 8,
    paddingHorizontal: 6,
    backgroundColor: 'rgba(13,27,42,0.94)',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
