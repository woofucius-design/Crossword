import { useMemo } from 'react';
import { learnedWords } from '@/game/remembered';
import { useApp } from '@/stores/AppStore';

/** The mastered words that were learned here. */
export function useLearnedHere(): ReadonlySet<string> {
  const { collectedWords, completions } = useApp();
  return useMemo(() => new Set(learnedWords(collectedWords, completions).map((w) => w.word)), [collectedWords, completions]);
}
