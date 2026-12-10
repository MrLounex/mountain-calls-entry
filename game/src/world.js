// world.js — generating the seeded mountain pass: nine connected regions
// (3x3), rock borders with pass gates, carved corridors so every region is
// reachable, gear caches placed by tier, one true clue, and the quest site
// ringed by peaks so the rope truly gates it.
import { W, H, REGION_W, REGION_H, REGIONS, GEAR, MOB_KINDS } from './data.js';

export const regionAt = (x, y) =>
  Math.floor(y / REGION_H) * 3 + Math.floor(x / REGION_W);

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

/** Can the adventurer step on this tile with the gear they carry? */
export function passable(state, x, y) {
  if (!inBounds(x, y)) return { ok: false, why: 'The mountain ends there.' };
  const c = state.grid[y][x].c;
  if (c === '#') return { ok: false, why: 'Solid rock.' };
  if (c === '~' && !state.gear.has('rope'))
    return { ok: false, why: 'The river is too fast — you need a rope.' };
  if (c === '^' && !state.gear.has('rope'))
    return { ok: false, why: 'Too steep without a rope.' };
  if (c === 'T' && !state.gear.has('iron axe'))
    return { ok: false, why: 'Pines block you — an iron axe would chop through.' };
  return { ok: true, why: '' };
}

function makeMob(kind, quest = false) {
  const base = MOB_KINDS[kind];
  return {
    kind, quest,
    name: quest ? 'the great beast' : base.name,
    hp: quest ? 12 : base.hp,
    maxhp: quest ? 12 : base.hp,
    intent: null, cycle: 0, stunned: false,
  };
}

/** Build grid + placements for a fresh run. `rng` is the run's stream. */
export function generateWorld(rng, quest) {
  const grid = [];
  for (let y = 0; y < H; y += 1) {
    grid.push([]);
    for (let x = 0; x < W; x += 1) {
      const r = rng.next();
      let c = '.';
      if (r < 0.10) c = '#';
      else if (r < 0.16) c = '^';
      else if (r < 0.21) c = 'T';
      else if (r < 0.24) c = '~';
      grid[y].push({ c, item: null, mob: null });
    }
  }
  // Region borders are double rock, pierced by one pass gate per shared edge.
  for (let i = 1; i < 3; i += 1)
    for (let y = 0; y < H; y += 1) { grid[y][i * REGION_W - 1].c = '#'; grid[y][i * REGION_W].c = '#'; }
  for (let i = 1; i < 3; i += 1)
    for (let x = 0; x < W; x += 1) { grid[i * REGION_H - 1][x].c = '#'; grid[i * REGION_H][x].c = '#'; }

  const gatesByRegion = Array.from({ length: 9 }, () => []);
  const gate = (x, y) => { grid[y][x].c = '>'; gatesByRegion[regionAt(x, y)].push([x, y]); };
  for (let ry = 0; ry < 3; ry += 1)
    for (let rx = 0; rx < 2; rx += 1) {
      const y = ry * REGION_H + 1 + rng.int(REGION_H - 2);
      gate(rx * REGION_W + REGION_W - 1, y); gate((rx + 1) * REGION_W, y);
    }
  for (let ry = 0; ry < 2; ry += 1)
    for (let rx = 0; rx < 3; rx += 1) {
      const x = rx * REGION_W + 1 + rng.int(REGION_W - 2);
      gate(x, ry * REGION_H + REGION_H - 1); gate(x, (ry + 1) * REGION_H);
    }

  // Carve an L-corridor inside each region joining its gates through its
  // centre, so the nine regions always connect even before any gear.
  const carve = (x, y) => { if (grid[y][x].c !== '>') grid[y][x].c = '.'; };
  for (let reg = 0; reg < 9; reg += 1) {
    const cx = (reg % 3) * REGION_W + 7;
    const cy = Math.floor(reg / 3) * REGION_H + 4;
    for (const [gx, gy] of gatesByRegion[reg]) {
      let x = gx; let y = gy;
      while (x !== cx) { carve(x, y); x += Math.sign(cx - x); }
      while (y !== cy) { carve(x, y); y += Math.sign(cy - y); }
      carve(cx, cy);
    }
  }

  const spawn = { x: 2, y: 2 };
  for (let dy = -1; dy <= 1; dy += 1)
    for (let dx = -1; dx <= 1; dx += 1) grid[spawn.y + dy][spawn.x + dx].c = '.';

  const free = (reg) => {
    for (let t = 0; t < 400; t += 1) {
      const x = (reg % 3) * REGION_W + 1 + rng.int(REGION_W - 2);
      const y = Math.floor(reg / 3) * REGION_H + 1 + rng.int(REGION_H - 2);
      const cell = grid[y][x];
      if (cell.c === '.' && !cell.item && !cell.mob && !(x === spawn.x && y === spawn.y))
        return [x, y];
    }
    return [(reg % 3) * REGION_W + 7, Math.floor(reg / 3) * REGION_H + 4];
  };

  // Gear by tier: rope + salt early (they gate the quest), the rest deeper.
  const gearWhere = {};
  const tiers = [
    { names: ['rope', 'salt'], regions: [1, 3] },
    { names: ['iron axe', 'brass bell'], regions: [2, 4] },
    { names: ['lantern', 'wool cloak'], regions: [6, 7] },
  ];
  for (const tier of tiers) {
    const names = rng.shuffle(tier.names);
    const regions = rng.shuffle(tier.regions);
    names.forEach((name, i) => {
      const [x, y] = free(regions[i]);
      grid[y][x].item = { kind: 'gear', name };
      gearWhere[name] = regions[i];
    });
  }

  const [clueX, clueY] = free(1);
  grid[clueY][clueX].item = { kind: 'clue' };
  const [shrineX, shrineY] = free(4);
  grid[shrineY][shrineX].c = '+';

  // The quest site: deep in region 9, ringed by peaks — bring the rope.
  const [qx, qy] = free(8);
  grid[qy][qx].item = { kind: 'quest' };
  for (let dy = -1; dy <= 1; dy += 1)
    for (let dx = -1; dx <= 1; dx += 1) {
      if (!dx && !dy) continue;
      const cell = grid[qy + dy][qx + dx];
      cell.c = '^'; cell.item = null; cell.mob = null;
    }
  if (quest.id === 'beast') grid[qy][qx].mob = makeMob('B', true);

  // Ordinary enemies, flavoured by region: wisps haunt cave + chapel, etc.
  const flavour = { 1: 'r', 2: 'r', 3: 'c', 4: 'r', 5: 'B', 6: 'c', 7: 'r', 8: 'B' };
  for (let reg = 1; reg <= 8; reg += 1) {
    for (let i = 0; i < 2; i += 1) {
      const [x, y] = free(reg);
      const kind = rng.chance(0.65) ? flavour[reg] : rng.pick(['r', 'c', 'B']);
      grid[y][x].mob = makeMob(kind);
    }
  }
  for (let i = 0; i < 10; i += 1) {
    const [x, y] = free(rng.int(9));
    if (!grid[y][x].item) grid[y][x].item = { kind: 'food' };
  }

  return { grid, spawn, gearWhere, questTile: { x: qx, y: qy } };
}

/** The true clue's text: it never lies about where things are. */
export function clueText(quest, gearWhere) {
  const ropeIn = REGIONS[gearWhere.rope];
  const base = `quest in ${REGIONS[8]} (region 9), ringed by peaks ^ — ` +
    `rope lies in ${ropeIn} (region ${gearWhere.rope + 1}). `;
  if (quest.id === 'curse')
    return base + `Bring salt from ${REGIONS[gearWhere.salt]} (region ${gearWhere.salt + 1}) to cleanse the shrine.`;
  if (quest.id === 'beast')
    return base + `The iron axe in ${REGIONS[gearWhere['iron axe']]} (region ${gearWhere['iron axe'] + 1}) bites beasts deepest.`;
  return base + 'Take the relic home to Pinefoot — the pass will have changed.';
}

export { GEAR };
