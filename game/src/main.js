// main.js — boot: read ?seed= / ?shot=, create the run, wire input to the
// rules, and re-render after every turn. Normal play is keyboard turns;
// ?shot=start|play|return|end stages that scene for a screenshot instead.
import { createGame, move, act, nearestThreat, strike } from './rules.js';
import { render } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const els = {};
for (const id of ['title', 'hud', 'map', 'side', 'outcome', 'log', 'legend', 'credits'])
  els[id] = document.getElementById(id);
const seedInput = document.getElementById('seed');

let state;
function draw() { render(state, els); }

function newRun(seed) {
  state = createGame(seed);
  seedInput.value = state.seed;
  draw();
}

if (shot) {
  state = stageShot(shot, params.get('seed') || 'mountain-1');
  seedInput.value = state.seed;
  draw();
  requestAnimationFrame(() => requestAnimationFrame(() => { window.__shotReady = true; }));
} else {
  newRun(params.get('seed') || 'mountain-1');
}

createInput({
  onMove: (dx, dy) => { move(state, dx, dy); draw(); },
  onAct: (name) => {
    if (name === 'strike-nearest') {
      const threat = nearestThreat(state);
      if (threat && threat.d === 1) strike(state, threat.x, threat.y);
    } else act(state, name);
    draw();
  },
  onNewRun: () => newRun(seedInput.value || 'mountain-1'),
});
document.getElementById('newrun').addEventListener('click', () =>
  newRun(seedInput.value || 'mountain-1'));
document.getElementById('randomseed').addEventListener('click', () =>
  newRun(`mountain-${Math.floor(Math.random() * 100000)}`));
