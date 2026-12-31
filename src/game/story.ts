/** A short story told after a solve, with the puzzle's vocabulary in it. */
export interface Story {
  /** What the puzzle was built round, said only now: "A trial". */
  scene: string;
  title: string;
  /** Its paragraphs, each its words in order. A `word` is vocabulary of this puzzle, in the form
   *  the story needs. `at` is its place among them all. */
  paragraphs: { text: string; word?: string; at: number }[][];
}

/**
 * As the pipeline writes it: "He was *marooned|MAROON*, with a *sparse* meal." The word comes
 * after a bar when it isn't in the form it is taught in. Paragraphs have ¶ between them.
 */
export function readStory([scene, title, text]: [scene: string, title: string, text: string]): Story {
  let at = 0;
  const paragraphs = text.split(' ¶ ').map((p) =>
    p.split('*').flatMap((s, i) => {
      if (!s) return [];
      if (i % 2 === 0) return [{ text: s, at: at++ }];
      const [shown, word] = s.split('|');
      return [{ text: shown, word: (word ?? shown).toUpperCase(), at: at++ }];
    }),
  );
  return { scene, title, paragraphs };
}

/** What stands for a hidden word: its first letter, and a line about as long as the rest. */
export const blankFor = (shown: string): string => `${shown[0]}${'_'.repeat(Math.max(2, shown.length - 1))}`;
