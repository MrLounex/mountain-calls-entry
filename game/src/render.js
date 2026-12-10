// render.js — drawing the game as coloured ASCII plus the side panels a
// player (and a screenshot) reads at a glance: seed, region x/9, quest,
// true clue, gear carried vs missing, vitals, the telegraphed encounter
// with its choices, the log, controls and the credits line.
import { REGIONS, GEAR, MOB_KINDS, LEGEND, CREDITS } from './data.js';
import { playerRegion, nearestThreat, counterFor } from './rules.js';
import { clueText } from './world.js';

const GLYPH_CLASS = {
  '@': 'g-player', '#': 'g-rock', '^': 'g-peak', '~': 'g-water', 'T': 'g-pine',
  '>': 'g-gate', '*': 'g-quest', '!': 'g-clue', g: 'g-gear', '%': 'g-food',
  '+': 'g-shrine', r: 'g-wolf', c: 'g-wisp', B: 'g-beast', '.': 'g-floor',
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function mapHtml(state) {
  let out = '';
  for (let y = 0; y < state.grid.length; y += 1) {
    for (let x = 0; x < state.grid[y].length; x += 1) {
      const cell = state.grid[y][x];
      let glyph = cell.c;
      if (cell.item) glyph = cell.item.kind === 'gear' ? 'g'
        : cell.item.kind === 'clue' ? '!'
        : cell.item.kind === 'food' ? '%' : '*';
      if (cell.mob) glyph = cell.mob.kind;
      if (x === state.px && y === state.py) glyph = '@';
      const questMark = cell.mob && cell.mob.quest ? ' g-questmob' : '';
      out += `<span class="${GLYPH_CLASS[glyph] || 'g-floor'}${questMark}">${esc(glyph)}</span>`;
    }
    out += '\n';
  }
  return out;
}

function bar(value, max, cls) {
  const filled = Math.max(0, Math.round((value / max) * 12));
  return `<span class="bar ${cls}">${'█'.repeat(filled)}${'░'.repeat(12 - filled)}</span>`;
}

function encounterHtml(state) {
  const threat = nearestThreat(state);
  if (state.dead || state.won) return '';
  if (!threat || threat.d > 4)
    return `<div class="box encounter calm"><b>ENCOUNTER</b> — no enemy near. ` +
      `Every foe telegraphs its strike: then strike, shove, brace, dodge, or spend gear.</div>`;
  const { mob, d } = threat;
  const counter = counterFor(state, mob);
  const needed = MOB_KINDS[mob.kind].counter;
  const intent = mob.intent
    ? `<span class="intent">⚠ NEXT TURN: ${mob.intent.label} — it ${mob.intent.text}.</span>`
    : d === 1 ? '<span class="intent">Beside you — it is winding up…</span>'
              : `<span class="intent">${d} tiles away and hunting you.</span>`;
  const choices = d === 1
    ? `<div class="choices">YOUR MOVE: <b>[F] Strike</b> · <b>[V] Shove</b> (cancel it, 2 stam) · ` +
      `<b>[B] Brace</b> (halve it) · <b>move away = dodge</b> · ` +
      (counter ? `<b>[G] Gear counter: ${counter}</b> (no fight!)`
               : needed ? `[G] counter needs ${needed} — not carried`
                        : '[G] no gear counter for this foe') +
      ` · <b>[1] Eat</b></div>`
    : `<div class="choices">Close in to strike, or route around it — gear decides.</div>`;
  return `<div class="box encounter"><b>ENCOUNTER: ${esc(mob.name)}</b> ` +
    `<span class="mobhp">hp ${Math.max(0, mob.hp)}/${mob.maxhp}</span><br>${intent}${choices}</div>`;
}

export function render(state, els) {
  const reg = playerRegion(state);
  els.title.innerHTML =
    `⛰ WHEN THE MOUNTAIN CALLS <span class="subtitle">an ASCII roguelike</span>`;
  els.hud.innerHTML =
    `<span class="pill">Seed <b>${esc(state.seed)}</b></span>` +
    `<span class="pill">Region <b>${reg + 1}/9 · ${REGIONS[reg]}</b></span>` +
    `<span class="pill">Turn <b>${state.turn}</b></span>` +
    (state.storm ? `<span class="pill stormpill">⛈ STORM lvl ${state.stormLevel} — pass changed</span>` : '') +
    (state.carryingRelic ? `<span class="pill relicpill">✦ carrying the Sun Relic home</span>` : '');

  els.map.innerHTML = mapHtml(state);

  const clue = state.clueFound
    ? `<span class="clue">True clue: ${esc(clueText(state.quest, state.gearWhere))}</span>`
    : `<span class="clue dim">Clue: a true clue (!) waits in ${REGIONS[1]} (region 2).</span>`;
  const gearRows = GEAR.map((g) => state.gear.has(g.name)
    ? `<div class="gear-have">✔ <b>${g.name}</b> — ${g.effect}</div>`
    : `<div class="gear-miss">· ${g.name} — ${g.effect} <i>(not carried)</i></div>`).join('');

  els.side.innerHTML =
    `<div class="box questbox"><b>QUEST — ${state.quest.title}</b><br>${esc(state.quest.desc)}<br>${clue}</div>` +
    `<div class="box"><b>VITALS</b><br>` +
    `HP&nbsp;&nbsp;${bar(state.hp, state.maxhp, 'hpbar')} <b>${Math.max(0, state.hp)}/${state.maxhp}</b><br>` +
    `Stam ${bar(state.stam, state.maxstam, 'stambar')} <b>${state.stam}/${state.maxstam}</b> · ` +
    `Food <b>${state.food}</b> · Foes felled <b>${state.kills}</b></div>` +
    encounterHtml(state) +
    `<div class="box"><b>GEAR — what you carry gates the danger</b>${gearRows}</div>`;

  const outcome = (state.dead || state.won)
    ? `<div class="outcome ${state.won ? 'won' : 'dead'}">${state.won ? '🏆' : '💀'} ${esc(state.outcome)}<br>` +
      `<span class="outcome-sub">Seed ${esc(state.seed)} · quest: ${state.quest.title.toLowerCase()} · ` +
      `regions seen ${state.visited.size}/9 · press N or New run to climb again.</span></div>`
    : '';
  els.outcome.innerHTML = outcome;

  els.log.innerHTML = state.log.slice(-4)
    .map((e) => `<div class="log-${e.cls || 'plain'}">${esc(e.text)}</div>`).join('');
  els.legend.textContent = LEGEND;
  els.credits.textContent = CREDITS;
}
