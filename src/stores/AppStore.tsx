import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  CollectedWord,
  DrawnPack,
  PassageSubmission,
  PuzzleCompletion,
  SolveResult,
  PuzzleWord,
  Settings,
  Solve,
  UserProfile,
} from '@/types/models';
import { canonical, mergeProgress, parseProgress, type Progress } from '@/account/progress';
import { clearAllGames, followGames } from '@/data/savedGames';
import { guestProfile } from '@/data/profile';
import { isBuilt } from '@/data/built';
import { applyClaim, applyKnown, applyReview, applySolve, applyStudy, applyUnsure, headStart, lessSure, metLately, retentionNow, STARTS_AT, startsAt, takeBack } from '@/data/retention';
import { packsFor } from '@/data/packs';
import { drawPack, filledUp, puzzlesHad } from '@/data/draw';
import { loadAge } from '@/account/phoneAge';
import { loadStock } from '@/shop/stock';
import { assumeKnown, onTrust } from '@/game/usuallyKnows';
import { aboutWord, isDropped, dailyId, packs as allPacks, pools } from '@/data/puzzles';
import { followed, isCurrent, isFirstMeeting, setAside } from '@/data/solves';
import { streakOf, type Streak } from '@/data/streak';
import { addDays } from '@/data/corpus';
import { localISODate } from '@/data/dates';
import { weekStart } from '@/data/recap';
import { forgetCopies, foundSince, handedBack, holdsProgress, loadSaved, STORAGE_KEY, together } from './keep';
import { rememberPace, type Speed } from '@/data/pace';
import { planReminders } from '@/data/reminders';
import { bookReminders } from '@/notifications';
import { setHapticsEnabled } from '@/theme/haptics';

/** followed(), unless it fails: solves in the wrong place are better than none. */
const inOrder = (completions: PuzzleCompletion[]): PuzzleCompletion[] => {
  try {
    return followed(completions);
  } catch {
    return completions;
  }
};

interface PersistedState {
  profile: UserProfile;
  collectedWords: CollectedWord[];
  submissions: PassageSubmission[];
  completions: PuzzleCompletion[];
  /** Dailies this player showed up for, which are theirs to replay. */
  bank: string[];
  /** Words reviewed per calendar day. */
  reviewLog: Record<string, number>;
  /** Bonus packs opened so far. */
  packs: number;
  /** Packs drawn from a pool, first to last. */
  drawn: DrawnPack[];
  /** Vocabulary met in a puzzle built for them, which couldn't be collected there, and
   *  when. Knowing one soon after isn't knowing it on sight. */
  met: Record<string, string>;
  /** Recent quiz answers, as time taken over time expected. Stays on this
   *  device: it only tells how fast this player reads. */
  quizPace: number[];
  settings: Settings;
  onboarded: boolean;
  /** Account this progress belongs to, or null for a guest. */
  owner: string | null;
}

interface AppStore extends PersistedState {
  hydrated: boolean;
  streak: Streak;
  /** Personalise the profile. Never touches words or solve history: this is
   *  offered to people who have already been playing. */
  completeOnboarding: (
    choices: Pick<UserProfile, 'username' | 'avatar' | 'goal' | 'testDate'>,
  ) => void;
  collectWord: (word: PuzzleWord, puzzleId: string, how: Solve) => void;
  /** Naming a word from its meaning: right is mastered, a miss costs nothing. */
  masterWord: (word: string) => void;
  /** Going over a word on a card. */
  studyWord: (word: string, knew: boolean) => void;
  /** Its card is open, or was until now. */
  lookedAt: (word: string) => void;
  /** The player says a word shown as known was a guess. */
  markGuessed: (word: string) => void;
  /** The player says they know a word well. It counts as strong, so all that is
   *  left is to recall it once another day. */
  markKnown: (word: string) => void;
  /** They don't know a Strong word well. */
  markUnsure: (word: string) => void;
  /** Puts a word back as it was before one of those. */
  undoMark: (was: CollectedWord) => void;
  /** They knew a word before the app, or didn't. Null takes back what they said. */
  sayKnew: (word: string, yes: boolean | null) => void;
  /** `answer` is how fast a quiz question was answered, when that is known. */
  reviewWord: (word: string, gotIt: boolean, answer?: { pace: number; speed: Speed }) => void;
  addSubmission: (submission: PassageSubmission) => void;
  /** Records a solve. Idempotent per puzzle: a replay keeps the
   *  original result. `solves` says how each SAT word went, which counts as a
   *  review for words collected earlier. */
  recordCompletion: (c: PuzzleCompletion, solves?: Record<string, Solve>) => void;
  completionFor: (puzzleId: string) => PuzzleCompletion | undefined;
  /** Changes the kept results when the player corrects them. */
  amendResult: (puzzleId: string, patch: Partial<SolveResult>) => void;
  /** Ids of every puzzle solved at least once. */
  solvedIds: Set<string>;
  /** Picks a pack for this player from a pool. False when it can't be filled. */
  getPack: (pool: string) => boolean;
  setOwned: (packs: DrawnPack[]) => void;
  /** Keep a daily that a friend's link opened. */
  addToBank: (puzzleId: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  /** The part of the state an account keeps, exactly as stored. */
  progress: Progress;
  /** Fold in progress from an account. Ignored unless it still owns what is
   *  here: a slow save can finish after someone has logged out. */
  mergeIn: (userId: string, remote: Progress) => void;
  /** Give this browser's progress to an account, or with `fresh` set it aside
   *  and start from what the account has. */
  adopt: (userId: string, fresh?: boolean) => void;
  /** Hand the progress back to the guest, without touching it. */
  disown: () => void;
  /** Back to a new player, keeping this device's settings. */
  startOver: () => void;
}

const AppContext = createContext<AppStore | null>(null);

/** A new install starts genuinely empty; everything here is earned by playing. */
function defaultState(): PersistedState {
  return {
    profile: guestProfile(),
    collectedWords: [],
    submissions: [],
    completions: [],
    bank: [],
    reviewLog: {},
    packs: 0,
    drawn: [],
    met: {},
    quizPace: [],
    settings: { haptics: true, confirmWords: false, reminderHour: null, reminderAsked: false, recapSeen: null, installAsked: false, hadAccount: false, giftSeen: false, shareSolves: null, wordSort: 'newest', packSeen: 0, packCelebrated: 0 },
    onboarded: false,
    owner: null,
  };
}

/** Notes that these words were just on screen. */
function met(words: CollectedWord[], solves: Record<string, Solve>): CollectedWord[] {
  const seenAt = new Date().toISOString();
  return words.map((w) => (solves[w.word] ? { ...w, seenAt } : w));
}

/** Re-renders when the app returns to the foreground and at midnight, so
 *  "today", the streak and decayed retention are never left on yesterday. */
function useForegroundClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setNow(Date.now());
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const d = new Date(now);
    const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const id = setTimeout(() => setNow(Date.now()), midnight - Date.now() + 1000);
    return () => clearTimeout(id);
  }, [now]);
  return now;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(defaultState);
  const [hydrated, setHydrated] = useState(false);
  /** Packs that were paid for. Not part of what is saved here: see shop/stock.ts. */
  const [owned, setOwned] = useState<DrawnPack[]>([]);
  const foregrounded = useForegroundClock();

  /** Nothing was found to load, so the first save has to look again before it writes. */
  const emptyStart = useRef(false);

  useEffect(() => {
    (async () => {
      await loadAge();
      // First, or solves of their puzzles would have nothing to belong to.
      setOwned(await loadStock());
      await followGames();
      const saved = (await loadSaved(localISODate()).catch(() => null)) as Partial<PersistedState> | null;
      emptyStart.current = !holdsProgress(saved);
      const base = defaultState();
      let next: PersistedState = {
        ...base,
        ...saved,
        profile: saved?.profile ?? base.profile,
        // Packs opened before there was anything to show for it aren't news.
        settings: { ...base.settings, packCelebrated: saved?.packs ?? 0, ...saved?.settings },
        completions: inOrder(saved?.completions ?? []),
      };
      const back = await handedBack();
      if (back) {
        next = { ...next, ...back.progress(next) };
        next.settings = { ...next.settings, packCelebrated: next.packs };
      }
      setState({ ...next, completions: inOrder(next.completions) });
      back?.done();
      setHydrated(true);
    })();
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (!emptyStart.current) {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
      return;
    }
    let live = true;
    void foundSince().then((found) => {
      if (!live) return;
      emptyStart.current = false;
      if (found) setState((s) => ({ ...s, ...together(s, parseProgress(found, s)) }));
      else AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
    });
    return () => {
      live = false;
    };
  }, [state, hydrated]);

  // The same game open in two tabs. Each holds everything in memory and writes
  // all of it, so without this the last to write would erase the other's work,
  // and an old tab would bring back what a logout had just cleared.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const other = JSON.parse(e.newValue) as PersistedState;
        setState((s) => {
          // Someone logged in or out over there: that tab's word is final.
          if ((other.owner ?? null) !== s.owner) return { ...defaultState(), ...other };
          const merged = mergeProgress(s, parseProgress(other, s));
          return canonical(merged) === canonical(mergeProgress(s, s)) ? s : { ...s, ...merged };
        });
      } catch {
        // not ours to read
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const addToBank = useCallback((id: string) => {
    setState((s) => (s.bank.includes(id) ? s : { ...s, bank: [id, ...s.bank] }));
  }, []);

  // Showing up is what earns a daily: opening the app on the day puts that
  // day's puzzle in the bank for good, finished or not.
  useEffect(() => {
    if (hydrated) addToBank(dailyId());
  }, [hydrated, foregrounded, addToBank]);

  // Packs drawn before packs grew get the puzzles they are short of.
  useEffect(() => {
    if (!hydrated) return;
    setState((s) => {
      let drawn = s.drawn;
      s.drawn.forEach((d, i) => {
        const pool = pools().find((p) => p.key === d.pool);
        const full = pool && filledUp(d, pool, puzzlesHad(drawn, s.completions));
        if (full && full !== d) drawn = drawn.map((x, j) => (j === i ? full : x));
      });
      return drawn === s.drawn ? s : { ...s, drawn };
    });
  }, [hydrated]);

  // Words since found too common are kept in the save, but no longer count or show.
  // And a meaning we have since put better is shown as it is now, not as it was when they met it.
  const counted = useMemo(
    () => state.collectedWords.filter((w) => !isDropped(w.word)).map((w) => {
      const meaning = aboutWord(w.word).definition;
      return meaning && meaning !== w.definition ? { ...w, definition: meaning } : w;
    }),
    [state.collectedWords],
  );

  // A pack of puzzles this build doesn't have can't be shown or played.
  const drawnHere = useMemo(() => state.drawn.filter((d) => pools().some((p) => p.key === d.pool)), [state.drawn]);

  // Mastering words opens bonus packs, for good.
  useEffect(() => {
    const earned = packsFor(counted.filter((w) => w.mastery === 'mastered').length, allPacks().length);
    if (hydrated && earned > state.packs) setState((s) => ({ ...s, packs: Math.max(s.packs, earned) }));
  }, [hydrated, counted, state.packs]);

  useEffect(() => setHapticsEnabled(state.settings.haptics), [state.settings.haptics]);

  const completeOnboarding = useCallback<AppStore['completeOnboarding']>((choices) => {
    setState((s) => ({
      ...s,
      profile: { ...s.profile, ...choices, updatedAt: new Date().toISOString() },
      onboarded: true,
    }));
  }, []);

  const recordCompletion = useCallback<AppStore['recordCompletion']>((c, solves = {}) => {
    setState((prev) => {
      const s = {
        ...prev,
        completions: prev.completions.map((x) =>
          x.puzzleId === c.puzzleId && !isCurrent(x) ? setAside(x) : x,
        ),
        met: c.result?.met?.length
          ? { ...prev.met, ...Object.fromEntries(c.result.met.map((w) => [w, c.completedAt])) }
          : prev.met,
      };
      // A replay proves little: the answers were on screen last time.
      return s.completions.some((x) => x.puzzleId === c.puzzleId)
        ? {
            ...s,
            collectedWords: met(s.collectedWords, solves),
          }
        : {
            ...s,
            completions: [c, ...s.completions],
            // Judged by when each word was last seen before now, then marked seen.
            collectedWords: met(
              s.collectedWords.map((w) => {
                const how = solves[w.word];
                if (!how || isFirstMeeting(w, c.puzzleId, s.completions)) return w;
                const now = applySolve(w, how);
                // Known, but not how it is spelled: another puzzle will ask for it sooner.
                return now.mastery === 'mastered' && c.result?.spelled?.[w.word] ? { ...now, shaky: true } : now;
              }),
              solves,
            ),
          };
    });
  }, []);

  const collectWord = useCallback<AppStore['collectWord']>((word, puzzleId, how) => {
    setState((s) => {
      // Keyed on the word itself. Clue numbers repeat in every puzzle.
      if (!word.vocab || isBuilt(puzzleId) || s.collectedWords.some((w) => w.word === word.vocab)) return s;
      // Someone who has mastered RESILIENT has only to recall RESILIENCE once.
      const head = !!headStart(word.vocab, how, s.collectedWords);
      const collected: CollectedWord = {
        id: word.vocab,
        userId: s.profile.id,
        word: word.vocab,
        definition: word.definition ?? word.clue,
        ...(head ? STARTS_AT.cold : startsAt(word.vocab, metLately(s.met[word.vocab]) ? lessSure(how) : how)),
        missed: how === 'revealed',
        doubt: how === 'revealed' ? 'missed' : how === 'struggled' && !head ? 'struggled' : null,
        ...(!head && assumeKnown(word.vocab, how, s.collectedWords, s.completions) ? onTrust : {}),
        reviewCount: 0,
        collectedAt: new Date().toISOString(),
        lastReviewAt: null,
        puzzleId,
      };
      return { ...s, collectedWords: [collected, ...s.collectedWords] };
    });
  }, []);

  const reviewWord = useCallback<AppStore['reviewWord']>((word, gotIt, answer) => {
    const today = localISODate();
    setState((s) => ({
      ...s,
      collectedWords: s.collectedWords.map((w) =>
        w.word === word ? applyReview(w, gotIt, Date.now(), answer?.speed) : w,
      ),
      quizPace: gotIt && answer ? rememberPace(s.quizPace, answer.pace) : s.quizPace,
      reviewLog: { ...s.reviewLog, [today]: (s.reviewLog[today] ?? 0) + 1 },
    }));
  }, []);

  /** One word answered or gone over, which counts towards the day's reviews. */
  const reviewed = useCallback((word: string, change: (w: CollectedWord) => CollectedWord) => {
    const today = localISODate();
    setState((s) => ({
      ...s,
      collectedWords: s.collectedWords.map((w) => (w.word === word ? change(w) : w)),
      reviewLog: { ...s.reviewLog, [today]: (s.reviewLog[today] ?? 0) + 1 },
    }));
  }, []);
  const masterWord = useCallback(
    (word: string) => reviewed(word, (w) => applyKnown(w)),
    [reviewed],
  );
  const studyWord = useCallback(
    (word: string, knew: boolean) => reviewed(word, (w) => applyStudy(w, knew)),
    [reviewed],
  );

  const lookedAt = useCallback((word: string) => {
    const now = new Date().toISOString();
    setState((s) => ({
      ...s,
      collectedWords: s.collectedWords.map((w) => (w.word === word ? { ...w, lookedAt: now } : w)),
    }));
  }, []);

  const markGuessed = useCallback((word: string) => {
    setState((s) => ({
      ...s,
      collectedWords: s.collectedWords.map((w) =>
        w.word === word
          ? { ...w, ...STARTS_AT.revealed, missed: true, doubt: 'missed', reviewCount: 0, lastReviewAt: new Date().toISOString() }
          : w,
      ),
    }));
  }, []);

  /** Changes one word, and leaves the rest. */
  const change = useCallback((word: string, to: (w: CollectedWord) => CollectedWord) => {
    setState((s) => ({ ...s, collectedWords: s.collectedWords.map((w) => (w.word === word ? to(w) : w)) }));
  }, []);
  const markKnown = useCallback(
    (word: string) => change(word, (w) => (w.mastery === 'mastered' ? w : applyClaim(w))),
    [change],
  );
  const markUnsure = useCallback((word: string) => change(word, (w) => applyUnsure(w)), [change]);
  const undoMark = useCallback((was: CollectedWord) => change(was.word, () => takeBack(was)), [change]);

  const sayKnew = useCallback((word: string, yes: boolean | null) => {
    const at = new Date().toISOString();
    setState((s) => ({
      ...s,
      collectedWords: s.collectedWords.map((w) => 
        // Whatever made it look unknown is explained, so it is no longer one to study.
        w.word === word ? { ...w, knew: { yes, at }, ...(yes ? { doubt: null, shaky: false } : {}) } : w,
      ),
    }));
  }, []);

  const amendResult = useCallback<AppStore['amendResult']>((puzzleId, patch) => {
    setState((s) => ({
      ...s,
      completions: s.completions.map((c) =>
        c.puzzleId === puzzleId && c.result ? { ...c, result: { ...c.result, ...patch } } : c,
      ),
    }));
  }, []);

  const addSubmission = useCallback((submission: PassageSubmission) => {
    setState((s) => ({ ...s, submissions: [submission, ...s.submissions] }));
  }, []);

  const getPack = useCallback<AppStore['getPack']>(
    (key) => {
      const pool = pools().find((p) => p.key === key);
      const words = new Set(state.collectedWords.map((w) => w.word));
      const pack = pool && drawPack(pool, puzzlesHad(state.drawn, state.completions), words);
      if (!pack) return false;
      // A double tap deals twice from the same state. The second would repeat puzzles.
      const taken = (s: PersistedState) => {
        const had = puzzlesHad(s.drawn, s.completions);
        return pack.ids.some((id) => had.has(id));
      };
      setState((s) => (taken(s) ? s : { ...s, drawn: [...s.drawn, pack] }));
      return true;
    },
    [state.collectedWords, state.drawn, state.completions],
  );

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  }, []);

  const { profile, onboarded, collectedWords, completions, bank, reviewLog, packs, drawn, met: metWords } = state;
  const progress = useMemo<Progress>(
    () => ({ profile, onboarded, collectedWords, completions, bank, reviewLog, packs, drawn, met: metWords }),
    [profile, onboarded, collectedWords, completions, bank, reviewLog, packs, drawn, metWords],
  );

  const mergeIn = useCallback((userId: string, remote: Progress) => {
    setState((s) => {
      if (s.owner !== userId) return s;
      const merged = mergeProgress(s, remote);
      // Nothing new must mean no new state, or each sync would cause another.
      return canonical(merged) === canonical(mergeProgress(s, s)) ? s : { ...s, ...merged };
    });
  }, []);

  const adopt = useCallback((userId: string, fresh = false) => {
    if (fresh) forgetCopies();
    if (fresh) void clearAllGames();
    setState((s) =>
      fresh ? { ...defaultState(), settings: s.settings, owner: userId } : { ...s, owner: userId },
    );
  }, []);
  const disown = useCallback(() => setState((s) => ({ ...s, owner: null })), []);
  const startOver = useCallback(() => {
    forgetCopies();
    void clearAllGames();
    // Packs stay: once they are sold, starting over mustn't cost someone one.
    setState((s) => ({ ...defaultState(), settings: s.settings, bank: [dailyId()], drawn: s.drawn }));
  }, []);

  // Also recomputed when `foregrounded` ticks: a new day changes the streak.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const streak = useMemo(() => streakOf(state.completions), [state.completions, foregrounded]);

  // Rebooked on every open and solve, which is what lets them skip a day
  // already done and run out when someone stops playing.
  const { reminderHour } = state.settings;
  useEffect(() => {
    if (!hydrated) return;
    // A solve this week means there will be something to recap on Monday.
    const monday = weekStart(localISODate());
    const recap = state.completions.some((c) => c.days?.some((d) => d >= monday))
      ? addDays(monday, 7)
      : undefined;
    bookReminders(
      reminderHour === null ? [] : planReminders(reminderHour, streak, new Date(), recap),
    );
  }, [hydrated, foregrounded, reminderHour, streak, state.completions]);

  const completionFor = useCallback(
    (puzzleId: string) =>
      state.completions.find((c) => c.puzzleId === puzzleId && isCurrent(c)),
    [state.completions],
  );

  const value = useMemo<AppStore>(() => {
    // Anything that depends on the time is computed on the way out, so what
    // is stored stays a plain record of what the player did.
    const now = Math.max(foregrounded, Date.now());
    return {
      ...state,
      profile: { ...state.profile, streak: streak.count },
      streak,
      collectedWords: counted.map((w) => ({
        ...w,
        retention: retentionNow(w, now),
      })),
      hydrated,
      completeOnboarding,
      collectWord,
      lookedAt,
      markGuessed,
      markKnown,
      markUnsure,
      undoMark,
      sayKnew,
      masterWord,
      studyWord,
      reviewWord,
      addSubmission,
      recordCompletion,
      completionFor,
      amendResult,
      solvedIds: new Set(state.completions.filter(isCurrent).map((c) => c.puzzleId)),
      addToBank,
      getPack,
      drawn: [...drawnHere, ...owned],
      setOwned,
      updateSettings,
      progress,
      mergeIn,
      adopt,
      disown,
      startOver,
    };
  }, [state, owned, counted, progress, mergeIn, adopt, disown, startOver, streak, hydrated, foregrounded, completeOnboarding, collectWord, lookedAt, markGuessed, markKnown, markUnsure, undoMark, sayKnew, masterWord, studyWord, reviewWord,
      addSubmission, recordCompletion, completionFor, amendResult, addToBank, getPack, updateSettings]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppStore {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
