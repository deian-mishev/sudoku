import test from 'node:test';
import assert from 'node:assert/strict';
import { PUZZLES } from '../data/puzzles.js';
import { solve, grade, transformPuzzle, applyEntry, PEERS, bit } from '../src/sudoku.js';
for (const [level, puzzles] of Object.entries(PUZZLES)) {
  test(`${level}: all 100 puzzles are valid, uniquely solvable and graded correctly`, () => {
    assert.equal(puzzles.length, 100);
    assert.equal(new Set(puzzles).size, puzzles.length);
    for (const text of puzzles) {
      assert.match(text, /^[0-9]{81}$/);
      const puzzle = [...text].map(Number), result = solve(puzzle);
      assert.equal(result.count, 1); assert.equal(grade(puzzle), level);
      assert.ok(puzzle.every((n, i) => !n || result.solution[i] === n));
    }
  });
  test(`${level}: randomized variants preserve unique solutions and givens`, () => {
    for (const text of puzzles) {
      const transformed = transformPuzzle(text), result = solve(transformed);
      assert.equal(result.count, 1);
      assert.equal(transformed.filter(Boolean).length, [...text].filter(n => n !== '0').length);
    }
  });
}
test('solver rejects conflicting boards and detects ambiguous boards', () => {
  const board = Array(81).fill(0); board[0] = 1; board[1] = 1;
  assert.equal(solve(board).count, 0); assert.equal(solve(Array(81).fill(0)).count, 2);
});
test('notes toggle and entries remove peer notes without mutating the original state', () => {
  const state = { board: Array(81).fill(0), givens: Array(81).fill(0), notes: Array(81).fill(0) };
  state.notes[1] = bit(5) | bit(3); state.notes[40] = bit(5);
  const original = structuredClone(state), next = applyEntry(state, 0, 5);
  assert.equal(next.board[0], 5); assert.equal(next.notes[1], bit(3)); assert.equal(next.notes[40], bit(5)); assert.deepEqual(state, original);
  const note = applyEntry(state, 0, 7, true); assert.equal(note.notes[0], bit(7));
  assert.equal(applyEntry({ ...state, ...note }, 0, 7, true).notes[0], 0);
  state.givens[0] = 2; assert.equal(applyEntry(state, 0, 4), null);
  assert.equal(applyEntry({ ...state, completed: true }, 2, 4), null);
});
test('each cell has exactly 20 distinct peers and never itself', () => {
  PEERS.forEach((peers, i) => { assert.equal(peers.length, 20); assert.equal(new Set(peers).size, 20); assert.ok(!peers.includes(i)); });
});
