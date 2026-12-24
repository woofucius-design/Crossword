import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  CollectedWord,
  PassageSubmission,
  PuzzleCompletion,
  PuzzleWord,
  Settings,
  UserProfile,
} from '@/types/models';
import { guestProfile } from '@/data/profile';
import { applyReview, retentionNow } from '@/data/retention';
import { dailyId } from '@/data/puzzles';
import { currentStreak } from '@/data/streak';
import { setHapticsEnabled } from '@/theme/haptics';

const STORAGE_KEY = 'lexicon.appstate.v1';

interface PersistedState {
  profile: UserProfile;
  collectedWords: CollectedWord[];
  submissions: PassageSubmission[];
  completions: PuzzleCompletion[];
  /** Dailies this player showed up for, which are theirs to replay. */
  bank: string[];
  settings: Settings;
  onboarded: boolean;
}

interface AppStore extends PersistedState {
  hydrated: boolean;
  /** Personalise the profile. Never touches words or solve history: this is
   *  offered to people who have already been playing. */
  completeOnboarding: (
    choices: Pick<UserProfile, 'username' | 'avatar' | 'goal' | 'testDate' | 'level'>,
  ) => void;
  collectWord: (word: PuzzleWord, puzzleId: string) => void;
  reviewWord: (word: string, gotIt: boolean) => void;
  addSubmission: (submission: PassageSubmission) => void;
  /** Records a solve. Idempotent per puzzle: a replay keeps the
   *  original result. */
  recordCompletion: (c: PuzzleCompletion) => void;
  completionFor: (puzzleId: string) => PuzzleCompletion | undefined;
  /** Ids of every puzzle solved at least once. */
  solvedIds: Set<string>;
  /** Keep a daily that a friend's link opened. */
  addToBank: (puzzleId: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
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
    settings: { haptics: true, confirmWords: false, reminderHour: null },
    onboarded: false,
  };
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
  const foregrounded = useForegroundClock();

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as Partial<PersistedState>;
          const base = defaultState();
          setState({
            ...base,
            ...saved,
            profile: saved.profile ?? base.profile,
            settings: { ...base.settings, ...saved.settings },
          });
        }
      } catch {
        // keep defaults
      } finally {
        setHydrated(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
  }, [state, hydrated]);

  const addToBank = useCallback((id: string) => {
    setState((s) => (s.bank.includes(id) ? s : { ...s, bank: [id, ...s.bank] }));
  }, []);

  // Showing up is what earns a daily: opening the app on the day puts that
  // day's puzzle in the bank for good, finished or not.
  useEffect(() => {
    if (hydrated) addToBank(dailyId());
  }, [hydrated, foregrounded, addToBank]);

  useEffect(() => setHapticsEnabled(state.settings.haptics), [state.settings.haptics]);

  const completeOnboarding = useCallback<AppStore['completeOnboarding']>((choices) => {
    setState((s) => ({ ...s, profile: { ...s.profile, ...choices }, onboarded: true }));
  }, []);

  const recordCompletion = useCallback((c: PuzzleCompletion) => {
    setState((s) =>
      s.completions.some((x) => x.puzzleId === c.puzzleId)
        ? s
        : { ...s, completions: [c, ...s.completions] },
    );
  }, []);

  const collectWord = useCallback((word: PuzzleWord, puzzleId: string) => {
    setState((s) => {
      // Keyed on the word itself. Clue numbers repeat in every puzzle.
      if (!word.isSATVocab || s.collectedWords.some((w) => w.word === word.answer)) return s;
      const collected: CollectedWord = {
        id: word.answer,
        userId: s.profile.id,
        word: word.answer,
        definition: word.definition ?? word.clue,
        mastery: 'new',
        retention: 100,
        reviewCount: 0,
        collectedAt: new Date().toISOString(),
        lastReviewAt: null,
        puzzleId,
      };
      return { ...s, collectedWords: [collected, ...s.collectedWords] };
    });
  }, []);

  const reviewWord = useCallback((word: string, gotIt: boolean) => {
    setState((s) => ({
      ...s,
      collectedWords: s.collectedWords.map((w) =>
        w.word === word ? applyReview(w, gotIt) : w,
      ),
    }));
  }, []);

  const addSubmission = useCallback((submission: PassageSubmission) => {
    setState((s) => ({ ...s, submissions: [submission, ...s.submissions] }));
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  }, []);

  const completionFor = useCallback(
    (puzzleId: string) => state.completions.find((c) => c.puzzleId === puzzleId),
    [state.completions],
  );

  const value = useMemo<AppStore>(() => {
    // Anything that depends on the time is computed on the way out, so what
    // is stored stays a plain record of what the player did.
    const now = Math.max(foregrounded, Date.now());
    return {
      ...state,
      profile: { ...state.profile, streak: currentStreak(state.completions) },
      collectedWords: state.collectedWords.map((w) => ({
        ...w,
        retention: retentionNow(w, now),
      })),
      hydrated,
      completeOnboarding,
      collectWord,
      reviewWord,
      addSubmission,
      recordCompletion,
      completionFor,
      solvedIds: new Set(state.completions.map((c) => c.puzzleId)),
      addToBank,
      updateSettings,
    };
  }, [state, hydrated, foregrounded, completeOnboarding, collectWord, reviewWord,
      addSubmission, recordCompletion, completionFor, addToBank, updateSettings]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppStore {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
