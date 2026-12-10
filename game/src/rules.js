// rules.js — the turn engine: movement, telegraphed combat, gear counters,
// pickups, the quest, the changed pass on the way back, death and outcome.
// Pure logic (no DOM), so it can be smoke-tested headlessly in Node.
import { REGIONS, QUESTS, GEAR, MOB_KINDS } from './data.js';
import { createRng } from './rng.js';
import { generateWorld, passable, regionAt, clueText, inBounds } from './world.js';

export function createGame(seed) {
  const rng = createRng(seed);
  const quest = QUESTS[rng.int(3)]; // exactly one quest per seed
  const { grid, spawn, gearWhere, questTile } = generateWorld(rng, quest);
  const state = {
    seed: String(seed), rng, grid, quest, gearWhere, questTile,
    px: spawn.x, py: spawn.y, spawn,
    hp: 18, maxhp: 18, stam: 10, maxstam: 10, food: 1,
    gear: new Set(), turn: 0, kills: 0,
    clueFound: false, questDone: false, carryingRelic: false,
    dead: false, won: false, outcome: '',
    storm: false, stormLevel: 0, braced: false,
    visited: new Set([0]), deepest: 0, shrineUsed: new Set(),
    log: [],
  };
  addLog(state, `Quest: ${quest.desc}`, 'quest');
  addLog(state, `A true clue (!) waits in ${REGIONS[1]} (region 2). Gear opens the way.`, '');
  return state;
}

export function addLog(state, text, cls = '') {
  state.log.push({ text, cls });
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

export const playerRegion = (state) => regionAt(state.px, state.py);
const dist = (state, x, y) => Math.abs(x - state.px) + Math.abs(y - state.py);

/** The closest living enemy, for the encounter panel. */
export function nearestThreat(state) {
  let best = null;
  for (let y = 0; y < state.grid.length; y += 1)
    for (let x = 0; x < state.grid[y].length; x += 1) {
      const mob = state.grid[y][x].mob;
      if (!mob) continue;
      const d = dist(state, x, y);
      if (!best || d < best.d) best = { mob, x, y, d };
    }
  return best;
}

/** What this enemy will do next turn if you stay beside it. */
function telegraph(state, mob) {
  mob.cycle += 1;
  if (mob.kind === 'r')
    return mob.cycle % 2 === 1
      ? { label: 'LUNGE', dmg: 3, text: 'crouches to lunge for 3' }
      : { label: 'SNAP', dmg: 1, text: 'snaps at your heels for 1' };
  if (mob.kind === 'c') {
    const dmg = state.gear.has('lantern') ? 1 : 2;
    return { label: 'CURSE', dmg, stam: 2, text: `gathers a curse: ${dmg} hp + 2 stamina` };
  }
  if (mob.quest) return { label: 'MAUL', dmg: 4, text: 'rears up to maul for 4' };
  return mob.cycle % 3 === 0
    ? { label: 'REAR UP', dmg: 4, text: 'rears up — a 4-damage maul is coming' }
    : { label: 'MAUL', dmg: 3, text: 'swings a paw for 3' };
}

function strikeDamage(state, mob) {
  let dmg = 3;
  if (state.gear.has('iron axe') && mob.kind === 'B') dmg += 2;
  if (state.gear.has('lantern') && (mob.kind === 'c' || playerRegion(state) === 6)) dmg += 1;
  if (state.stam <= 0) dmg = 1; // exhausted swings are weak
  if (mob.kind === 'B' && !mob.quest && mob.cycle % 3 === 0) dmg = Math.ceil(dmg / 2); // guarding
  return dmg;
}

/** Gear counter available against this mob, or null. */
export function counterFor(state, mob) {
  const counter = MOB_KINDS[mob.kind].counter;
  return counter && state.gear.has(counter) && !mob.quest ? counter : null;
}

function killMob(state, x, y) {
  const mob = state.grid[y][x].mob;
  state.grid[y][x].mob = null;
  state.kills += 1;
  addLog(state, `The ${mob.name} falls.`, 'good');
  if (mob.quest) {
    state.questDone = true;
    win(state, 'The great beast is driven from the Summit of Bells.');
  } else if (state.rng.chance(0.5)) {
    state.food += 1;
    addLog(state, 'It drops trail food (+1). Press 1 to eat.', '');
  }
}

function win(state, how) {
  if (state.won || state.dead) return;
  state.won = true;
  state.outcome = `QUEST COMPLETE — ${how} Home by turn ${state.turn}, ` +
    `${state.hp}/${state.maxhp} hp, ${state.gear.size} gear carried, ${state.kills} foes felled.`;
  addLog(state, `🏆 ${state.outcome}`, 'quest');
}

function die(state, how) {
  if (state.dead || state.won) return;
  state.dead = true;
  state.hp = Math.min(state.hp, 0);
  state.outcome = `DEATH ENDS THE RUN — ${how} Turn ${state.turn}, region ` +
    `${playerRegion(state) + 1}/9 (${REGIONS[playerRegion(state)]}), ` +
    `${state.gear.size} gear carried. The mountain keeps your name.`;
  addLog(state, `💀 ${state.outcome}`, 'bad');
}

/** Backtracking changes the pass: storm, floodwater, storm-driven wolves. */
function changedPass(state, reg) {
  state.storm = true;
  state.stormLevel += 1;
  let flooded = 0;
  for (let i = 0; i < 14; i += 1) {
    const x = state.rng.int(state.grid[0].length);
    const y = state.rng.int(state.grid.length);
    const cell = state.grid[y][x];
    if (cell.c === '.' && !cell.item && !cell.mob && dist(state, x, y) > 4) {
      cell.c = state.rng.chance(0.6) ? '~' : '^'; // floodwater / rockfall (both rope-crossable, never a soft-lock)
      flooded += 1;
    }
  }
  let wolves = 0;
  for (let i = 0; i < 3; i += 1) {
    const x = state.rng.int(state.grid[0].length);
    const y = state.rng.int(state.grid.length);
    const cell = state.grid[y][x];
    if (cell.c === '.' && !cell.mob && dist(state, x, y) > 6 && dist(state, x, y) < 14) {
      cell.mob = { kind: 'r', name: 'storm-driven wolf', hp: 4, maxhp: 4,
                   intent: null, cycle: 0, stunned: false, quest: false };
      wolves += 1;
    }
  }
  state.shrineUsed.clear();
  addLog(state,
    `⛈ THE PASS HAS CHANGED: a storm (level ${state.stormLevel}) rolls over ${REGIONS[reg]} — ` +
    `${flooded} tiles flooded or felled, ${wolves} wolves driven down. ` +
    (state.gear.has('wool cloak') ? 'Your wool cloak shrugs off the cold.'
                                  : 'Cold will drain stamina; a wool cloak would stop it.'),
    'storm');
}

function pickup(state) {
  const cell = state.grid[state.py][state.px];
  const it = cell.item;
  if (it) {
    if (it.kind === 'gear') {
      cell.item = null;
      state.gear.add(it.name);
      const g = GEAR.find((e) => e.name === it.name);
      addLog(state, `Gear: ${it.name} — ${g.effect}.`, 'gear');
    } else if (it.kind === 'food') {
      cell.item = null; state.food += 1;
      addLog(state, 'Trail food (+1). Press 1 to eat: +5 hp, +5 stamina.', '');
    } else if (it.kind === 'clue') {
      cell.item = null; state.clueFound = true;
      addLog(state, `True clue: ${clueText(state.quest, state.gearWhere)}`, 'quest');
    } else if (it.kind === 'quest') {
      resolveQuestTile(state, cell);
    }
  }
  if (cell.c === '+' && state.hp < state.maxhp && !state.shrineUsed.has(`${state.px},${state.py}`)) {
    state.shrineUsed.add(`${state.px},${state.py}`);
    state.hp = Math.min(state.maxhp, state.hp + 4);
    addLog(state, 'The shrine mends you (+4 hp).', 'good');
  }
}

function resolveQuestTile(state, cell) {
  if (state.quest.id === 'relic' && !state.carryingRelic) {
    cell.item = null;
    state.carryingRelic = true; state.questDone = true;
    addLog(state, 'You take the Sun Relic. Now carry it home to Pinefoot (region 1) — back through the changed pass.', 'quest');
  } else if (state.quest.id === 'curse') {
    if (state.gear.has('salt')) {
      cell.item = null; state.questDone = true;
      win(state, 'Salt on the cursed shrine — the curse breaks like ice.');
    } else {
      addLog(state, 'The cursed shrine recoils from you. You need salt.', 'bad');
    }
  } else if (state.quest.id === 'beast') {
    addLog(state, "The beast's lair. Strike the B* beside you, or be mauled.", 'bad');
  }
}

/** Enemy phase: resolve telegraphed strikes, hunt, then telegraph anew. */
function enemyPhase(state) {
  const mobs = [];
  for (let y = 0; y < state.grid.length; y += 1)
    for (let x = 0; x < state.grid[y].length; x += 1)
      if (state.grid[y][x].mob) mobs.push({ mob: state.grid[y][x].mob, x, y });

  for (const { mob, x, y } of mobs) {
    if (state.dead || state.won) return;
    if (state.grid[y][x].mob !== mob) continue; // already gone
    if (mob.stunned) { mob.stunned = false; mob.intent = null; continue; }
    const d = dist(state, x, y);
    if (mob.intent && d === 1) {
      let dmg = mob.intent.dmg;
      if (state.braced) dmg = Math.ceil(dmg / 2);
      state.hp -= dmg;
      if (mob.intent.stam) state.stam = Math.max(0, state.stam - mob.intent.stam);
      addLog(state, `The ${mob.name} ${mob.intent.label.toLowerCase()}s you for ${dmg}` +
        (state.braced ? ' (braced: halved)' : '') + ` — hp ${Math.max(0, state.hp)}/${state.maxhp}.`, 'bad');
      mob.intent = null;
      if (state.hp <= 0) return die(state, `Slain by the ${mob.name}.`);
    } else if (mob.intent && d > 1) {
      addLog(state, `You slip away — the ${mob.name}'s ${mob.intent.label.toLowerCase()} misses.`, 'good');
      mob.intent = null;
    }
    // Hunt: step toward the adventurer when close and in the same region.
    if (!mob.quest && dist(state, x, y) > 1 && dist(state, x, y) <= 6 &&
        regionAt(x, y) === playerRegion(state)) {
      const options = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dx, dy]) => [x + dx, y + dy])
        .filter(([nx, ny]) => inBounds(nx, ny) && dist(state, nx, ny) < dist(state, x, y))
        .filter(([nx, ny]) => {
          const c = state.grid[ny][nx];
          return (c.c === '.' || c.c === '>' || c.c === '+') && !c.mob &&
                 !(nx === state.px && ny === state.py);
        });
      if (options.length) {
        const [nx, ny] = options[state.rng.int(options.length)];
        state.grid[y][x].mob = null;
        state.grid[ny][nx].mob = mob;
        if (dist(state, nx, ny) === 1 && !mob.intent) mob.intent = telegraph(state, mob);
        continue;
      }
    }
    if (dist(state, x, y) === 1 && !mob.intent && state.grid[y][x].mob === mob)
      mob.intent = telegraph(state, mob);
  }
}

function endTurn(state) {
  state.turn += 1;
  if (state.storm && !state.gear.has('wool cloak') && state.turn % 3 === 0) {
    state.stam = Math.max(0, state.stam - 1);
    addLog(state, `Storm cold drains you (stamina ${state.stam}/${state.maxstam}).`, 'storm');
  }
  enemyPhase(state);
  state.braced = false;
  if (!state.dead && !state.won && state.stam <= 0 && state.turn % 4 === 0) {
    state.hp -= 1;
    addLog(state, 'Exhausted and starving: -1 hp. Eat (1) or rest at a shrine.', 'bad');
    if (state.hp <= 0) die(state, 'The mountain wore you down.');
  }
  if (!state.dead && !state.won && state.carryingRelic &&
      playerRegion(state) === 0 && dist(state, state.spawn.x, state.spawn.y) <= 2)
    win(state, 'The Sun Relic is home in Pinefoot.');
}

/** Move one tile (or bump an enemy to strike it). Returns true if a turn passed. */
export function move(state, dx, dy) {
  if (state.dead || state.won) return false;
  const nx = state.px + dx; const ny = state.py + dy;
  if (!inBounds(nx, ny)) return false;
  const mob = state.grid[ny][nx].mob;
  if (mob) return strike(state, nx, ny);
  const { ok, why } = passable(state, nx, ny);
  if (!ok) { addLog(state, why, 'bad'); return false; }
  const before = playerRegion(state);
  state.px = nx; state.py = ny;
  const reg = playerRegion(state);
  if (reg !== before) {
    if (state.visited.has(reg) && state.deepest > reg) {
      changedPass(state, reg); // the way back is not the way you came
    } else if (!state.visited.has(reg)) {
      addLog(state, `You enter ${REGIONS[reg]} (region ${reg + 1}/9).`, '');
    }
    state.visited.add(reg);
    state.deepest = Math.max(state.deepest, reg);
  }
  pickup(state);
  endTurn(state);
  return true;
}

export function strike(state, x, y) {
  const mob = state.grid[y][x].mob;
  if (!mob || state.dead || state.won) return false;
  const dmg = strikeDamage(state, mob);
  state.stam = Math.max(0, state.stam - 1);
  mob.hp -= dmg;
  addLog(state, `You strike the ${mob.name} for ${dmg} (its hp ${Math.max(0, mob.hp)}/${mob.maxhp}).` +
    (state.stam <= 0 ? ' Exhausted — weak swing.' : ''), '');
  if (mob.hp <= 0) killMob(state, x, y);
  endTurn(state);
  return true;
}

/** Named actions: brace, shove, gear counter, eat, wait, interact. */
export function act(state, name) {
  if (state.dead || state.won) return false;
  const threat = nearestThreat(state);
  const adjacent = threat && threat.d === 1 ? threat : null;

  if (name === 'brace') {
    state.braced = true;
    addLog(state, 'You brace behind your pack — the next strike is halved.', '');
    endTurn(state); return true;
  }
  if (name === 'wait') {
    state.stam = Math.min(state.maxstam, state.stam + 2);
    addLog(state, 'You wait, breath steadying (+2 stamina).', '');
    endTurn(state); return true;
  }
  if (name === 'eat') {
    if (state.food <= 0) { addLog(state, 'No food left.', 'bad'); return false; }
    state.food -= 1;
    state.hp = Math.min(state.maxhp, state.hp + 5);
    state.stam = Math.min(state.maxstam, state.stam + 5);
    addLog(state, `You eat trail food. hp ${state.hp}/${state.maxhp}, stamina ${state.stam}/${state.maxstam}.`, 'good');
    endTurn(state); return true;
  }
  if (name === 'shove') {
    if (!adjacent) { addLog(state, 'Nothing beside you to shove.', 'bad'); return false; }
    if (state.stam < 2) { addLog(state, 'Too exhausted to shove (needs 2 stamina).', 'bad'); return false; }
    state.stam -= 2;
    const { mob, x, y } = adjacent;
    const bx = x + Math.sign(x - state.px); const by = y + Math.sign(y - state.py);
    const dest = inBounds(bx, by) ? state.grid[by][bx] : null;
    mob.intent = null; mob.stunned = true;
    if (dest && (dest.c === '.' || dest.c === '>' || dest.c === '+') && !dest.mob && !mob.quest) {
      state.grid[y][x].mob = null; dest.mob = mob;
      addLog(state, `You shove the ${mob.name} back — its telegraphed strike is cancelled.`, 'good');
    } else {
      addLog(state, `You shove the ${mob.name} against the rock — stunned, strike cancelled.`, 'good');
    }
    endTurn(state); return true;
  }
  if (name === 'counter') {
    if (!adjacent) { addLog(state, 'No enemy beside you for a gear counter.', 'bad'); return false; }
    const counter = counterFor(state, adjacent.mob);
    if (!counter) {
      const needed = MOB_KINDS[adjacent.mob.kind].counter;
      addLog(state, needed
        ? `A ${needed} would counter the ${adjacent.mob.name} — you do not carry one.`
        : `No gear counters the ${adjacent.mob.name}. Shove, brace, or trade blows.`, 'bad');
      return false;
    }
    addLog(state, `Gear counter: you ${MOB_KINDS[adjacent.mob.kind].counterText}. No fight at all.`, 'gear');
    state.grid[adjacent.y][adjacent.x].mob = null;
    state.kills += 1;
    endTurn(state); return true;
  }
  if (name === 'interact') {
    pickup(state);
    endTurn(state); return true;
  }
  return false;
}
