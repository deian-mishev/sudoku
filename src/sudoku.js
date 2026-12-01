export const LEVELS = ['easy', 'medium', 'hard', 'expert'];
export const ALL = 0x1ff;
export const bit = n => 1 << (n - 1);
export const digits = mask => Array.from({ length: 9 }, (_, i) => i + 1).filter(n => mask & bit(n));
export const UNITS = [
  ...Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => r * 9 + c)),
  ...Array.from({ length: 9 }, (_, c) => Array.from({ length: 9 }, (_, r) => r * 9 + c)),
  ...Array.from({ length: 9 }, (_, b) => Array.from({ length: 9 }, (_, i) => (Math.floor(b / 3) * 3 + Math.floor(i / 3)) * 9 + (b % 3) * 3 + i % 3)),
];
export const PEERS = Array.from({ length: 81 }, (_, i) => [...new Set(UNITS.filter(u => u.includes(i)).flat())].filter(j => j !== i));
export function candidates(board, index) {
  return board[index] ? 0 : PEERS[index].reduce((mask, j) => mask & ~bit(board[j]), ALL);
}
export function solve(board, limit = 2) {
  const cells = [...board];
  let count = 0, solution = null;
  if (cells.length !== 81 || cells.some((v, i) => !Number.isInteger(v) || v < 0 || v > 9 || (v && PEERS[i].some(j => j < i && cells[j] === v)))) return { count, solution };
  function visit() {
    let best = -1, options = null;
    for (let i = 0; i < 81; i++) {
      if (cells[i]) continue;
      const available = digits(candidates(cells, i));
      if (!available.length) return;
      if (!options || available.length < options.length) { best = i; options = available; }
      if (available.length === 1) break;
    }
    if (best === -1) { count++; solution ??= [...cells]; return; }
    for (const n of options) { cells[best] = n; visit(); if (count >= limit) break; }
    cells[best] = 0;
  }
  visit();
  return { count, solution };
}
function combinations(items, size, start = 0, prefix = [], out = []) {
  if (prefix.length === size) { out.push(prefix); return out; }
  for (let i = start; i <= items.length - size + prefix.length; i++) combinations(items, size, i + 1, [...prefix, items[i]], out);
  return out;
}
// Expert means the implemented human-style logical techniques cannot finish.
export function grade(puzzle) {
  const board = [...puzzle], masks = board.map((_, i) => candidates(board, i));
  let rank = 0;
  function place(i, n) { board[i] = n; masks[i] = 0; for (const p of PEERS[i]) masks[p] &= ~bit(n); }
  while (board.includes(0)) {
    let changed = false;
    for (let i = 0; i < 81; i++) if (!board[i] && digits(masks[i]).length === 1) { place(i, digits(masks[i])[0]); changed = true; break; }
    if (changed) continue;
    for (const unit of UNITS) {
      for (let n = 1; n <= 9; n++) {
        const spots = unit.filter(i => masks[i] & bit(n));
        if (spots.length === 1) { place(spots[0], n); changed = true; break; }
      }
      if (changed) break;
    }
    if (changed) continue;
    for (const unit of UNITS) {
      for (let n = 1; n <= 9; n++) {
        const spots = unit.filter(i => masks[i] & bit(n));
        if (spots.length < 2) continue;
        for (const other of UNITS) {
          if (other === unit || !spots.every(i => other.includes(i))) continue;
          for (const i of other) if (!unit.includes(i) && masks[i] & bit(n)) { masks[i] &= ~bit(n); changed = true; }
        }
      }
      if (changed) break;
    }
    if (changed) { rank = Math.max(rank, 1); continue; }
    for (const size of [2, 3, 4]) {
      for (const unit of UNITS) {
        const spots = unit.filter(i => masks[i] && digits(masks[i]).length <= size);
        for (const subset of combinations(spots, size)) {
          const union = subset.reduce((m, i) => m | masks[i], 0);
          if (digits(union).length !== size) continue;
          for (const i of unit) if (!subset.includes(i) && masks[i] & union) { masks[i] &= ~union; changed = true; }
          if (changed) break;
        }
        if (changed) break;
      }
      if (changed) { rank = Math.max(rank, size === 2 ? 1 : 2); break; }
    }
    if (changed) continue;
    for (let axis = 0; axis < 2 && !changed; axis++) {
      const lines = UNITS.slice(axis * 9, axis * 9 + 9);
      for (let n = 1; n <= 9 && !changed; n++) {
        const pairs = lines.map(u => u.filter(i => masks[i] & bit(n)));
        for (let a = 0; a < 9 && !changed; a++) for (let b = a + 1; b < 9 && !changed; b++) {
          const position = i => axis === 0 ? i % 9 : Math.floor(i / 9);
          if (pairs[a].length !== 2 || pairs[b].length !== 2 || pairs[a].some((i, j) => position(i) !== position(pairs[b][j]))) continue;
          const positions = pairs[a].map(position);
          for (let c = 0; c < 9; c++) if (c !== a && c !== b) for (const i of lines[c]) if (positions.includes(position(i)) && masks[i] & bit(n)) { masks[i] &= ~bit(n); changed = true; }
        }
      }
    }
    if (changed) { rank = 2; continue; }
    return 'expert';
  }
  return LEVELS[rank];
}
export function transformPuzzle(puzzle, random = Math.random) {
  const shuffled = values => values.map(v => ({ v, key: random() })).sort((a, b) => a.key - b.key).map(x => x.v);
  const order = () => shuffled([0, 1, 2]).flatMap(b => shuffled([0, 1, 2]).map(i => b * 3 + i));
  const rows = order(), cols = order(), numbers = [0, ...shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9])], transpose = random() < 0.5;
  return Array.from({ length: 81 }, (_, i) => {
    const r = rows[Math.floor(i / 9)], c = cols[i % 9];
    return numbers[Number(puzzle[transpose ? c * 9 + r : r * 9 + c])];
  });
}
export function applyEntry(state, index, value, noteMode = false) {
  if (state.givens[index] || state.completed) return null;
  const next = { board: [...state.board], notes: [...state.notes] };
  if (noteMode && value) {
    if (next.board[index]) return null;
    next.notes[index] ^= bit(value);
  } else {
    next.board[index] = value;
    next.notes[index] = 0;
    if (value) for (const peer of PEERS[index]) next.notes[peer] &= ~bit(value);
  }
  if (next.board.every((v, i) => v === state.board[i]) && next.notes.every((v, i) => v === state.notes[i])) return null;
  return next;
}
