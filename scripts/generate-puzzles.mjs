import { mkdir, writeFile } from 'node:fs/promises';
import { solve, grade, transformPuzzle, LEVELS } from '../src/sudoku.js';
import { PUZZLES } from '../data/puzzles.js';
const target = 100;
let seed = 12012026;
const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
const bank = Object.fromEntries(LEVELS.map(level => [level, [...PUZZLES[level]]]));
const seen = new Set(Object.values(bank).flat());
const full = Array.from({ length: 81 }, (_, i) => (Math.floor(i / 9) * 3 + Math.floor(Math.floor(i / 9) / 3) + i % 9) % 9 + 1).join('');
for (let attempt = 0; attempt < 120000 && LEVELS.some(l => bank[l].length < target); attempt++) {
  const board = transformPuzzle(full, random);
  const order = Array.from({ length: 81 }, (_, i) => ({ i, key: random() })).sort((a, b) => a.key - b.key).map(x => x.i);
  let clues = 81;
  for (const i of order) {
    const previous = board[i]; board[i] = 0;
    if (solve(board).count !== 1) { board[i] = previous; continue; }
    clues--;
    if (clues <= 39) {
      const level = grade(board), puzzle = board.join('');
      if (bank[level].length < target && !seen.has(puzzle)) {
        bank[level].push(puzzle);
        seen.add(puzzle);
        console.log(`${level}: ${bank[level].length}/${target} (${clues} clues)`);
        break;
      }
    }
  }
}
if (LEVELS.some(l => bank[l].length < target)) throw new Error('Could not fill every difficulty');
await mkdir(new URL('../data/', import.meta.url), { recursive: true });
await writeFile(new URL('../data/puzzles.js', import.meta.url), `// Generated; each puzzle has one solution.\nexport const PUZZLES = ${JSON.stringify(bank, null, 2)};\n`);
