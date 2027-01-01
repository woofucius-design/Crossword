import { mayShare } from '@/account/age';
import { useCallback, useEffect, useRef, type MutableRefObject } from 'react';
import { AppState } from 'react-native';
import { howSolved } from '@/game/evidence';
import type { GameState } from '@/game/useGame';
import { localISODate } from '@/data/dates';
import { useApp } from '@/stores/AppStore';
import { HAS_KEYBOARD } from '@/theme/platform';
import type { Puzzle, SavedGame } from '@/types/models';
import { keepReport, newId, sendReports } from './store';
import { Recorder } from './trace';

/** Too little typed to say anything. */
const WORTH_KEEPING = 3;

/**
 * Records how a puzzle is being solved. A report is kept on the device when it
 * is finished or left, and sent only if the player has agreed to share.
 */
export function useSolveReport({
  puzzle, game, saved, clock, expert, assisted, replay, off,
}: {
  puzzle: Puzzle;
  game: GameState;
  saved: SavedGame | null;
  clock: MutableRefObject<number>;
  expert: boolean;
  assisted: boolean;
  replay: boolean;
  /** Only looking back at a finished grid. */
  off: boolean;
}) {
  const share = mayShare(useApp().settings.shareSolves);
  const recorder = useRef<Recorder>();
  if (!recorder.current) {
    recorder.current = new Recorder(saved?.trace ? [...saved.trace] : []);
    if (!off && saved?.trace?.length) recorder.current.reopened(saved.seconds);
  }
  const attempt = useRef(saved?.attempt ?? newId());

  const { letters, lastLook, evidence, solved, hints } = game;
  const before = useRef(letters);
  useEffect(() => {
    if (off) return;
    recorder.current!.letters(puzzle, before.current, letters, evidence.via);
    before.current = letters;
    // `via` always arrives together with the letters it describes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [letters]);
  useEffect(() => {
    if (!off && lastLook) recorder.current!.look(lastLook);
  }, [lastLook, off]);

  const filed = useRef(-1);
  const file = () => {
    const r = recorder.current!;
    if (off || r.typed < WORTH_KEEPING || r.trace.length === filed.current) return;
    filed.current = r.trace.length;
    const sat = puzzle.words.filter((w) => w.isSATVocab);
    void keepReport(
      {
        attempt: attempt.current,
        day: localISODate(),
        puzzle: puzzle.id,
        grid: puzzle.solution.map((row) => row.join('')).join(''),
        difficulty: puzzle.difficulty,
        expert,
        solved,
        replay,
        seconds: clock.current,
        hints,
        assisted,
        touch: !HAS_KEYBOARD,
        ...(game.vocabFirst ? { vocabFirst: true } : {}),
        words: solved
          ? Object.fromEntries(sat.map((w) => [w.vocab!, howSolved(w, evidence, assisted)]))
          : {},
        trace: r.trace.join(' '),
      },
      share,
    ).then(() => (share ? sendReports() : undefined));
  };
  const latest = useRef(file);
  latest.current = file;

  useEffect(() => {
    if (solved) latest.current();
  }, [solved]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') latest.current();
    });
    return () => {
      sub.remove();
      latest.current();
    };
  }, []);

  return {
    /** What to put in a saved game so the record carries on. */
    kept: () => ({ trace: recorder.current!.trace, attempt: attempt.current }),
    hint: useCallback((kind: string) => recorder.current!.hint(kind), []),
  };
}
