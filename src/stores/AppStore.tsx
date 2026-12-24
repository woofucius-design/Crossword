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
import { currentStreak } from '@/data/streak';
import { setHapticsEnabled } from '@/theme/haptics';

const STORAGE_KEY = 'lexicon.appstate.v1';

interface PersistedState {
  profile: UserProfile;
  collectedWords: CollectedWord[];
  submissions: PassageSubmission[];
  completions: PuzzleCompletion[];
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
  collectWord: (word: PuzzleWord, puzzleDate: string) => void;
  reviewWord: (word: string, gotIt: boolean) => void;
  addSubmission: (submission: PassageSubmission) => void;
  /** Records a solve. Idempotent per puzzle date: a replay keeps the
   *  original result. */
  recordCompletion: (c: PuzzleCompletion) => void;
  completionFor: (puzzleDate: string) => PuzzleCompletion | undefined;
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
    settings: { haptics: true, confirmWords: false, reminderHour: null },
    onboarded: false,
  };
}

/** Re-renders when the app returns to the foreground, so decayed retention,
 *  the streak and "today" are right after a night in the background. */
function useForegroundClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setNow(Date.now());
    });
    return () => sub.remove();
  }, []);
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

  useEffect(() => setHapticsEnabled(state.settings.haptics), [state.settings.haptics]);

  const completeOnboarding = useCallback<AppStore['completeOnboarding']>((choices) => {
    setState((s) => ({ ...s, profile: { ...s.profile, ...choices }, onboarded: true }));
  }, []);

  const recordCompletion = useCallback((c: PuzzleCompletion) => {
    setState((s) =>
      s.completions.some((x) => x.puzzleDate === c.puzzleDate)
        ? s
        : { ...s, completions: [c, ...s.completions] },
    );
  }, []);

  const collectWord = useCallback((word: PuzzleWord, puzzleDate: string) => {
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
        puzzleDate,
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
    (puzzleDate: string) => state.completions.find((c) => c.puzzleDate === puzzleDate),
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
      updateSettings,
    };
  }, [state, hydrated, foregrounded, completeOnboarding, collectWord, reviewWord,
      addSubmission, recordCompletion, completionFor, updateSettings]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppStore {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
