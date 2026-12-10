// input.js — keyboard turns and clickable controls. One key = one turn;
// bump an enemy to strike it, or use the named tactical actions.
export function createInput({ onMove, onAct, onNewRun }) {
  const MOVES = {
    arrowup: [0, -1], w: [0, -1], k: [0, -1],
    arrowdown: [0, 1], s: [0, 1], j: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], h: [-1, 0],
    arrowright: [1, 0], d: [1, 0], l: [1, 0],
  };
  const ACTIONS = {
    f: 'strike-nearest', v: 'shove', b: 'brace', g: 'counter',
    e: 'interact', '.': 'wait', 1: 'eat',
  };

  document.addEventListener('keydown', (event) => {
    if (event.target && event.target.tagName === 'INPUT') return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (MOVES[key]) { event.preventDefault(); onMove(...MOVES[key]); }
    else if (ACTIONS[key]) { event.preventDefault(); onAct(ACTIONS[key]); }
    else if (key === 'n') onNewRun();
  });

  // On-screen buttons mirror the keys (mouse play + discoverability).
  document.querySelectorAll('[data-move]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [dx, dy] = btn.dataset.move.split(',').map(Number);
      onMove(dx, dy);
    });
  });
  document.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => onAct(btn.dataset.act));
  });
}
