# Dexword

A crossword app that teaches SAT vocabulary (Expo, TypeScript), and the offline tools that make its puzzles
(`puzzle-pipeline/`, Python and C++). Read the guide to a job before starting it:

- **Adding or dropping vocabulary, or changing a meaning or rarity**: `puzzle-pipeline/VOCAB.md`. Follow it step by step.
- Making, tuning and publishing puzzles: `puzzle-pipeline/README.md`.
- The app itself: `README.md`. What waits: `docs/BACKLOG.md`. Solve reports: `docs/SOLVE_REPORTS.md`.
- Selling packs and the Google Play launch: `docs/PLAY_LAUNCH.md`. The App Store: `docs/APPLE_LAUNCH.md`.

Always:

- This repository is public. Puzzles, clues and stories of sold packs stay in `puzzle-pipeline/private/`, which git
  ignores, and out of commit messages too.
- Never rename the `lexicon.*` storage keys: it would wipe everyone's progress.
- The grid of a starter or a daily that is out doesn't change (`puzzle-pipeline/data/locked.json`).
- Before a commit: `npx tsc --noEmit`, `npm test`, and for puzzle data `python3 publish_puzzles.py` and
  `python3 check_all.py` in `puzzle-pipeline/`.
