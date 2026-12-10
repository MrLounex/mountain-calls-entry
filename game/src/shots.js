// shots.js — the screenshot scenes behind ?shot=start|play|return|end.
// Each scene plays the real rules forward from a fresh run with a simple
// pathfinding autopilot (BFS over tiles the carried gear can cross), so a
// frame is a state the game genuinely reaches and the same seed always
// gives the same frame. No staged or edited pictures.
import { W, H } from './data.js';
import { createGame, move, act, strike, nearestThreat, counterFor, playerRegion } from './rules.js';
import { passable, regionAt } from './world.js';

const key = (x, y) => y * W + x;

/** BFS path (list of [dx,dy] steps) to the nearest tile matching `goal`. */
function pathTo(state, goal, { throughMobs = false } = {}) {
  const prev = new Map([[key(state.px, state.py), null]]);
  const queue = [[state.px, state.py]];
  while (queue.length) {
    const [x, y] = queue.shift();
    if ((x !== state.px || y !== state.py) && goal(x, y, state.grid[y][x])) {
      const steps = [];
      let cur = [x, y];
      while (prev.get(key(cur[0], cur[1]))) {
        const p = prev.get(key(cur[0], cur[1]));
        steps.unshift([cur[0] - p[0], cur[1] - p[1]]);
        cur = p;
      }
      return steps;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx; const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || prev.has(key(nx, ny))) continue;
      const cell = state.grid[ny][nx];
      if (cell.mob && !throughMobs && !goal(nx, ny, cell)) continue;
      if (!passable(state, nx, ny).ok && !goal(nx, ny, cell)) continue;
      prev.set(key(nx, ny), [x, y]);
      queue.push([nx, ny]);
    }
  }
  return null;
}

/** One autopilot decision toward `goal`; returns false when stuck/finished. */
function stepToward(state, goal, opts) {
  if (state.dead || state.won) return false;
  if (state.hp <= 6 && state.food > 0) { act(state, 'eat'); return true; }
  const threat = nearestThreat(state);
  if (threat && threat.d === 1 && counterFor(state, threat.mob)) {
    act(state, 'counter'); return true;
  }
  let steps = pathTo(state, goal, opts);
  if (!steps) steps = pathTo(state, goal, { throughMobs: true }); // fight through a blocked gate
  if (!steps || !steps.length) return false;
  const [dx, dy] = steps[0];
  const target = state.grid[state.py + dy][state.px + dx];
  if (target.mob) { strike(state, state.px + dx, state.py + dy); return true; }
  if (state.stam <= 1 && !(threat && threat.d === 1)) { act(state, 'wait'); return true; }
  return move(state, dx, dy);
}

function travel(state, goal, limit = 400, opts) {
  for (let i = 0; i < limit; i += 1) {
    if (state.dead || state.won) return true;
    if (goal(state.px, state.py, state.grid[state.py][state.px]) && i > 0) return true;
    if (!stepToward(state, goal, opts)) return false;
  }
  return false;
}

const tileWith = (kind, name) => (x, y, cell) =>
  cell.item && cell.item.kind === kind && (!name || cell.item.name === name);
const regionCentre = (reg) => (x, y) =>
  regionAt(x, y) === reg && x === (reg % 3) * 15 + 7 && y === Math.floor(reg / 3) * 9 + 4;

/** Cover: early run — true clue read, first gear in hand, quest on screen. */
function stageStart(state) {
  travel(state, tileWith('clue'));
  travel(state, tileWith('gear', 'rope'));
  if (!state.gear.has('rope')) travel(state, tileWith('gear'));
  // Step back from any foe at the cache, so the cover reads as the start of
  // a climb: quest, clue and first gear, not mid-fight.
  for (let i = 0; i < 8; i += 1) {
    const threat = nearestThreat(state);
    if (!threat || threat.d >= 3 || state.dead || state.won) break;
    const away = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .filter(([dx, dy]) => {
        const cell = state.grid[state.py + dy]?.[state.px + dx];
        return cell && !cell.mob && passable(state, state.px + dx, state.py + dy).ok &&
          Math.abs(state.px + dx - threat.x) + Math.abs(state.py + dy - threat.y) > threat.d;
      });
    if (!away.length) break;
    move(state, away[0][0], away[0][1]);
  }
}

/** Ordinary encounter: beside a foe that has telegraphed its next strike. */
function stagePlay(state) {
  stageStart(state);
  for (let attempt = 0; attempt < 8 && !state.dead && !state.won; attempt += 1) {
    const threat = nearestThreat(state);
    if (threat && threat.d === 1 && threat.mob.intent) {
      // Take one braced hit first, so the frame shows a choice already made
      // and the next telegraph already up.
      if (state.hp === state.maxhp) { act(state, 'brace'); continue; }
      return;
    }
    const ok = travel(state, (x, y, cell) => cell.mob && !cell.mob.quest,
      200, { throughMobs: false });
    // Stepping next to the foe (or bumping it) makes it telegraph.
    const t2 = nearestThreat(state);
    if (t2 && t2.d > 1) {
      const steps = pathTo(state, (x, y, cell) => cell.mob && !cell.mob.quest);
      if (steps && steps.length > 1) move(state, steps[0][0], steps[0][1]);
    }
    if (!ok && !(nearestThreat(state) || {}).mob) break;
    if (nearestThreat(state) && nearestThreat(state).d === 1 &&
        !nearestThreat(state).mob.intent) act(state, 'brace');
  }
}

/** The way back: deep into the pass, then backtrack into the storm. */
function stageReturn(state) {
  stageStart(state);
  travel(state, tileWith('gear', 'iron axe'), 300);
  travel(state, regionCentre(5), 300);
  travel(state, regionCentre(4), 300);
  // Backtrack through visited regions until the changed pass shows itself.
  for (const reg of [1, 0, 3, 0]) {
    if (state.storm && playerRegion(state) <= 1) break;
    travel(state, regionCentre(reg), 300);
  }
}

/** Run's end: play the quest out to its outcome, collecting needed gear. */
function stageEnd(state) {
  travel(state, tileWith('clue'));
  travel(state, tileWith('gear', 'rope'));
  if (state.quest.id === 'curse') travel(state, tileWith('gear', 'salt'));
  if (state.quest.id === 'beast') travel(state, tileWith('gear', 'iron axe'));
  if (state.food < 2) travel(state, tileWith('food'), 120);
  // To the quest site (through the peak ring the rope opens), then resolve.
  for (let i = 0; i < 600 && !state.dead && !state.won; i += 1) {
    if (state.carryingRelic) {
      travel(state, (x, y) => regionAt(x, y) === 0 &&
        Math.abs(x - state.spawn.x) + Math.abs(y - state.spawn.y) <= 2, 400);
      break;
    }
    if (!stepToward(state, tileWith('quest'))) {
      // Beside the beast: keep striking (eat/shove when hurt).
      const threat = nearestThreat(state);
      if (threat && threat.d === 1) {
        if (state.hp <= 5 && state.food > 0) act(state, 'eat');
        else if (threat.mob.intent && threat.mob.intent.dmg >= 4 && state.hp <= 8) act(state, 'shove');
        else strike(state, threat.x, threat.y);
      } else break;
    }
  }
}

export function stageShot(name, seed) {
  const state = createGame(seed);
  if (name === 'play') stagePlay(state);
  else if (name === 'return') stageReturn(state);
  else if (name === 'end') stageEnd(state);
  else stageStart(state);
  return state;
}
