import type { BestWord } from '@/game/bestWord';
import type { Remembered } from '@/game/remembered';
import type { Story } from '@/game/story';

export type MasteryTier = 'new' | 'learning' | 'familiar' | 'strong' | 'mastered';

export type PartOfSpeech = 'noun' | 'verb' | 'adjective' | 'adverb';

export interface SATWord {
  id: number;
  word: string; // ALL CAPS
  definition: string;
  partOfSpeech: PartOfSpeech;
}

export interface CollectedWord {
  id: string;
  userId: string;
  word: string;
  definition: string;
  mastery: MasteryTier;
  /** 0-100. Persisted as of the last review; the store serves it decayed to now. */
  retention: number;
  reviewCount: number;
  collectedAt: string; // ISO timestamp
  lastReviewAt: string | null;
  /** Last met again in a puzzle, whatever that did for its level. */
  seenAt?: string;
  /** When its card was last open. A quiz waits a little, since the card has the answer. */
  lookedAt?: string;
  /** Asked to see it, admitted guessing it, or missed it in review: proof that
   *  it wasn't known, which being filled in by crossings is not. */
  missed?: boolean;
  /** The latest evidence that it isn't known, null once answered right. Absent on
   *  words saved before this was kept. */
  doubt?: 'missed' | 'struggled' | /** They say so. */ 'unsure' | null;
  /** Mastered, but it came slowly in a puzzle since. The next puzzle tells: a
   *  struggle there too takes it back to Strong, and knowing it clears this. */
  shaky?: boolean;
  /** Times it was still known a week or more after last being tested, since it was
   *  mastered. Each one makes it a less likely word to check again. */
  kept?: number;
  /** Whether they say they knew it before the app, and when they said so. Then it isn't a
   *  word learned here, whatever it looked like to us, and with false it is. Null once
   *  taken back. */
  knew?: { yes: boolean | null; at: string; /** Then missed it all the same. */ slipped?: true };
  /** Strong only because they say they already knew it, and nothing has tested that yet. */
  claimed?: boolean;
  /** And not even that: words like it have nearly always turned out to be known. */
  assumed?: true;
  /** Its card has been read, so knowing it soon after proves less. */
  carded?: boolean;
  puzzleId: string;
}

/**
 * `starter` puzzles are a fixed pack everyone has from the first launch.
 * `daily` ones are the same for everyone on a given day.
 * `bonus` packs open as a player masters words.
 * `expert` puzzles are open to all and made for strong solvers.
 * `built` ones are made on the device from a player's own words. See data/built.ts.
 */
export interface Puzzle {
  /** The calendar date for a daily, "starter-3" for a starter. */
  id: string;
  kind: 'daily' | 'starter' | 'bonus' | 'expert' | 'pool' | 'built';
  number: number;
  /** "Daily Puzzle #8", "Starter 3". */
  name: string;
  size: { rows: number; cols: number };
  solution: string[][]; // '#' = black square
  cells: Record<string, { number?: number }>;
  words: PuzzleWord[];
  /** Judged from its words, how they cross and its clues. */
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Expert';
  /** A synonym Sunday: several answers share this clue. */
  theme?: { clue: string; words: { word: string; note: string }[] };
  /** Something several of its words share, said only after the solve: "-vorous", eating. */
  shared?: Shared;
  story?: Story;
}

/** The part some words have in common, what it means, and what the rest of each one means. */
export interface Shared {
  part: string;
  means: string;
  words: { word: string; note: string }[];
}

export interface PuzzleWord {
  id: string; // "1A", "2D"
  number: number;
  direction: 'across' | 'down';
  row: number;
  col: number;
  length: number;
  answer: string; // ALL CAPS
  clue: string;
  /** How hard the word itself is: 1 everyday, 2 known, 3 met in books,
   *  4 hard, 5 obscure. */
  level: number;
  isSATVocab: boolean;
  /** Taught, but from beyond the SAT. */
  arcane?: true;
  /** In a built puzzle, vocabulary they don't have: not marked, and not collected here. */
  stranger?: true;
  /** The SAT word this entry teaches: usually the answer itself, but ABATED
   *  teaches ABATE, and for a phrase it is the clue. RETALIATE clues GET EVEN. */
  vocab?: string;
  /** The clue, when it is an SAT word itself. Only the answer counts, but the results
   *  offer this one's meaning. */
  clueVocab?: { word: string; definition: string };
  /** The answer with its spaces, when the SAT word is the clue: a phrase, or a single
   *  word that means the same. */
  phrase?: string;
  definition?: string;
  /** Others here with a part in common, by id. Once one is in, the rest are half given. */
  kin?: string[];
  /** Sits in one of the long symmetric theme slots. */
  isMarquee?: boolean;
  /** A second clue, offered as a free hint: for a SAT word another angle on
   *  its meaning, for a playful clue the plain version. */
  altClue?: string;
  /** Trickier clue for Expert mode, where one has been written. */
  expertClue?: string;
  /** Other answers that fit the clue just as well. */
  fair?: string[];
  /** Its clue is a playful or tricky one, harder to answer than the plain one. */
  sly?: boolean;
  /** Its clue, Expert or not, is one that nearly everyone gets: no feat to see through. */
  plain?: boolean;
}

/** What the results of a first solve said, kept so they can be looked at again. */
export interface SolveResult {
  /** How each SAT word went. */
  how: Record<string, Solve>;
  /** SAT words this solve added to the collection. */
  fresh: string[];
  /** Ones recalled too soon to be mastered that day. */
  waits: string[];
  /** Ones already mastered before it. Missing from older results. */
  already?: string[];
  best: BestWord[];
  remembered: Remembered[];
  /** The clue that held them up, by id. */
  stuck?: string;
  /** Words the player then said they had guessed. */
  guessed?: string[];
  /** Words the player then said they knew well. */
  known?: string[];
  /** They already knew the word that "came back". */
  knewIt?: boolean;
  /** In a built puzzle, the level each word had before. */
  was?: Record<string, MasteryTier>;
  /** And the vocabulary in it that wasn't theirs. */
  met?: string[];
  /** They stopped once their own words were in. */
  early?: true;
  /** Over half the answers were given, so it did nothing for their streak. */
  given?: true;
  /** How they first spelled a word they knew: NECTER. */
  spelled?: Record<string, string>;
}

/** A pack a player got: puzzles picked for them from a pool. See data/draw.ts. */
export interface DrawnPack {
  pool: string;
  /** In playing order. */
  ids: string[];
  at: string; // ISO timestamp
}

export interface PuzzleCompletion {
  puzzleId: string;
  /** Fingerprint of the grid that was solved. */
  grid?: string;
  durationSeconds: number;
  wordsCollected: number;
  /** Checks and reveals used. */
  hints: number;
  /** Words were confirmed as they were typed, for at least part of the solve. */
  assisted: boolean;
  completedAt: string; // ISO timestamp
  /** Local calendar days it was played on, fixed at solve time so travel
   *  can't move them. Usually one; two when a solve crosses midnight. */
  days: string[];
  /** The missed day this won back, when a friend's link opened it in time. */
  rescued?: string;
  /** Missing for solves from before results were kept. */
  result?: SolveResult;
}

export type Avatar = 'owl' | 'fox' | 'lion' | 'shark' | 'wolf' | 'eagle';
export type Goal = '1200+' | '1400+' | '1500+' | '1600';
export type TestDate = '1month' | '3months' | '6months' | '1year' | 'unsure';

export interface UserProfile {
  id: string;
  username: string;
  avatar: Avatar;
  goal: Goal;
  testDate: TestDate;
  /** Derived from solve history on read; never trust a stored value. */
  streak: number;
  classId?: string;
  createdAt: string;
  /** When the player last edited it. Decides between two devices. */
  updatedAt?: string;
}

export interface PassageSubmission {
  id: string;
  userId: string;
  classId?: string;
  targetWords: string[];
  passage: string;
  scores: {
    accuracy: number;
    conciseness: number;
    creativity: number;
    overall: number;
  };
  wordFeedback: Array<{
    word: string;
    used: boolean;
    correct: boolean;
    note: string;
  }>;
  feedback: string;
  submittedAt: string;
}

/** An unfinished puzzle, saved on every change so leaving never costs work. */
/** How a word went in: as a word they plainly knew, nearly so, with some help from crossings,
 *  mostly from crossings though its clue was read, with difficulty, entirely
 *  through crossings, or by asking for it. */
export type Solve = 'sight' | 'cold' | 'partly' | 'helped' | 'struggled' | 'crossings' | 'revealed';

/** What a game remembers in order to tell. Word ids and "row,col" cells. */
export interface Evidence {
  /** The direction each letter was typed in. */
  via: Record<string, 'across' | 'down'>;
  /** Separate looks at each clue while it was unfinished. */
  looks: Record<string, number>;
  /** Clues first looked at with none of their letters in. Missing from games
   *  saved before this was kept. */
  early?: string[];
  /** For each word, when it was first right: how many letters had come from its
   *  own clue, looks at it, and whether the first letter was among them. Missing,
   *  or without the last, from games saved before this was kept. */
  got?: Record<string, [own: number, looks: number, first?: boolean]>;
  /** A good answer that wasn't the one, by word: see PuzzleWord.fair. Or the right
   *  one misspelled. */
  fair?: Record<string, string>;
  /** A word finished with one letter off, just now: put right before anything else is done, it was
   *  only a typo. `was` is what `fair` had for it, and `missed` that it was counted as a mistake. */
  typo?: { id: string; was?: string; missed?: boolean };
  /** The last letter typed, and the word it was really for if that was the one
   *  crossing it: see `strung` in src/game/evidence.ts. `run` when the letter
   *  before it went into the same answer. */
  last?: { key: string; strung?: string; run?: boolean };
  /** The letters each clue had at its last look that counted. Missing from older games. */
  at?: Record<string, string>;
  /** Words first completed with a wrong letter of their own. */
  missed: string[];
  /** Words a reveal was asked for. */
  helped: string[];
}

export interface SavedGame {
  letters: Record<string, string>;
  seconds: number;
  hints: number;
  /** Cells filled in by a reveal. */
  revealed: string[];
  /** Cells the player has been told are right, by a check or a reveal. */
  known: string[];
  assisted: boolean;
  /** Wrong letters when the grid was first full, or at the last check. */
  offBy: number | null;
  /** SAT words this solve added to the collection. */
  fresh: string[];
  /** Opened from a friend's link, so finishing it can win its day back. */
  rescue?: boolean;
  /** Words whose second clue has been shown. */
  reclued?: string[];
  /** The letters each clue had when they last left it, for "Vocab first". */
  seen?: Record<string, string>;
  /** Which grid the letters belong to. Missing in older saves. */
  grid?: string;
  /** Missing in games saved before words had starting levels. */
  evidence?: Evidence;
  /** The solve so far, keystroke by keystroke, and an id for this attempt. */
  trace?: string[];
  attempt?: string;
  /** When it was last played. Missing in older saves. */
  at?: number;
}

export interface Settings {
  haptics: boolean;
  /** Difficulties whose explanation they have closed. See data/levels.ts. */
  levelsMet?: string[];
  /** The day the opening was last shown. */
  openingOn?: string;
  /** Tell the player a word is right as soon as it is. Off by default: in a
   *  crossword the crossings should be what confirms an answer. */
  confirmWords: boolean;
  /** Hour of the daily reminder in local time, or null when off. */
  reminderHour: number | null;
  /** The offer after a daily has been answered, either way. */
  reminderAsked: boolean;
  /** First day of the last weekly recap opened. */
  recapSeen: string | null;
  /** The day that was, so that Home keeps showing it until the next. */
  recapSeenOn?: string;
  /** Times the player has said "not now" to an account, and the last day they did. */
  saveDeclined?: number;
  saveDeclinedOn?: string;
  /** The offer to add the website to the home screen was answered. */
  installAsked: boolean;
  /** Go to the starred words first. On in built puzzles, which are made of them, unless
   *  switched off there, and off in others unless switched on. */
  vocabFirst?: boolean;
  vocabFirstBuilt?: boolean;
  /** Someone has logged in on this device, so whoever is here now may well have an account. */
  hadAccount: boolean;
  /** Told on Home about the free packs for testers, and closed it. */
  giftSeen: boolean;
  /** Packs open when their card was last dismissed from the results. */
  packSeen: number;
  /** Earned packs whose opening has been shown. Missing from saves before there was one. */
  packCelebrated?: number;
  /** How the collection is sorted. */
  wordSort: 'newest' | 'az' | 'least' | 'best' | 'rarest';
  /** The sorts used before it, latest first, which settle ties. */
  wordSortBefore?: Settings['wordSort'][];
  /** Share how puzzles are solved, or null before being asked. */
  shareSolves: boolean | null;
}
