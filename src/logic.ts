// Game rules only. No graphics here.
export const CAPACITY = 4;
export type Box = number[];          // part ids, last item = top
export type Board = Box[];
export type Move = [from: number, to: number];
export interface Level { board: Board; moveLimit: number; solution: Move[] }

export function canMove(board: Board, from: number, to: number): boolean {
  const a = board[from], b = board[to];
  if (from === to || a.length === 0 || b.length >= CAPACITY) return false;
  return b.length === 0 || b[b.length - 1] === a[a.length - 1];
}

export function applyMove(board: Board, [from, to]: Move): Board {
  const next = board.map((box) => [...box]);
  next[to].push(next[from].pop()!);
  return next;
}

export const isComplete = (box: Box) =>
  box.length === CAPACITY && box.every((d) => d === box[0]);

export const isSolved = (board: Board) =>
  board.every((box) => box.length === 0 || isComplete(box));

// ---------- difficulty ----------
// Levels 1-2 are the easy warm-up. From level 3 EVERY level is harder than the one
// before: the board grows quickly (more part types, then fewer empty bins), the move
// limit gets tighter each level, and the game picks the hardest of several boards.
// The board holds at most 8 bins, so after about level 8 the puzzle cannot grow any
// more; from there on the move limit keeps tightening, down to a floor.
const BOARD: [types: number, empties: number][] = [
  [3, 2], // levels 1-2
  [4, 2], // level 3
  [5, 2], // level 4
  [6, 2], // level 5
  [6, 1], // level 6
  [7, 1], // level 7 onwards
];

export function difficulty(level: number) {
  const tier = level < 3 ? 0 : level - 2; // one step per level from level 3
  const [types, empties] = BOARD[Math.min(tier, BOARD.length - 1)];
  return {
    tier,
    types,
    empties,
    // limit = best solution x factor. 2.0 at the start, then 1.82, 1.74, 1.66 ... down to 1.15
    moveFactor: tier === 0 ? 2.0 : Math.max(1.15, 1.9 - 0.08 * tier),
    candidates: tier === 0 ? 1 : Math.min(2 + 2 * tier, 12),
  };
}

// ---------- solving ----------
const boardKey = (board: Board) => board.map((b) => b.join(',')).sort().join('|');

/** Parts that sit on top of a different part have to move at least once. */
function estimate(board: Board): number {
  let h = 0;
  for (const box of board) {
    if (!box.length) continue;
    let run = 1;
    while (run < box.length && box[run] === box[0]) run++;
    h += box.length - run;
  }
  return h;
}

/** Plain depth-first search. Finds a winning list of moves, not always a short one. */
export function solve(start: Board, maxStates = 50000): Move[] | null {
  const seen = new Set<string>();
  const path: Move[] = [];

  function search(board: Board): boolean {
    if (isSolved(board)) return true;
    const key = boardKey(board);
    if (seen.has(key) || seen.size >= maxStates) return false;
    seen.add(key);
    for (let from = 0; from < board.length; from++) {
      if (isComplete(board[from])) continue;
      for (let to = 0; to < board.length; to++) {
        if (!canMove(board, from, to)) continue;
        path.push([from, to]);
        if (search(applyMove(board, [from, to]))) return true;
        path.pop();
      }
    }
    return false;
  }

  return search(start) ? path : null;
}

interface Node { board: Board; key: string; g: number; f: number; parent: Node | null; move: Move | null }

/** Weighted A* search: finds a winning list that is close to the shortest. */
export function solveShort(start: Board, maxStates = 30000): Move[] | null {
  const heap: Node[] = [];
  const push = (n: Node) => {
    heap.push(n);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].f <= heap[i].f) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = (): Node => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l].f < heap[m].f) m = l;
        if (r < heap.length && heap[r].f < heap[m].f) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };

  const bestCost = new Map<string, number>();
  const first: Node = { board: start, key: boardKey(start), g: 0, f: 2 * estimate(start), parent: null, move: null };
  bestCost.set(first.key, 0);
  push(first);

  let expanded = 0;
  while (heap.length && expanded < maxStates) {
    const node = pop();
    if (node.g > (bestCost.get(node.key) ?? Infinity)) continue; // an older, worse route
    if (isSolved(node.board)) {
      const moves: Move[] = [];
      for (let n: Node | null = node; n && n.move; n = n.parent) moves.push(n.move);
      return moves.reverse();
    }
    expanded++;
    const { board } = node;
    for (let from = 0; from < board.length; from++) {
      if (isComplete(board[from])) continue;
      const mixed = board[from].some((d) => d !== board[from][0]);
      for (let to = 0; to < board.length; to++) {
        if (!canMove(board, from, to)) continue;
        if (!mixed && board[to].length === 0) continue; // moving a tidy stack to an empty bin gains nothing
        const next = applyMove(board, [from, to]);
        const key = boardKey(next);
        const g = node.g + 1;
        if ((bestCost.get(key) ?? Infinity) <= g) continue;
        bestCost.set(key, g);
        push({ board: next, key, g, f: g + 2 * estimate(next), parent: node, move: [from, to] });
      }
    }
  }
  return null;
}

// ---------- level creation ----------
/** Same seed always gives the same random numbers, so levels are repeatable. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function candidate(level: number, index: number, types: number, empties: number) {
  const rand = random(level * 7919 + index * 104729 + 1);
  for (;;) {
    const items = Array.from({ length: types * CAPACITY }, (_, i) => i % types);
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    const board: Board = Array.from({ length: types }, (_, i) =>
      items.slice(i * CAPACITY, (i + 1) * CAPACITY));
    for (let i = 0; i < empties; i++) board.push([]);
    if (board.some(isComplete)) continue;

    const solution = solveShort(board) ?? solve(board);
    if (solution) return { board, solution };
  }
}

const made = new Map<number, Level>();

export function createLevel(level: number): Level {
  const known = made.get(level);
  if (known) return known;

  const d = difficulty(level);
  let best = candidate(level, 0, d.types, d.empties);
  for (let i = 1; i < d.candidates; i++) {
    const other = candidate(level, i, d.types, d.empties);
    if (other.solution.length > best.solution.length) best = other; // the harder board wins
  }

  const result = {
    board: best.board,
    solution: best.solution,
    moveLimit: Math.ceil(best.solution.length * d.moveFactor),
  };
  if (made.size >= 6) made.delete(made.keys().next().value!);
  made.set(level, result);
  return result;
}
