// data.js — the game's tables: regions, quests, gear, enemies, legend.
// Pure data, no logic, so balance and wording live in one place.

export const W = 45; // map width in tiles (3 regions x 15)
export const H = 27; // map height in tiles (3 regions x 9)
export const REGION_W = 15;
export const REGION_H = 9;

// Row-major from the north-west foothills (region 1) to the summit (region 9).
export const REGIONS = [
  'Pinefoot', 'Salt Hollow', 'The Shivering Stair',
  'Goat Chapel', "Widow's Ford", 'Ember Shelf',
  'The Listening Cave', 'Storm Balcony', 'Summit of Bells',
];

// Exactly one quest per seed.
export const QUESTS = [
  { id: 'relic', title: 'RECOVER THE SUN RELIC',
    desc: 'Take the Sun Relic (*) from the Summit of Bells and carry it home to Pinefoot.' },
  { id: 'curse', title: 'BREAK THE CURSE',
    desc: 'Carry salt to the cursed shrine (*) on the Summit of Bells and cleanse it.' },
  { id: 'beast', title: 'DRIVE OUT THE BEAST',
    desc: 'Face the great beast (B*) laired on the Summit of Bells and drive it out.' },
];

// Gear gates danger: each piece opens terrain or counters an enemy outright.
export const GEAR = [
  { name: 'rope',       glyph: 'g', effect: 'cross rivers ~ and climb peaks ^' },
  { name: 'salt',       glyph: 'g', effect: 'dissolves wisps c; breaks the curse' },
  { name: 'iron axe',   glyph: 'g', effect: 'chops pines T; +2 dmg vs beasts B' },
  { name: 'brass bell', glyph: 'g', effect: 'ring it to scatter ridge-wolves r' },
  { name: 'lantern',    glyph: 'g', effect: 'wisp curses halved; +1 dmg in the cave' },
  { name: 'wool cloak', glyph: 'g', effect: 'storm cold costs no stamina' },
];

// Ordinary enemies. Every one telegraphs its next strike before it lands.
export const MOB_KINDS = {
  r: { kind: 'r', name: 'ridge-wolf', hp: 4, counter: 'brass bell',
       counterText: 'ring the brass bell — the ridge-wolf flees' },
  c: { kind: 'c', name: 'cursed wisp', hp: 3, counter: 'salt',
       counterText: 'throw salt — the cursed wisp dissolves' },
  B: { kind: 'B', name: 'cave bear', hp: 8, counter: null,
       counterText: 'no gear counter — shove, brace, or trade blows' },
};

export const LEGEND =
  '@ you · # rock · ^ peak (rope) · ~ river (rope) · T pine (axe) · > pass gate · ' +
  '* quest · ! true clue · g gear cache · % food · + shrine · r wolf · c wisp · B bear/beast';

export const CREDITS =
  'Credits: original code and ASCII art by the maker — no external art packs, no libraries, no network.';
