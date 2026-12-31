/**
 * Fills a crossword on the player's own device, round words they are still learning.
 * No server and nothing to pay for: the clues were written and tried out beforehand.
 *
 * Each square keeps the letters that both of its words allow, and every word put in is
 * followed through the whole grid before the next. It is a generator so that whoever runs
 * it can stop for breath: a phone may need several seconds, and must not freeze.
 */

/** What a word is to this player. */
export type Role = 'mine' | 'other' | 'plain';

export interface Entry {
  word: string;
  role: Role;
  /** Its clues, and how many in a hundred people get it from each with no letters in. */
  clues: { text: string; odds: number; seen?: boolean }[];
  /** What it is asked by instead, for vocabulary: its meaning. The clue is then the hint. */
  meaning?: string;
  /** An abbreviation or the like: a couple are fine. */
  dull?: boolean;
  /** How much it is wanted beside the targets, for one of theirs. 1 unless given. */
  pull?: number;
}

export interface Order {
  /** Columns. The layouts say how many rows. */
  size: number;
  /** Patterns of black squares: '#' and '.'. */
  layouts: string[];
  entries: Entry[];
  /** Words of theirs to build round, the ones that need it most first. */
  targets: string[];
  /** Which of those go in before others, lowest first. */
  turn?: Map<string, number>;
  /** How many of them it has to hold. */
  need: number;
  /** Vocabulary they don't have that it may hold, at most. */
  others: number;
  /** People and places, no two of which may cross. */
  names: Set<string>;
}

export interface Filled {
  grid: string;
  /** For each answer, which of its clues to show. */
  clue: Map<string, number>;
}

interface Slot { cells: number[]; bank: Bank }
interface Bank { words: Entry[]; blocks: number; has: Uint32Array[] }
interface State { left: Uint32Array[]; open: Int32Array }

const ALL = (1 << 26) - 1;
const top = (x: number) => 31 - Math.clz32(x);

function countBits(x: number): number {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function banks(entries: Entry[]): Map<number, Bank> {
  const by = new Map<number, Entry[]>();
  for (const e of entries) by.set(e.word.length, [...(by.get(e.word.length) ?? []), e]);
  return new Map([...by].map(([n, words]) => {
    const blocks = (words.length + 31) >> 5;
    const has = Array.from({ length: n * 26 }, () => new Uint32Array(blocks));
    words.forEach((e, i) => {
      for (let j = 0; j < n; j++) has[j * 26 + e.word.charCodeAt(j) - 65][i >> 5] |= 1 << (i & 31);
    });
    return [n, { words, blocks, has }];
  }));
}

/** Two answers a solver would take for the same word: ERASE beside ERASED. */
export function related(a: string, b: string): boolean {
  const [x, y] = a.length <= b.length ? [a, b] : [b, a];
  return (y.startsWith(x) && y.length - x.length <= 4) || (x.length >= 4 && y.endsWith(x)) || (x.length >= 5 && x.slice(0, 5) === y.slice(0, 5));
}

/** So ordinary that seeing one in a clue gives nothing away. */
const PLAIN = new Set(
  'THE AND FOR WITH NOT YOU YOUR ONE ITS ARE WAS HAS THAT THIS FROM INTO WHO CAN ALL BUT HIS HER SHE HIM THEY THEM THAN LIKE OFF GET HOW WHAT WHEN VERY EACH HAD HAVE BEEN OUT ONCE'.split(' '),
);
/** Where two words cross, most people must know one of them from its clue. */
const SURE = 60;

/** Steps to try from one start before it is better to begin again. */
const PATIENCE = 70;
const BRANCHES = 8;
const MOST_DULL = 2;

/** Runs of open squares in a grid `n` wide, across and then down for each number: the order
 *  clues are in. */
export function runs(layout: string, n: number): number[][] {
  const rows = layout.length / n;
  const black = (r: number, c: number) => r < 0 || c < 0 || r >= rows || c >= n || layout[r * n + c] === '#';
  const out: number[][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < n; c++) {
      if (black(r, c)) continue;
      for (const [dr, dc] of [[0, 1], [1, 0]]) {
        if (!black(r - dr, c - dc) || black(r + dr, c + dc)) continue;
        const cells: number[] = [];
        for (let y = r, x = c; !black(y, x); y += dr, x += dc) cells.push(y * n + x);
        out.push(cells);
      }
    }
  }
  return out;
}

/** Yields between steps. Ends with a puzzle, or with nothing when no pattern can take these
 *  words at all. Otherwise whoever runs it decides when to give up. */
export function* build(order: Order, random: () => number = Math.random): Generator<undefined, Filled | undefined> {
  const { size: n, layouts, need, others, names } = order;
  const byLength = banks(order.entries);
  const entry = new Map(order.entries.map((e) => [e.word, e]));
  const targets = order.targets.map((w) => entry.get(w)).filter((e): e is Entry => !!e);
  const places = new Map(targets.map((e) => [e.word, byLength.get(e.word.length)!.words.indexOf(e)]));
  /** Each pattern as it is before anything goes in, or null if nothing can. */
  const starts = new Map<string, State | null>();

  for (;;) {
    yield;
    const layout = layouts[Math.floor(random() * layouts.length)];
    const cells = runs(layout, n);
    if (cells.some((c) => !byLength.has(c.length))) {
      starts.set(layout, null);
      if (starts.size === layouts.length && [...starts.values()].every((x) => x === null)) return undefined;
      continue;
    }
    const slots: Slot[] = cells.map((c) => ({ cells: c, bank: byLength.get(c.length)! }));
    const at: number[][] = Array.from({ length: layout.length }, () => []);
    slots.forEach((s, i) => s.cells.forEach((x) => at[x].push(i)));

    /** Follows a change through the grid. False when some word has nothing left. */
    const settle = (s: State, changed: number[]): boolean => {
      const queue = [...changed];
      while (queue.length > 0) {
        const i = queue.pop()!;
        const { cells: c, bank } = slots[i];
        const left = s.left[i];
        let any = 0;
        for (let b = 0; b < bank.blocks; b++) {
          let v = left[b] | 0;
          for (let j = 0; j < c.length && v; j++) {
            let fits = 0;
            for (let m = s.open[c[j]]; m; m &= m - 1) fits |= bank.has[j * 26 + top(m & -m)][b];
            v &= fits;
          }
          left[b] = v;
          any |= v;
        }
        if (!any) return false;
        for (let j = 0; j < c.length; j++) {
          const was = s.open[c[j]];
          let now = 0;
          for (let m = was; m; m &= m - 1) {
            const letter = top(m & -m);
            const has = bank.has[j * 26 + letter];
            for (let b = 0; b < bank.blocks; b++) {
              if (has[b] & left[b]) {
                now |= 1 << letter;
                break;
              }
            }
          }
          if (now === was) continue;
          s.open[c[j]] = now;
          for (const o of at[c[j]]) if (o !== i && !queue.includes(o)) queue.push(o);
        }
      }
      return true;
    };
    const put = (s: State, i: number, index: number): State | undefined => {
      const next = { left: s.left.map((x) => x.slice()), open: s.open.slice() };
      next.left[i].fill(0);
      next.left[i][index >> 5] = 1 << (index & 31);
      return settle(next, [i]) ? next : undefined;
    };

    let ready = starts.get(layout);
    if (ready === undefined) {
      const fresh: State = {
        left: slots.map(({ bank }) => {
          const full = new Uint32Array(bank.blocks).fill(0xffffffff);
          const spare = bank.words.length & 31;
          if (spare) full[bank.blocks - 1] = (1 << spare) - 1;
          return full;
        }),
        open: new Int32Array(layout.length).fill(ALL),
      };
      ready = settle(fresh, slots.map((_, i) => i)) ? fresh : null;
      starts.set(layout, ready);
    }
    if (!ready) {
      if (starts.size === layouts.length && [...starts.values()].every((x) => x === null)) return undefined;
      continue;
    }
    let state: State = { left: ready.left.map((x) => x.slice()), open: ready.open.slice() };

    // Their words first. Only ever where one still fits, and only while enough of them do.
    const used: string[] = [];
    const done = slots.map(() => false);
    let placed = 0;
    let stuck = false;
    while (placed < need && !stuck) {
      yield;
      const spots: { slot: number; index: number; e: Entry; turn: number }[] = [];
      const hopeful = new Set<string>();
      targets.forEach((e, rank) => {
        if (used.some((u) => related(u, e.word))) return;
        const index = places.get(e.word)!;
        slots.forEach((s, slot) => {
          if (done[slot] || s.cells.length !== e.word.length || !((state.left[slot][index >> 5] >>> (index & 31)) & 1)) return;
          hopeful.add(e.word);
          // The most needed are the likeliest to be tried.
          spots.push({ slot, index, e, turn: (order.turn?.get(e.word) ?? 0) + (random() * (1 + rank / targets.length)) / 2 });
        });
      });
      if (hopeful.size < need - placed) break;
      const { slot, index, e } = spots.reduce((a, b) => (b.turn < a.turn ? b : a));
      const next = put(state, slot, index);
      if (next) {
        state = next;
        done[slot] = true;
        used.push(e.word);
        placed += 1;
      } else {
        // Never here, then, and that may settle something elsewhere.
        state.left[slot][index >> 5] &= ~(1 << (index & 31));
        stuck = !settle(state, [slot]);
      }
    }
    if (placed < need) continue;

    // Then the rest, always the word with the fewest ways left.
    let steps = 0;
    let strangers = 0;
    let dull = 0;
    const fill = function* (s: State): Generator<undefined, State | undefined> {
      yield;
      if (++steps > PATIENCE) return undefined;
      let at_ = -1;
      let fewest = Infinity;
      for (let i = 0; i < slots.length; i++) {
        if (done[i]) continue;
        let ways = 0;
        for (const v of s.left[i]) ways += countBits(v);
        if (ways < fewest) [fewest, at_] = [ways, i];
      }
      if (at_ < 0) return s;
      const { bank } = slots[at_];
      const options: { index: number; worth: number }[] = [];
      s.left[at_].forEach((block, b) => {
        for (let v = block | 0; v; v &= v - 1) {
          const index = b * 32 + top(v & -v);
          const e = bank.words[index];
          if ((e.role === 'other' && strangers >= others) || (e.dull && dull >= MOST_DULL)) continue;
          options.push({
            index,
            worth: e.clues[0].odds / 100 + (e.role === 'mine' ? e.pull ?? 1 : e.role === 'other' ? -0.3 : 0) - (e.dull ? 0.8 : 0) + random() * 1.5,
          });
        }
      });
      options.sort((a, b) => b.worth - a.worth);
      done[at_] = true;
      let tried = 0;
      for (const { index } of options) {
        if (tried >= BRANCHES) break;
        const e = bank.words[index];
        if (used.some((u) => related(u, e.word))) continue;
        tried += 1;
        const next = put(s, at_, index);
        if (!next) continue;
        used.push(e.word);
        if (e.role === 'other') strangers += 1;
        if (e.dull) dull += 1;
        const whole = yield* fill(next);
        if (whole) return whole;
        used.pop();
        if (e.role === 'other') strangers -= 1;
        if (e.dull) dull -= 1;
      }
      done[at_] = false;
      return undefined;
    };
    const whole: State | undefined = yield* fill(state);
    if (!whole) continue;

    const grid = [...layout].map((ch, x) => (ch === '#' ? '#' : String.fromCharCode(65 + top(whole.open[x])))).join('');
    const clue = pickClues(grid, slots.map((s) => s.cells), entry, names);
    if (clue) return { grid, clue };
  }
}

/** A clue for each answer: none that gives another answer away or is used twice, and no
 *  square where neither is one most people get. Undefined when that can't be done. */
function pickClues(
  grid: string, cells: number[][], entry: Map<string, Entry>, names: Set<string>,
): Map<string, number> | undefined {
  const answers = cells.map((c) => c.map((x) => grid[x]).join(''));
  const inGrid = new Set(answers.filter((a) => !PLAIN.has(a)));
  if (new Set(answers).size < answers.length) return undefined;
  const said = new Set<string>();
  const out = new Map<string, number>();
  const odds = new Map<string, number>();
  for (const a of answers) {
    const { role, clues, meaning } = entry.get(a)!;
    const gives = (text: string) => (text.toUpperCase().match(/[A-Z]+/g) ?? []).some((t) => t !== a && inGrid.has(t));
    if (meaning && (gives(meaning) || said.has(meaning.toLowerCase()))) return undefined;
    const fair = clues
      .map((c, i) => ({ ...c, i }))
      .filter((c) => !said.has(c.text.toLowerCase()) && !gives(c.text));
    if (fair.length === 0) return undefined;
    // One of theirs is asked in a way it hasn't been, if there is one.
    fair.sort((x, y) => (role === 'mine' ? Number(!!x.seen) - Number(!!y.seen) : 0) || y.odds - x.odds);
    out.set(a, fair[0].i);
    odds.set(a, fair[0].odds);
    said.add(fair[0].text.toLowerCase());
    if (meaning) said.add(meaning.toLowerCase());
  }
  const at = new Map<number, string>();
  for (let i = 0; i < cells.length; i++) {
    for (const x of cells[i]) {
      const other = at.get(x);
      if (!other) at.set(x, answers[i]);
      else if (Math.max(odds.get(other)!, odds.get(answers[i])!) < SURE || (names.has(other) && names.has(answers[i]))) return undefined;
    }
  }
  return out;
}
