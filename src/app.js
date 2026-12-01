import { PUZZLES } from '../data/puzzles.js';
import { LEVELS, PEERS, bit, solve, transformPuzzle, applyEntry } from './sudoku.js';

const $ = selector => document.querySelector(selector);
const STORAGE_KEY = 'sudoku.game.v1';
const title = text => text[0].toUpperCase() + text.slice(1);
const formatTime = seconds => `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
let state, solution, selected = -1, noteMode = false, paused = false, lastTick = Date.now(), toastTimeout;
let storageAvailable = true;

const isBoard = value => Array.isArray(value) && value.length === 81 && value.every(n => Number.isInteger(n) && n >= 0 && n <= 9);
const isNotes = value => Array.isArray(value) && value.length === 81 && value.every(n => Number.isInteger(n) && n >= 0 && n <= 511);
function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || saved.version !== 1 || !LEVELS.includes(saved.level) || !isBoard(saved.givens) || !isBoard(saved.board) || !isNotes(saved.notes)) return false;
    if (!saved.givens.every((n, i) => !n || saved.board[i] === n) || !Number.isFinite(saved.elapsed) || saved.elapsed < 0 || !Number.isInteger(saved.mistakes) || saved.mistakes < 0) return false;
    const result = solve(saved.givens);
    if (result.count !== 1) return false;
    solution = result.solution;
    state = { ...saved, completed: saved.board.every((n, i) => n === solution[i]), elapsed: Math.floor(saved.elapsed) };
    delete state.history; // Discard undo data from older saved games.
    selected = Number.isInteger(saved.selected) && saved.selected >= 0 && saved.selected < 81 ? saved.selected : state.board.indexOf(0);
    return true;
  } catch { return false; }
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, version: 1, selected })); storageAvailable = true; }
  catch { storageAvailable = false; }
  $('#save-status').innerHTML = storageAvailable ? '<svg aria-hidden="true"><use href="#i-check"/></svg>Saved' : 'Saving unavailable';
  $('#save-status').title = storageAvailable ? 'Saved in this browser on this device' : 'Browser storage is unavailable. Keep this tab open to retain your game.';
}
function newGame(level) {
  const options = PUZZLES[level];
  const index = Math.floor(Math.random() * options.length);
  const givens = transformPuzzle(options[index]);
  solution = solve(givens, 1).solution;
  state = { level, givens, board: [...givens], notes: Array(81).fill(0), elapsed: 0, mistakes: 0, completed: false };
  selected = givens.indexOf(0); noteMode = false; paused = false; lastTick = Date.now();
  save(); render();
}

const cells = [];
for (let row = 0; row < 9; row++) {
  const wrapper = document.createElement('div'); wrapper.className = 'board-row'; wrapper.setAttribute('role', 'row'); wrapper.setAttribute('aria-rowindex', row + 1);
  for (let col = 0; col < 9; col++) {
    const cell = document.createElement('button');
    cell.type = 'button'; cell.className = 'cell'; cell.dataset.index = row * 9 + col;
    cell.setAttribute('role', 'gridcell'); cell.setAttribute('aria-colindex', col + 1);
    wrapper.append(cell); cells.push(cell);
  }
  $('#board').append(wrapper);
}
const eraseKey = $('#erase-button');
for (let digit = 1; digit <= 9; digit++) {
  const button = document.createElement('button'); button.className = 'number-button'; button.dataset.number = digit;
  button.innerHTML = `<span>${digit}</span><small></small>`; eraseKey.before(button);
}
function render() {
  const selectedNumber = state.board[selected];
  cells.forEach((cell, i) => {
    const value = state.board[i];
    const error = value && !state.givens[i] && value !== solution[i];
    cell.className = ['cell', state.givens[i] && 'given', selected >= 0 && PEERS[selected].includes(i) && 'peer', value && value === selectedNumber && 'match', i === selected && 'selected', error && 'error'].filter(Boolean).join(' ');
    cell.tabIndex = i === selected ? 0 : -1;
    cell.setAttribute('aria-selected', String(i === selected));
    cell.setAttribute('aria-readonly', String(Boolean(state.givens[i])));
    cell.setAttribute('aria-invalid', String(Boolean(error)));
    const noteNumbers = Array.from({ length: 9 }, (_, j) => j + 1).filter(n => state.notes[i] & bit(n));
    cell.setAttribute('aria-label', `Row ${Math.floor(i / 9) + 1}, column ${i % 9 + 1}, ${value ? `${value}${state.givens[i] ? ', fixed' : ''}${error ? ', incorrect' : ''}` : `empty${noteNumbers.length ? ', notes ' + noteNumbers.join(', ') : ''}`}`);
    if (value) cell.textContent = value;
    else if (noteNumbers.length) cell.innerHTML = `<span class="notes" aria-hidden="true">${Array.from({ length: 9 }, (_, j) => `<span>${state.notes[i] & bit(j + 1) ? j + 1 : ''}</span>`).join('')}</span>`;
    else cell.textContent = '';
  });
  const filled = state.board.filter(Boolean).length;
  $('#filled-count').textContent = filled;
  $('#progress').setAttribute('aria-valuenow', filled);
  $('#progress-fill').style.width = `${filled / 81 * 100}%`;
  $('#difficulty-label').textContent = title(state.level);
  $('#mistakes').textContent = state.mistakes;
  $('#timer').textContent = formatTime(state.elapsed);
  $('#notes-button').setAttribute('aria-pressed', String(noteMode));
  $('#notes-badge').textContent = noteMode ? 'On' : 'Off';
  $('#pad-title').textContent = noteMode ? 'Pencil marks' : 'Number pad';
  $('#erase-button').disabled = paused || state.completed || selected < 0 || Boolean(state.givens[selected]) || (!state.board[selected] && !state.notes[selected]);
  $('#notes-button').disabled = paused || state.completed;
  $('#pause-button').disabled = state.completed;
  $('#pause-overlay').hidden = !paused;
  $('#board').inert = paused;
  $('#board').setAttribute('aria-hidden', String(paused));
  $('#pause-button').setAttribute('aria-label', paused ? 'Resume game' : 'Pause game');
  $('#pause-button use').setAttribute('href', paused ? '#i-play' : '#i-pause');
  $('#control-tip').textContent = state.completed ? 'Solved. Choose New game to play again.' : paused ? 'Resume to enter numbers.' : noteMode ? 'Tap a number to add or remove a note.' : 'Tap a cell, then a number.';
  document.querySelectorAll('.number-button').forEach(button => {
    const n = Number(button.dataset.number), remaining = Math.max(0, 9 - state.board.filter(v => v === n).length);
    button.querySelector('small').textContent = `${remaining} left`;
    button.classList.toggle('exhausted', remaining === 0);
    button.disabled = paused || state.completed;
    button.setAttribute('aria-label', `${noteMode ? 'Toggle note' : 'Enter'} ${n}, ${remaining} remaining`);
  });
}
function select(index, focus = false) { selected = index; render(); if (focus) cells[index].focus({ preventScroll: true }); }
function announce(message) { $('#announcement').textContent = message; }
function toast(message) { clearTimeout(toastTimeout); $('#toast').textContent = message; $('#toast').hidden = false; toastTimeout = setTimeout(() => { $('#toast').hidden = true; }, 2500); }
function enter(value) {
  if (paused || state.completed) return;
  if (selected < 0) { toast('Select an empty cell first.'); return; }
  if (state.givens[selected]) { toast('This number is fixed. Choose an empty cell.'); return; }
  const next = applyEntry(state, selected, value, noteMode && value !== 0);
  if (!next) return;
  if (value && !noteMode && value !== solution[selected] && state.board[selected] !== value) {
    state.mistakes++;
    announce('Incorrect number. You can erase it or try another.');
  }
  Object.assign(state, next);
  if (state.board.every((n, i) => n === solution[i])) { state.completed = true; showWin(); }
  save(); render();
}
function toggleNotes() { if (paused || state.completed) return; noteMode = !noteMode; render(); announce(`Notes ${noteMode ? 'on' : 'off'}.`); }
function togglePause() { if (state.completed) return; paused = !paused; lastTick = Date.now(); save(); render(); }
function openDialog(selector) { $(selector).showModal(); lastTick = Date.now(); }
function showWin() {
  $('#win-level').textContent = title(state.level); $('#win-time').textContent = formatTime(state.elapsed); $('#win-mistakes').textContent = state.mistakes;
  announce(`Puzzle complete in ${formatTime(state.elapsed)}.`); openDialog('#win-dialog');
}
function chooseGame() {
  $('#replace-notice').hidden = state.completed || !(state.board.some((n, i) => n !== state.givens[i]) || state.notes.some(Boolean));
  openDialog('#new-game-dialog');
}

$('#board').addEventListener('click', event => { const cell = event.target.closest('[data-index]'); if (cell && !paused) select(Number(cell.dataset.index)); });
$('#number-pad').addEventListener('click', event => { const key = event.target.closest('[data-number]'); if (key) enter(Number(key.dataset.number)); });
$('#erase-button').addEventListener('click', () => enter(0));
$('#notes-button').addEventListener('click', toggleNotes);
$('#pause-button').addEventListener('click', togglePause);
$('#resume-button').addEventListener('click', togglePause);
$('#new-game-button').addEventListener('click', chooseGame);
$('#difficulty-button').addEventListener('click', chooseGame);
$('#play-again-button').addEventListener('click', () => { $('#win-dialog').close(); chooseGame(); });
document.querySelectorAll('.close-dialog').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.addEventListener('close', () => { lastTick = Date.now(); });
  dialog.addEventListener('click', event => {
    const rect = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close();
  });
});
document.querySelectorAll('[data-level]').forEach(button => button.addEventListener('click', () => {
  newGame(button.dataset.level); $('#new-game-dialog').close(); toast(`${title(state.level)} puzzle ready.`);
}));
document.addEventListener('keydown', event => {
  if (document.querySelector('dialog[open]') || /INPUT|SELECT|TEXTAREA/.test(event.target.tagName) || event.altKey) return;
  const key = event.key.toLowerCase();
  if (event.ctrlKey || event.metaKey) return;
  if (paused) return;
  if (/^[1-9]$/.test(key)) { event.preventDefault(); enter(Number(key)); }
  else if (key === 'delete' || key === 'backspace' || key === '0') { event.preventDefault(); enter(0); }
  else if (key === 'n') { event.preventDefault(); toggleNotes(); }
  else if (key.startsWith('arrow')) {
    event.preventDefault();
    const i = Math.max(0, selected), r = Math.floor(i / 9), c = i % 9;
    const next = key === 'arrowup' ? Math.max(0, r - 1) * 9 + c : key === 'arrowdown' ? Math.min(8, r + 1) * 9 + c : key === 'arrowleft' ? r * 9 + Math.max(0, c - 1) : r * 9 + Math.min(8, c + 1);
    select(next, true);
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !paused && !state.completed) { paused = true; save(); render(); }
  lastTick = Date.now();
});
window.addEventListener('pagehide', save);
if (restore()) { save(); render(); } else newGame('easy');
setInterval(() => {
  const now = Date.now(), delta = Math.floor((now - lastTick) / 1000);
  if (delta <= 0) return;
  lastTick += delta * 1000;
  if (paused || state.completed || document.hidden || document.querySelector('dialog[open]')) return;
  state.elapsed += delta; $('#timer').textContent = formatTime(state.elapsed);
  if (state.elapsed % 5 === 0) save();
}, 250);

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => { /* Online play still works if offline caching is unavailable. */ });
