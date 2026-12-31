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
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Difficulty } from '@/components/Difficulty';
import { ScreenBackground } from '@/components/ScreenBackground';
import { Grid, computeCellSize, type CellRenderState } from '@/components/crossword/Grid';
import { Keyboard } from '@/components/crossword/Keyboard';
import { ClueBar } from '@/components/crossword/ClueBar';
import { VocabFirst } from '@/components/crossword/VocabFirst';
import { WordsDone } from '@/components/crossword/WordsDone';
import { LevelSheet } from '@/components/crossword/LevelSheet';
import { HintSheet, type Hint } from '@/components/crossword/HintSheet';
import { CollectionToast } from '@/components/crossword/CollectionToast';
import { CompletionSheet, type RecapWord } from '@/components/crossword/CompletionSheet';
import { colors, column, maxContentWidth, radius, spacing } from '@/theme/tokens';
import { fonts } from '@/theme/typography';
import { durations } from '@/theme/animations';
import { parseChallenge, versus } from '@/data/share';
import { dailyId, dims, getPuzzle, nextUp, openableId, satCount, sizeLabel, tagOf, tomorrowsPuzzle } from '@/data/puzzles';
import { isBuilt } from '@/data/built';
import { clearGame, gridOf, loadGame, onGames, putDown, saveGame } from '@/data/savedGames';
import {
  clueOrder,
  isFull,
  isWordCorrect,
  answerSize,
  isWordFilled,
  standing,
  vocabTag,
  keyOf,
  wordCells,
} from '@/game/logic';
import { activeWordOf, isWordKnown, useGame } from '@/game/useGame';
import { useClock } from '@/game/useClock';
import { fmtClock, localISODate, untilTomorrow } from '@/data/dates';
import { useSolveReport } from '@/reports/useSolveReport';
import { useApp } from '@/stores/AppStore';
import { useAnother } from '@/hooks/useOwnPuzzle';
import { useAndroidBack } from '@/hooks/useAndroidBack';
import { rippleLight } from '@/theme/platform';
import { puzzleSolved, vocabCollected, wordSolved } from '@/theme/haptics';
import type { Puzzle, PuzzleCompletion, PuzzleWord, SavedGame } from '@/types/models';
import { bestWords } from '@/game/bestWord';
import { newIn } from '@/data/levels';
import { learnedHere, rememberedWords } from '@/game/remembered';
import { applySolve, headStart, metLately, TIERS, waitsForMorning } from '@/data/retention';
import { canRescue, streakAfter, weekday } from '@/data/rescue';
import { stickingPoint, teasers } from '@/game/teasers';
import { howSolved, misspelledAs, mostlyTheirs } from '@/game/evidence';
import { closeTo } from '@/navigation';
import { HAS_KEYBOARD } from '@/theme/platform';

/** Cells stop growing past a comfortable thumb target; minis get roomier ones. */
const maxCell = (cols: number) => (cols < 11 ? 52 : 44);
/** From here up the clue list sits beside the grid instead of under it. */
const WIDE = 860;

/** Delay per diagonal of the wave that crosses the grid on a solve. */
const WAVE_STEP = 30;

/** Border and padding around the squares. */
const GRID_EDGE = 8;

/** What a hint adds: behind an Expert clue, the plain one. A phrase has no plainer
 *  clue, so its help is the meaning, and that it is more than one word. */
function easierClue(w: PuzzleWord, expert: boolean): string | undefined {
  if (expert && w.phrase?.includes(' ')) return `${w.altClue} (${w.phrase.split(' ').length} words)`;
  return expert && w.expertClue ? w.clue : w.altClue;
}

/** Long enough to read a clue. */
const LOOK_AFTER = 1500;

/**
 * How long to hold the finished grid before the summary slides up: until the
 * wave has crossed it. The win should read as earned by the grid, not
 * interrupted by a sheet.
 */
const summaryDelay = (p: Puzzle) =>
  WAVE_STEP * (p.size.rows + p.size.cols - 2) + durations.wordRippleFlash + 250;

/** The ids of words passing a test. Most keystrokes change nothing here, and
 *  returning the same Set then lets the clue lists skip rendering. */
function useWordSet(puzzle: Puzzle, test: (w: PuzzleWord) => boolean): Set<string> {
  const last = useRef<Set<string>>(new Set());
  const now = puzzle.words.filter(test).map((w) => w.id);
  if (now.length !== last.current.size || now.some((id) => !last.current.has(id))) {
    last.current = new Set(now);
  }
  return last.current;
}

/** Loads any unfinished game before mounting the board, so play resumes
 *  exactly where it stopped. */
export default function PuzzleScreen() {
  const params = useLocalSearchParams<{ id: string; beat?: string; clues?: string; at?: string; ask?: string }>();
  const { hydrated, bank, addToBank, completionFor } = useApp();
  // Decided once per link: adding the puzzle to the bank below mustn't
  // change the answer.
  const target = useRef<{ from: string; id: string; expired: boolean }>();
  if (hydrated && target.current?.from !== (params.id ?? '')) {
    const from = params.id ?? '';
    target.current = { from, ...openableId(from, bank) };
  }
  const { id = '', expired = false } = target.current ?? {};
  const puzzle = useMemo(() => getPuzzle(id), [id]);
  // Opened from a friend's link, it's theirs to keep like any other daily.
  useEffect(() => {
    if (hydrated && puzzle.kind === 'daily') addToBank(puzzle.id);
  }, [hydrated, puzzle, addToBank]);
  const [loaded, setLoaded] = useState<{ id: string; game: SavedGame | null; n: number }>();

  /** Which loading the board may still save. */
  const current = useRef(0);
  useEffect(() => {
    let live = true;
    current.current = 0;
    const load = (n: number) =>
      void loadGame(puzzle).then((game) => {
        if (live) setLoaded({ id: puzzle.id, game, n });
      });
    load(0);
    // Played further, or finished, on another device since: carry on from there.
    const stop = onGames((ids) => {
      if (!ids.includes(puzzle.id)) return;
      // Whatever is on the board now is the older copy, and mustn't be saved over it.
      current.current = Date.now();
      load(current.current);
    });
    return () => {
      live = false;
      stop();
    };
  }, [puzzle]);

  // Also decided once: solving it on this visit mustn't swap the board.
  const visit = useRef<{ id: string; n: number; past?: PuzzleCompletion }>();
  /** Bumped by Play again, for a clean board on this visit. */
  const [round, setRound] = useState<{ visit?: object; n: number }>({ n: 0 });

  if (!hydrated || loaded?.id !== puzzle.id) {
    return <ScreenBackground floatingWords={false}>{null}</ScreenBackground>;
  }
  if (visit.current?.id !== puzzle.id || visit.current.n !== loaded.n) {
    visit.current = { id: puzzle.id, n: loaded.n, past: loaded.game ? undefined : completionFor(puzzle.id) };
  }
  const replays = round.visit === visit.current ? round.n : 0;
  return (
    <Board
      key={`${puzzle.id}:${loaded.n}:${replays}`}
      puzzle={puzzle}
      saved={replays ? null : loaded.game}
      past={replays ? undefined : visit.current.past}
      onAgain={() => setRound({ visit: visit.current, n: replays + 1 })}
      rival={expired ? undefined : parseChallenge(params.beat)}
      asked={expired ? undefined : params.at}
      asking={!expired && !!params.ask}
      expired={expired}
      mine={() => current.current === loaded.n}
    />
  );
}

function Board({
  puzzle,
  saved,
  past,
  onAgain,
  rival,
  asked,
  asking,
  expired,
  mine,
}: {
  puzzle: Puzzle;
  saved: SavedGame | null;
  /** False once another device's later copy has arrived to take this one's place. */
  mine: () => boolean;
  /** Solved before, with no replay under way: opens as the finished grid. */
  past?: PuzzleCompletion;
  onAgain: () => void;
  /** A friend's time, when their link opened this. */
  rival?: number;
  /** The clue their message asked, to open on. */
  asked?: string;
  /** A friend missed this one and needs this player's result. */
  asking: boolean;
  /** The link was for a daily that is no longer open, so this is today's. */
  expired: boolean;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const {
    profile, collectWord, collectedWords, recordCompletion, completions, solvedIds, packs, drawn, settings,
    updateSettings, met, streak,
  } = useApp();
  const { confirmWords } = settings;

  // Built puzzles are made of their words, so there it is on until they say otherwise.
  const wantsVocab = puzzle.kind === 'built' ? settings.vocabFirstBuilt ?? true : settings.vocabFirst ?? false;
  const [game, dispatch] = useGame(puzzle, saved, past, wantsVocab);
  const {
    letters, cursor, wrong, revealed, known, allClear, offBy, offByIsNow, hints, solved, evidence,
  } = game;
  const clock = useClock(past?.durationSeconds ?? saved?.seconds ?? 0, !solved);

  const [fresh, setFresh] = useState<string[]>(saved?.fresh ?? []);
  const [assisted, setAssisted] = useState(past?.assisted ?? saved?.assisted ?? false);
  const [toast, setToast] = useState<PuzzleWord[]>([]);
  const [showHints, setShowHints] = useState(false);
  // Solved before: the results come first, with the grid behind them.
  const [showSummary, setShowSummary] = useState(!!past);
  /** Looking back over a solved grid, square by square. */
  const [browsing, setBrowsing] = useState(false);
  // Decided on opening: a friend's link to a day that was missed.
  const [rescue] = useState(
    () => !past && (saved?.rescue || rival !== undefined) && canRescue(puzzle.id, completions),
  );
  const [backTo] = useState(() => (rescue ? streakAfter(puzzle.id, completions) : undefined));
  const [reclued, setReclued] = useState<string[]>(saved?.reclued ?? []);
  /** Expert means the tricky clues, where a puzzle has them, and no word counts. */
  const expert = puzzle.difficulty === 'Expert';
  const [showLevels, setShowLevels] = useState(false);
  /** For a moment after closing the note on this level: where to find it. */
  const [levelClosed, setLevelClosed] = useState(false);
  useEffect(() => {
    if (!levelClosed) return;
    const id = setTimeout(() => setLevelClosed(false), 5000);
    return () => clearTimeout(id);
  }, [levelClosed]);
  /** What this level adds, until they close it. */
  const explain = past || puzzle.kind === 'built' ? [] : newIn(puzzle.difficulty, settings.levelsMet);

  // A friend's message asked a clue: have the answer box ready for it.
  useEffect(() => {
    const word = asked && !past ? puzzle.words.find((w) => w.id === asked) : undefined;
    if (word) dispatch({ type: 'select', word });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const active = activeWordOf(puzzle, cursor);
  // Pausing on a clue is a look at it. Passing through on the way isn't.
  useEffect(() => {
    if (solved) return;
    const id = setTimeout(() => dispatch({ type: 'look' }), LOOK_AFTER);
    return () => clearTimeout(id);
  }, [active.id, solved, dispatch]);
  // The player learns a word is right when the grid is solved, when a check or
  // reveal says so, or at once if they chose that. Nothing else on this screen
  // may depend on whether letters are right, or it gives the answer away.
  const confirmed = useWordSet(puzzle, (w) =>
    solved || confirmWords ? isWordCorrect(w, letters) : isWordKnown(w, known),
  );
  // A clue whose answer has a letter marked wrong isn't done.
  const good = standing(letters, wrong);
  const filled = useWordSet(puzzle, (w) => isWordFilled(w, good));
  const stuck = !solved && isFull(puzzle, letters);

  // A finished grid shows no cursor. Left glowing, the last square looks like
  // the one thing still wrong. Tapping brings it back, to revisit clues.
  const showCursor = !solved || browsing;

  // ── Layout ──────────────────────────────────────────────────
  const wide = width >= WIDE;
  /** Beside the column, on a window too narrow for two. */
  const beside = wide ? 0 : Math.max(0, (width - maxContentWidth) / 2);
  const big = puzzle.size.cols > 11;
  const gutter = big ? 4 : spacing.screen;
  const cellSize = Math.min(
    computeCellSize(Math.min(width, maxContentWidth) - gutter * 2, puzzle.size.cols),
    // Beside the clues the grid can only be as tall as the window.
    wide ? computeCellSize(height - (HAS_KEYBOARD ? 190 : 360), puzzle.size.rows) : maxCell(puzzle.size.cols),
    maxCell(puzzle.size.cols),
  );

  // Keep the cursor's row on screen: on small phones the bottom of a big
  // grid sits behind the keyboard.
  const scroller = useRef<ScrollView>(null);
  const view = useRef({ top: 0, height: 0, grid: 0 });
  const follow = useCallback(() => {
    const { top, height: visible, grid: gridTop } = view.current;
    if (!visible) return;
    const rowTop = gridTop + cursor.row * (cellSize + 2);
    const rowBottom = rowTop + cellSize * 1.5 + GRID_EDGE;
    if (rowTop < top) scroller.current?.scrollTo({ y: Math.max(0, rowTop - cellSize) });
    else if (rowBottom > top + visible) scroller.current?.scrollTo({ y: rowBottom - visible });
  }, [cursor.row, cellSize]);
  useEffect(follow, [follow]);

  // Beside the grid the clues scroll on their own, so bring the clue being
  // worked on into view. Below the grid they share its scroll, and moving to
  // the clue would take the grid away: there the bar at the top shows it.
  const list = useRef<ScrollView>(null);
  const listBody = useRef<View>(null);
  const activeRow = useRef<View>(null);
  const listView = useRef({ top: 0, height: 0 });
  useEffect(() => {
    if (!wide || !showCursor || !listBody.current) return;
    activeRow.current?.measureLayout(
      listBody.current,
      (_x, y, _w, rowHeight) => {
        const { top, height: visible } = listView.current;
        if (!visible || (y >= top && y + rowHeight <= top + visible)) return;
        // A third of the way down, with the clues around it in sight.
        list.current?.scrollTo({ y: Math.max(0, y - visible / 3) });
      },
      () => {},
    );
  }, [active.id, wide, showCursor]);

  // ── Confirmed words ─────────────────────────────────────────
  const [ripples, setRipples] = useState<
    Record<string, { key: number; delay: number; vocab: boolean }>
  >({});
  const seen = useRef(confirmed);
  const freshNow = useRef(fresh);
  useEffect(() => {
    if (past) return;
    // Words already in the collection aren't new, however often they're solved.
    const added = puzzle.words.filter(
      (w) =>
        w.isSATVocab &&
        confirmed.has(w.id) &&
        !freshNow.current.includes(w.vocab!) &&
        !collectedWords.some((c) => c.word === w.vocab!),
    );
    for (const w of added) collectWord(w, puzzle.id, howSolved(w, evidence, assisted || confirmWords));
    if (added.length > 0) {
      freshNow.current = [...freshNow.current, ...added.map((w) => w.vocab!)];
      setFresh(freshNow.current);
    }

    const news = puzzle.words.filter((w) => confirmed.has(w.id) && !seen.current.has(w.id));
    seen.current = confirmed;
    if (news.length === 0) return;

    const key = Date.now();
    const next = { ...ripples };
    if (solved) {
      // Everything lights up at once, in a wave from the top left.
      for (const w of puzzle.words) {
        for (const c of wordCells(w)) {
          const k = keyOf(c);
          const vocab = w.isSATVocab || (next[k]?.key === key && next[k].vocab);
          next[k] = { key, delay: (c.row + c.col) * WAVE_STEP, vocab };
        }
      }
    } else {
      for (const w of news) {
        wordCells(w).forEach((c, i) => {
          next[keyOf(c)] = { key, delay: i * durations.wordRipplePerCell, vocab: w.isSATVocab };
        });
      }
    }
    setRipples(next);

    // One cue per event: stacked, these read as a single muddy buzz.
    if (solved) puzzleSolved();
    else if (added.length > 0 && confirmWords) {
      // Only as they go. After a check or a reveal they asked about their letters, and
      // what they collected is for the results. It is theirs already all the same.
      vocabCollected();
      setToast(added);
    } else wordSolved();
    // Reacts to words being confirmed; everything else is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmed]);

  useEffect(() => {
    if (confirmWords && !solved && confirmed.size > 0) setAssisted(true);
  }, [confirmWords, solved, confirmed]);

  // Before saving, so that what is saved includes the latest letter.
  const [replay] = useState(() => solvedIds.has(puzzle.id));
  const record = useSolveReport({
    puzzle, game, saved, clock, expert, assisted: assisted || confirmWords, replay, off: !!past,
  });

  // ── Saving ──────────────────────────────────────────────────
  const opened = useRef({ letters, hints, assisted });
  /** As of the last change to the board, and when that was. */
  const played = useRef({ letters, hints, known, at: saved?.at ?? Date.now() });
  const save = useCallback(() => {
    // A board nobody has touched has nothing to say about the saved game.
    const was = opened.current;
    if (letters === was.letters && hints === was.hints && assisted === was.assisted) return;
    if (!mine()) return;
    if (solved || Object.keys(letters).length === 0) return clearGame(puzzle.id);
    const p = played.current;
    if (letters !== p.letters || hints !== p.hints || known !== p.known) {
      played.current = { letters, hints, known, at: Date.now() };
    }
    saveGame(puzzle.id, {
      grid: gridOf(puzzle),
      rescue,
      reclued,
      seen: game.seen,
      letters, seconds: clock.current, hints, revealed, known, assisted, offBy, fresh,
      evidence,
      ...record.kept(),
    }, played.current.at);
    // The record is read at that moment; it changes with the letters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solved, letters, hints, revealed, known, assisted, offBy, fresh, evidence, expert,
      reclued, puzzle, clock, game.seen]);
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
      // After that write, so that it is in what goes to the account.
      setTimeout(putDown, 50);
    };
  }, []);

  // A puzzle begun at 23:50 and finished after midnight counts for both days.
  const openedOn = useRef(localISODate());

  // ── Results ─────────────────────────────────────────────────
  // Only the first solve says what the player knew; a replay starts with the
  // answers fresh in mind.
  const [firstSolve] = useState(() => !solvedIds.has(puzzle.id));

  // Theme words first: they are what the puzzle was built around. The summary
  // then moves the ones that need work to the top.
  // The collection as it was on opening, to tell what this solve changed.
  const [before] = useState(() => new Map(collectedWords.map((w) => [w.word, w])));
  const [solvedBefore] = useState(() => completions);
  const kept = past?.result;
  const built = puzzle.kind === 'built';
  const remembered = useMemo(
    () =>
      kept ? kept.remembered : solved && firstSolve
        ? rememberedWords(puzzle.words, evidence, assisted || confirmWords, before, puzzle.id, Date.now(), solvedBefore)
        : [],
    [kept, solved, firstSolve, puzzle, evidence, assisted, confirmWords, before, solvedBefore],
  );

  const recapWords = useMemo<RecapWord[]>(
    () =>
      puzzle.words
        // One that has come to count since they solved this isn't part of its results.
        .filter((w) => w.isSATVocab && (!kept || kept.how[w.vocab!]))
        .sort((a, b) => Number(!!b.isMarquee) - Number(!!a.isMarquee))
        .map((w) => {
          const vocab = w.vocab!;
          const how = kept
            ? kept.how[vocab]
            : solved && firstSolve ? howSolved(w, evidence, assisted || confirmWords, before.get(vocab)?.mastery) : undefined;
          return {
            word: vocab,
            phrase: w.phrase,
            form: !w.phrase && vocab !== w.answer ? w.answer : undefined,
            clueVocab: w.clueVocab,
            relative:
              !kept && how && fresh.includes(vocab) ? headStart(vocab, how, [...before.values()]) : undefined,
            definition: w.definition || w.clue,
            isNew: (kept?.fresh ?? fresh).includes(vocab),
            waits: kept
              ? kept.waits.includes(vocab)
              : before.has(vocab) ? waitsForMorning(before.get(vocab)!) : metLately(met[vocab]),
            was: kept ? kept.was?.[vocab] : built ? before.get(vocab)?.mastery : undefined,
            already: kept ? !!kept.already?.includes(vocab) : before.get(vocab)?.mastery === 'mastered',
            how,
          };
        }),
    [kept, puzzle, fresh, solved, firstSolve, evidence, assisted, confirmWords, before],
  );

  /** Vocabulary in a built puzzle that they didn't have when they solved it. */
  const alsoMet = useMemo(
    () =>
      puzzle.words
        .filter((w) => w.stranger && (kept?.met ? kept.met.includes(w.answer) : !before.has(w.answer)))
        .map((w) => ({ word: w.answer, definition: w.definition! })),
    [puzzle, kept, before],
  );

  const best = useMemo(
    () => (kept ? kept.best : solved && firstSolve ? bestWords(puzzle.words, evidence, assisted || confirmWords, expert) : []),
    [kept, solved, firstSolve, puzzle, evidence, assisted, confirmWords, expert],
  );

  // ── Their own words done ────────────────────────────────────
  // Only in a built puzzle, and only when all of them are right. A guess found this way
  // still counts as one: wrong tries are part of how a word is judged.
  const starred = useMemo(() => (built ? puzzle.words.filter((w) => w.isSATVocab) : []), [built, puzzle]);
  const mineIn = !solved && starred.length > 0 && starred.every((w) => isWordCorrect(w, letters));
  /** All filled in, and this many not right. Saying nothing looked as if finishing were broken. */
  const mineOff = solved || mineIn || starred.length === 0 || !starred.every((w) => isWordFilled(w, good))
    ? 0
    : starred.filter((w) => !isWordCorrect(w, letters)).length;
  /** Asked once. After that a button stays by the clue for whenever they have had enough. */
  const [wordsDone, setWordsDone] = useState<'no' | 'asking' | 'later'>(mineIn ? 'later' : 'no');
  useEffect(() => {
    if (!mineIn || wordsDone !== 'no') return;
    // After the last letter has landed, and not if it was the last of the whole grid.
    const id = setTimeout(() => {
      vocabCollected();
      setWordsDone('asking');
    }, 450);
    return () => clearTimeout(id);
  }, [mineIn, wordsDone]);
  const early = useRef(false);
  const theirs = mostlyTheirs(puzzle.words, evidence.helped, revealed);
  const spelled = useMemo(() => kept?.spelled ?? Object.fromEntries(puzzle.words.flatMap((w) => {
    const was = w.isSATVocab ? misspelledAs(w, evidence) : undefined;
    return was ? [[w.vocab!, was]] : [];
  })), [kept, puzzle, evidence]);
  const finishEarly = useCallback(() => {
    early.current = true;
    setWordsDone('later');
    record.hint('finish');
    dispatch({ type: 'finish' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);

  // ── Finish ──────────────────────────────────────────────────
  useEffect(() => {
    if (!solved || past) return;
    setBrowsing(false);
    setToast([]);
    // Recorded now rather than when the sheet closes, so a solve survives
    // the app being killed on the summary.
    const solves = puzzle.words
      .filter((w) => w.isSATVocab)
      .map((w) => [w.vocab!, howSolved(w, evidence, assisted || confirmWords, before.get(w.vocab!)?.mastery)] as const);
    recordCompletion({
      puzzleId: puzzle.id,
      grid: gridOf(puzzle),
      durationSeconds: clock.current,
      wordsCollected: freshNow.current.length,
      hints,
      assisted,
      completedAt: new Date().toISOString(),
      // A streak is for solving a puzzle, which this only partly was.
      // Nor is it for having one filled in.
      days: early.current || !theirs ? [] : [...new Set([openedOn.current, localISODate()])],
      rescued: rescue && theirs ? puzzle.id : undefined,
      result: {
        how: Object.fromEntries(solves),
        fresh: freshNow.current,
        waits: recapWords.filter((w) => w.waits).map((w) => w.word),
        already: recapWords.filter((w) => w.already).map((w) => w.word),
        best: best.slice(0, 3),
        remembered,
        stuck: stickingPoint(puzzle.words, evidence),
        ...(theirs || early.current ? {} : { given: true as const }),
        ...(Object.keys(spelled).length > 0 ? { spelled } : {}),
        ...(built
          ? { was: Object.fromEntries(recapWords.flatMap((w) => (w.was ? [[w.word, w.was]] : []))), met: alsoMet.map((w) => w.word), ...(early.current ? { early: true as const } : {}) }
          : {}),
      },
    }, Object.fromEntries(solves));
    const id = setTimeout(() => setShowSummary(true), summaryDelay(puzzle));
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solved]);

  /** What seeing this answer would do to the day: over half of them given is not solving it. */
  const streakCost = useMemo(() => {
    const counts = (helped: string[]) => mostlyTheirs(puzzle.words, helped, revealed);
    return !counts(evidence.helped) ? 'gone' : counts([...new Set([...evidence.helped, active.id])]) ? undefined : 'last';
  }, [puzzle, evidence.helped, revealed, active.id]);

  // ── What next ───────────────────────────────────────────────
  // A pack leads into its own next puzzle, then to today's. Once the day is
  // done, say when there will be another.
  const today = dailyId();
  const nextId = nextUp(solvedIds, packs, puzzle.kind, undefined, drawn.find((d) => d.ids.includes(puzzle.id))?.ids);
  const upNext = nextId && nextId !== puzzle.id ? getPuzzle(nextId) : undefined;
  const another = useAnother(
    built && showSummary,
    (id) => {
      setShowSummary(false);
      router.replace(`/puzzle/${id}`);
    },
    () => {
      setShowSummary(false);
      closeTo(router, { pathname: '/(tabs)/review', params: { mode: 'steps' } });
    },
  );

  // ── Input ───────────────────────────────────────────────────
  const onCellPress = useCallback(
    (row: number, col: number) => {
      setBrowsing(true);
      dispatch({ type: 'tap', pos: { row, col } });
    },
    [dispatch],
  );
  const onSelectWord = useCallback(
    (word: PuzzleWord) => {
      setBrowsing(true);
      dispatch({ type: 'select', word });
    },
    [dispatch],
  );
  const onKey = useCallback(
    (letter: string) => dispatch({ type: 'type', letter }),
    [dispatch],
  );
  const onDelete = useCallback(() => dispatch({ type: 'erase' }), [dispatch]);
  const dismissToast = useCallback(() => setToast([]), []);

  /** Whether the easier clue is a real hint: behind a tricky clue, or a phrase whose
   *  words aren't counted. Otherwise it is only another angle, and free. */
  const costs = (w: PuzzleWord) => expert && !solved && (!!w.expertClue || !!w.phrase);

  const setVocabFirst = (on: boolean) => {
    updateSettings({ [puzzle.kind === 'built' ? 'vocabFirstBuilt' : 'vocabFirst']: on });
    dispatch({ type: 'vocabFirst', on });
  };

  const onHint = (hint: Hint) => {
    setShowHints(false);
    record.hint(hint);
    if (hint === 'reclue') {
      setReclued((r) => [...r, active.id]);
      if (costs(active)) dispatch({ type: 'ease' });
    } else if (hint === 'check') dispatch({ type: 'check' });
    else dispatch({ type: 'reveal', scope: hint });
  };

  const [vocabSheet, setVocabSheet] = useState(false);
  const tag = tagOf(puzzle);
  const sheetOpen = showHints || showSummary || showLevels || vocabSheet || wordsDone === 'asking';
  // A page opened from here, such as the one for logging in, leaves this one mounted behind it.
  // Listening on would take the focus from its boxes, and the letters typed in them.
  const showing = useIsFocused();
  useEffect(() => {
    if (Platform.OS !== 'web' || sheetOpen || !showing) return;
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
      if (e.key === ' ' || e.key === 'Tab' || e.key === 'Enter' || arrows[e.key]) setBrowsing(true);
      if (/^[a-z]$/i.test(e.key)) dispatch({ type: 'type', letter: e.key.toUpperCase() });
      else if (e.key === 'Backspace') dispatch({ type: 'erase' });
      else if (e.key === ' ') dispatch({ type: 'turn' });
      else if (e.key === 'Tab') dispatch({ type: 'step', by: e.shiftKey ? -1 : 1 });
      else if (e.key === 'Enter') dispatch({ type: 'step', by: 1 });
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
  }, [dispatch, sheetOpen, showing]);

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
    const inWord = new Set(showCursor ? wordCells(active).map(keyOf) : []);
    const states: Record<string, CellRenderState> = {};
    puzzle.solution.forEach((line, r) =>
      line.forEach((ch, c) => {
        const key = `${r},${c}`;
        states[key] = {
          letter: letters[key] ?? '',
          isBlack: ch === '#',
          isSelected: showCursor && cursor.row === r && cursor.col === c,
          isDone: solved,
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
  }, [puzzle, letters, cursor, active, showCursor, solved, wrong, revealed, game.pops, ripples]);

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
          expert={expert}
          activeId={showCursor ? active.id : ''}
          activeRow={activeRow}
          confirmed={confirmed}
          filled={filled}
          onSelect={onSelectWord}
        />
      ))}
    </View>
  );

  const clueBar = !showCursor ? (
    <View style={styles.solvedBar} accessibilityLiveRegion="polite">
      <Ionicons name="checkmark-circle" size={30} color={colors.mint} />
      <View style={{ flex: 1 }}>
        <Text style={styles.solvedTitle}>
          {past ? `Solved in ${fmtClock(past.durationSeconds)}` : 'Solved! Every letter is right.'}
        </Text>
        <Text style={styles.solvedHint}>
          {past ? 'Tap any square for its clue.' : 'Tap any square to look back at its clue.'}
        </Text>
      </View>
      {past && (
        <Pressable
          style={({ pressed }) => [styles.again, pressed && { opacity: 0.8 }]}
          onPress={onAgain}
          accessibilityRole="button"
        >
          <Text style={styles.againText}>Play again</Text>
        </Pressable>
      )}
    </View>
  ) : (
    <ClueBar
      word={active}
      expert={expert}
      extraClue={reclued.includes(active.id) ? easierClue(active, expert) : undefined}
      tag={vocabTag(puzzle, active, solved || reclued.includes(active.id) || evidence.helped.includes(active.id))}
      onTurn={() => dispatch({ type: 'turn' })}
      onStep={(by) => dispatch({ type: 'step', by })}
    />
  );

  const vocabFirst = !solved && puzzle.words.some((w) => w.isSATVocab) && (
    <VocabFirst
      on={game.vocabFirst}
      built={built}
      known={!!settings.vocabFirstShown}
      onChange={setVocabFirst}
      onKnown={() => updateSettings({ vocabFirstShown: true })}
      onSheet={setVocabSheet}
      tight={!wide}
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

  // Shown until the first letter goes in: why this puzzle, and how to play for
  // someone who has never solved one.
  const untouched = Object.keys(letters).length === 0;
  const greeting = expired
    ? "That puzzle isn't open any more, so here's today's."
    : asking
    ? 'Your friend missed this one. Solve it, then share your result to save their streak.'
    : rival
    ? `Your friend solved this in ${fmtClock(rival)}. Can you beat it?`
    : built && !past && !completions.some((c) => isBuilt(c.puzzleId))
    ? 'This one was made for you, around your own words, marked ★. Get them all without hints to move them up, and stop there if you like.'
    : undefined;
  const howTo =
    completions.length > 0
      ? undefined
      : (HAS_KEYBOARD
          ? 'Just start typing. Arrow keys move, Space switches between across and down.'
          : 'Type the answer below. Tap a square twice to switch between across and down.') +
        ' Clues marked ★ are SAT words you collect. Stuck on one? Skip it, or tap the light bulb for a hint.';
  const tip = !solved && untouched && (greeting || rescue || howTo) && (
    <View style={[styles.stuck, styles.tip]}>
      <View style={{ flex: 1, gap: 4 }}>
        {greeting && <Text style={styles.greeting}>{greeting}</Text>}
        {rescue && (
          <Text style={[styles.statusText, { flex: 0 }]}>
            Solve it and {weekday(puzzle.id)} counts again.
            {backTo ? ` Your streak goes back to ${backTo} days.` : ''}
          </Text>
        )}
        {howTo && <Text style={[styles.statusText, { flex: 0 }]}>{howTo}</Text>}
      </View>
    </View>
  );
  // It takes up room, so typing clears it, but only from this puzzle: the next one brings
  // it back until they close it. After that it is behind the level's name.
  const levelCard = levelClosed ? (
    <View style={[styles.stuck, styles.tip]} accessibilityLiveRegion="polite">
      <Text style={styles.statusText}>To see this again, tap {puzzle.difficulty} at the top.</Text>
    </View>
  ) : !solved && untouched && explain.length > 0 && (
    <View style={[styles.stuck, styles.tip, styles.levelCard]}>
      <View style={{ flex: 1, gap: 4 }}>
        {explain.map((x) => (
          <Text key={x.level} style={[styles.statusText, { flex: 0 }]}>{x.says}</Text>
        ))}
      </View>
      <Pressable
        onPress={() => {
          updateSettings({ levelsMet: [...(settings.levelsMet ?? []), ...explain.map((x) => x.level)] });
          setLevelClosed(true);
        }}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={`Close what's new in ${puzzle.difficulty}`}
      >
        <Ionicons name="close" size={20} color={colors.textMuted} />
      </Pressable>
    </View>
  );
  // News about the letters. It can come while the grid is scrolled, so it stays
  // with the clue, which doesn't scroll.
  const notice = solved || untouched ? null : mineIn && wordsDone === 'later' ? (
    <Pressable style={[styles.stuck, styles.allClear]} onPress={finishEarly} accessibilityRole="button">
      <Text style={styles.statusText}>{starred.length === 1 ? 'Your word is in.' : 'All your words are in.'}</Text>
      <Text style={styles.stuckCta}>Finish</Text>
    </Pressable>
  ) : mineOff > 0 && !stuck ? (
    <Pressable style={styles.stuck} onPress={() => dispatch({ type: 'check' })} accessibilityRole="button">
      <Text style={styles.statusText}>
        {starred.length === 1 ? "Your word is filled in, but it isn't right yet." : `Your words are all filled in, but ${mineOff === 1 ? "one isn't" : `${mineOff} aren't`} right yet.`}
      </Text>
      <Text style={styles.stuckCta}>Show me</Text>
    </Pressable>
  ) : stuck ? (
    <Pressable
      style={styles.stuck}
      onPress={() => dispatch({ type: 'check' })}
      disabled={wrong.length > 0}
      accessibilityRole="button"
    >
      <Text style={styles.statusText}>
        {fullGridMessage(wrong.length, offBy ?? 0, offByIsNow)}
      </Text>
      {wrong.length === 0 && <Text style={styles.stuckCta}>Show me</Text>}
    </Pressable>
  ) : allClear ? (
    <View style={[styles.stuck, styles.allClear]} accessibilityLiveRegion="polite">
      <Text style={styles.statusText}>Everything so far is right.</Text>
    </View>
  ) : null;

  return (
    <ScreenBackground floatingWords={false} maxWidth={wide ? 1120 : undefined}>
      <View style={{ flex: 1, paddingTop: insets.top + 4 }}>
        <View style={[styles.header, !wide && column, width < 360 && { gap: 5 }]}>
          <Pressable
            onPress={leave}
            hitSlop={12}
            style={[styles.iconButton, width < 360 && { width: 28 }]}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </Pressable>
          {built ? (
            // No level: nobody has measured one of these. What it is made of says more.
            <View style={styles.headerTap}>
              <View style={[{ flexShrink: 1, minWidth: 0 }, wide && styles.titleLine]}>
                <Text style={styles.headerTitle} numberOfLines={1}>{puzzle.name}</Text>
                <Text style={wide ? styles.headerMeta : styles.headerSmall} numberOfLines={1}>
                  {width < 375 ? `★ ${starred.length} words` : `${starred.length} of your words`}{wide ? ` · ${dims(puzzle)}` : ''}
                </Text>
              </View>
            </View>
          ) : (
            <Pressable
              style={styles.headerTap}
              onPress={() => setShowLevels(true)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`${puzzle.difficulty}. ${tagOf(puzzle)}. What each level adds`}
            >
              {/* Two short lines on a phone, so that the controls fit beside them. */}
              <View style={[{ flexShrink: 1, minWidth: 0 }, wide && styles.titleLine]}>
                <View style={styles.levelLine}>
                  <Text style={styles.headerTitle}><Difficulty of={puzzle} /></Text>
                  {!wide && <Ionicons name="information-circle-outline" size={14} color={colors.textMuted} />}
                </View>
                {/* The grid shows its size, so it is the first thing to go. */}
                <Text style={wide ? styles.headerMeta : styles.headerSmall} numberOfLines={1}>
                  {wide ? tag : tag.replace(/(Challenge|Puzzle) /, '')}{wide || (width >= 375 && tag.length <= 20) ? ` · ${dims(puzzle)}` : ''}
                </Text>
                {wide && <Ionicons name="information-circle-outline" size={16} color={colors.textMuted} />}
              </View>
            </Pressable>
          )}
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
              {vocabFirst}
              <ClockChip clock={clock} />
              <Pressable
                onPress={() => setShowHints(true)}
                hitSlop={8}
                style={[styles.iconButton, width < 360 && { width: 28 }]}
                accessibilityRole="button"
                accessibilityLabel="Hints"
              >
                <Ionicons name="bulb-outline" size={22} color={colors.yellow} />
              </Pressable>
            </>
          )}
        </View>

        {wide ? (
          <View style={styles.wideRow}>
            {/* Only what is always there goes above the grid, which fills the height. */}
            <View style={{ gap: 12, width: Math.max(360, puzzle.size.cols * (cellSize + 2) + GRID_EDGE * 2) }}>
              {clueBar}
              {grid}
            </View>
            <View style={{ flex: 1 }}>
              {tip}
              {levelCard}
              {notice}
              <ScrollView
                ref={list}
                style={{ flex: 1 }}
                contentContainerStyle={{ paddingBottom: 24 }}
                onLayout={(e) => (listView.current.height = e.nativeEvent.layout.height)}
                onScroll={(e) => (listView.current.top = e.nativeEvent.contentOffset.y)}
                scrollEventThrottle={32}
              >
                <View ref={listBody} collapsable={false}>
                  {clueLists}
                </View>
              </ScrollView>
            </View>
          </View>
        ) : (
          <>
            <View style={[column, styles.clueBarPinned]}>{clueBar}</View>
            {notice && <View style={[column, styles.noticePinned]}>{notice}</View>}
            <ScrollView
              ref={scroller}
              onLayout={(e) => {
                // Also when a notice above takes some of the room.
                view.current.height = e.nativeEvent.layout.height;
                follow();
              }}
              onScroll={(e) => (view.current.top = e.nativeEvent.contentOffset.y)}
              scrollEventThrottle={32}
              contentContainerStyle={{ ...column, paddingHorizontal: gutter, paddingBottom: 16 }}
              showsVerticalScrollIndicator={false}
            >
              {/* What is above the grid comes and goes. Its height is what tells where
                  the grid is: browsers report a change of size, never of place. */}
              <View
                onLayout={(e) => {
                  view.current.grid = e.nativeEvent.layout.height;
                  follow();
                }}
              >
                {tip}
                {levelCard}
              </View>
              {grid}
              <View style={{ paddingHorizontal: big ? 10 : 0 }}>{clueLists}</View>
            </ScrollView>
          </>
        )}

        {!HAS_KEYBOARD && !solved && (
          <View style={[styles.keyboardWrap, { paddingBottom: Math.max(insets.bottom, 8) }]}>
            <View style={wide ? undefined : column}>
              <Keyboard onKey={onKey} onDelete={onDelete} />
            </View>
          </View>
        )}

        {toast.length > 0 && !sheetOpen && (
          <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { left: beside, right: beside }]}>
            <CollectionToast key={toast[0].id} words={toast} onDismiss={dismissToast} />
          </View>
        )}

        <LevelSheet visible={showLevels} level={puzzle.difficulty} onClose={() => setShowLevels(false)} />

        <WordsDone
          visible={wordsDone === 'asking' && !solved}
          count={starred.length}
          up={starred.some((w) => {
            const had = before.get(w.vocab!);
            const how = howSolved(w, evidence, assisted || confirmWords, had?.mastery);
            return !!had && TIERS.indexOf(applySolve(had, how).mastery) > TIERS.indexOf(had.mastery);
          })}
          streakWaits={!streak.solvedToday}
          onFinish={finishEarly}
          onGoOn={() => setWordsDone('later')}
        />

        <HintSheet
          visible={showHints}
          costs={costs(active)}
          place={{ from: 'puzzle', puzzle: puzzle.id, clue: `${active.id}: ${(expert && active.expertClue) || active.clue}` }}
          canReclue={!!easierClue(active, expert) && !reclued.includes(active.id)}
          canCheck={Object.keys(letters).length > 0}
          streak={streakCost}
          confirmWords={confirmWords}
          onConfirmWords={(on) => updateSettings({ confirmWords: on })}
          onPick={onHint}
          onClose={() => setShowHints(false)}
        />

        <CompletionSheet
          visible={showSummary}
          puzzleId={puzzle.id}
          name={puzzle.name}
          theme={puzzle.theme}
          shared={puzzle.shared}
          story={puzzle.story}
          difficulty={puzzle.difficulty}
          best={best}
          past={past}
          tease={(picks) =>
            teasers(puzzle.words, expert, {
              ...picks, stuck: kept ? kept.stuck : firstSolve ? stickingPoint(puzzle.words, evidence) : undefined,
            })
          }
          remembered={remembered}
          learned={past ? 0 : learnedHere(collectedWords, completions)}
          result={rival ? versus(clock.current, rival) : undefined}
          durationSeconds={clock.current}
          hints={hints}
          assisted={assisted}
          words={recapWords}
          streak={profile.streak}
          rescued={rescue && theirs ? weekday(puzzle.id) : undefined}
          given={!past && firstSolve && !theirs && !early.current}
          spelled={spelled}
          alsoMet={alsoMet}
          early={kept ? !!kept.early : early.current}
          next={
            another && (!upNext || upNext.kind !== 'daily') ? another : upNext && {
              label:
                upNext.kind === 'daily' ? "Today's puzzle" : upNext.name,
              onPress: () => {
                setShowSummary(false);
                router.replace(`/puzzle/${upNext.id}`);
              },
            }
          }
          tomorrow={
            solvedIds.has(today)
              ? `Your next daily, with ${satCount(tomorrowsPuzzle() ?? puzzle)} SAT words, arrives in ${untilTomorrow()}.`
              : undefined
          }
          offerReminder={puzzle.kind === 'daily' && !past}
          onPlayPack={(id) => {
            setShowSummary(false);
            router.replace(`/puzzle/${id}`);
          }}
          onSave={() => {
            setShowSummary(false);
            router.push('/account');
          }}
          onLearned={() => {
            setShowSummary(false);
            closeTo(router, { pathname: '/(tabs)/collection', params: { show: 'learned' } });
          }}
          onQuiz={() => {
            setShowSummary(false);
            // Back down to the tabs already underneath; replace would stack a
            // second copy of them on every solve.
            closeTo(router, {
              pathname: '/(tabs)/review',
              params: { mode: 'quiz' },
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

const nLetters = (n: number) => `${n} ${n === 1 ? 'letter' : 'letters'}`;

/** For a full grid that isn't right: how far off, never which letters. */
function fullGridMessage(marked: number, offBy: number, isNow: boolean): string {
  if (marked > 0) return `${nLetters(marked)} marked in red.`;
  if (!isNow) return `Not there yet. ${nLetters(offBy)} ${offBy === 1 ? 'was' : 'were'} wrong at last count.`;
  return `${offBy <= 5 ? 'So close!' : 'Not quite.'} ${nLetters(offBy)} ${offBy === 1 ? 'is' : 'are'} wrong.`;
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
  expert,
  activeId,
  activeRow,
  confirmed,
  filled,
  onSelect,
}: {
  title: string;
  words: PuzzleWord[];
  expert: boolean;
  activeId: string;
  /** Holds the row of the clue being worked on. */
  activeRow: React.RefObject<View>;
  confirmed: Set<string>;
  filled: Set<string>;
  onSelect: (w: PuzzleWord) => void;
}) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.clueColTitle}>{title}</Text>
      {words.map((w) => (
        <ClueRow
          key={w.id}
          word={w}
          expert={expert}
          active={w.id === activeId}
          rowRef={w.id === activeId ? activeRow : undefined}
          filled={filled.has(w.id)}
          confirmed={confirmed.has(w.id)}
          onSelect={onSelect}
        />
      ))}
    </View>
  );
});

const ClueRow = React.memo(function ClueRow({
  word,
  expert,
  active,
  rowRef,
  filled,
  confirmed,
  onSelect,
}: {
  word: PuzzleWord;
  expert: boolean;
  active: boolean;
  rowRef?: React.RefObject<View>;
  filled: boolean;
  confirmed: boolean;
  onSelect: (w: PuzzleWord) => void;
}) {
  return (
    <Pressable
      ref={rowRef}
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
          filled && styles.clueTextFilled,
          confirmed && styles.clueTextRight,
          active && { color: colors.text },
        ]}
      >
        {(expert && word.expertClue) || word.clue}
        {/* Held to the last word, so it never sits on a line alone. */}
        <Text style={styles.clueSize}>{`\u00A0(${answerSize(word, expert)})`}</Text>
        {confirmed && (
          <>
            {' '}
            <Ionicons name="checkmark" size={14} color={colors.mint} accessibilityLabel="Correct" />
          </>
        )}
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
  headerTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerTitle: { flexShrink: 1, fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.text },
  headerMeta: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.textMuted },
  headerSmall: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 17, color: colors.textMuted },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  levelLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  clock: {
    fontFamily: fonts.displayMedium,
    fontSize: 15,
    color: colors.text,
    minWidth: 36,
    textAlign: 'right',
  },
  again: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.yellow,
  },
  againText: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.yellow },
  solvedChip: {
    backgroundColor: colors.mintFill,
    borderWidth: 1,
    borderColor: colors.mintLine,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  solvedText: { fontFamily: fonts.bodyExtra, fontSize: 13, color: colors.mint },
  stuck: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: colors.orangeFill,
    borderWidth: 1,
    borderColor: colors.orangeLine,
    borderRadius: radius.card,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 8,
  },
  greeting: { fontFamily: fonts.bodyExtra, fontSize: 17, color: colors.yellow },
  tip: { backgroundColor: colors.goldFill, borderColor: colors.goldLine },
  levelCard: { alignItems: 'flex-start' },
  allClear: { backgroundColor: colors.mintFill, borderColor: colors.mintLine },
  statusText: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 14, color: colors.text },
  stuckCta: { fontFamily: fonts.bodyExtra, fontSize: 14, color: colors.yellow },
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
    fontSize: 13,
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
    fontSize: 14,
    lineHeight: 18,
    color: colors.textSoft,
  },
  // Dimmed says "you've been here"; a tick says "this is right". Never a line
  // through the text, which reads as "this is wrong".
  clueSize: { color: colors.textMuted },
  clueTextFilled: { color: 'rgba(255,255,255,0.45)' },
  clueTextRight: { color: colors.textMuted },
  solvedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.mintLine,
    backgroundColor: colors.mintFill,
  },
  solvedTitle: { fontFamily: fonts.bodyExtra, fontSize: 15, color: colors.text },
  solvedHint: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 1 },
  noticePinned: { paddingHorizontal: spacing.screen },
  clueBarPinned: { paddingHorizontal: spacing.screen, paddingBottom: 8 },
  keyboardWrap: {
    paddingTop: 8,
    paddingHorizontal: 6,
    backgroundColor: 'rgba(13,27,42,0.94)',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
