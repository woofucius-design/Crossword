import { useCallback, useMemo, useState } from 'react';
import { learnedWords } from '@/game/remembered';
import { useApp } from '@/stores/AppStore';
import { select } from '@/theme/haptics';

/** The mastered words that were learned here. */
export function useLearnedHere(): ReadonlySet<string> {
  const { collectedWords, completions } = useApp();
  return useMemo(() => new Set(learnedWords(collectedWords, completions).map((w) => w.word)), [collectedWords, completions]);
}

/**
 * Lets the player say which mastered words they learned here and which they knew. Only they
 * can say for sure, whatever it looked like to us. `reset` forgets how the words were.
 */
export function useSayLearned() {
  const { collectedWords, sayKnew } = useApp();
  const learned = useLearnedHere();
  /** How a word was when they first changed it, so changing it back leaves no trace. */
  const [was, setWas] = useState<Record<string, { learned: boolean; yes: boolean | null }>>({});
  const flip = (word: string) => {
    const is = learned.has(word);
    const first = was[word] ?? { learned: is, yes: collectedWords.find((w) => w.word === word)?.knew?.yes ?? null };
    setWas({ ...was, [word]: first });
    select();
    sayKnew(word, !is === first.learned ? first.yes : is);
  };
  const reset = useCallback(() => setWas({}), []);
  return { learned, flip, reset, label: (word: string) => (learned.has(word) ? 'I already knew it' : 'I learned it here!') };
}
