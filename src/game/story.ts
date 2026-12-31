/** A short story told after a solve, with the puzzle's vocabulary in it. */
export interface Story {
  /** What the puzzle was built round, said only now: "A trial". */
  scene: string;
  title: string;
  /** Its words in order. A `word` is vocabulary of this puzzle, in the form the story needs. */
  parts: { text: string; word?: string }[];
}

/**
 * As the pipeline writes it: "He was *marooned|MAROON*, with a *sparse* meal." The word comes
 * after a bar when it isn't in the form it is taught in.
 */
export function readStory([scene, title, text]: [scene: string, title: string, text: string]): Story {
  const parts = text.split('*').flatMap((s, i) => {
    if (!s) return [];
    if (i % 2 === 0) return [{ text: s }];
    const [shown, word] = s.split('|');
    return [{ text: shown, word: (word ?? shown).toUpperCase() }];
  });
  return { scene, title, parts };
}

/** What stands for a hidden word: its first letter, and a line about as long as the rest. */
export const blankFor = (shown: string): string => `${shown[0]}${'_'.repeat(Math.max(2, shown.length - 1))}`;
