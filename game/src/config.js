// When the Mountain Calls — tuning, palette, quests and gear.
// One adventurer crosses a seeded pass of nine regions. Every number that
// shapes a decision lives here, so a balance pass touches this file only.

export const GRID = { width: 64, height: 25 };

// The pass is a 3x3 board of regions. Each region is 20 wide, 7 high, with a
// one-tile mountain border between neighbours. Region numbers run 1-9,
// left to right, top to bottom, so "region 6" always means the same place.
export const REGION = { width: 20, height: 7, border: 1 };
export const REGION_NAMES = [
  'Base Camp', 'Pinewood', 'Scree Slope',
  'The Chasm', 'Ice Shelf', 'The Hollow',
  'Old Shrine', "Beast's Den", 'Summit',
];

// Gates between neighbouring regions: [x, y] tiles that stay open. The pass
// change buries GATE_BURIED and opens GATE_OPENED instead.
export const GATES = [
  [21, 4], [42, 4],           // R1-R2, R2-R3
  [21, 12], [42, 12],         // R4-R5, R5-R6
  [21, 20], [42, 20],         // R7-R8, R8-R9
  [10, 8], [31, 8], [52, 8],  // R1-R4, R2-R5, R3-R6
  [10, 16], [31, 16], [52, 16], // R4-R7, R5-R8, R6-R9
];
export const GATE_BURIED = [42, 12];
export const GATE_OPENED = [42, 10];
// The chasm band across the Chasm region (R4, x 1..20) runs y 11..13 and
// splits it north from south: without the Rope there is no crossing, only
// the long way around through the Ice Shelf and the Beast's Den.
export const CHASM = { x0: 1, x1: 20, y0: 11, y1: 13 };
// After the pass changes, the old gravel crossing collapses and a new one
// opens at the west end of the band.
export const CHASM_COLLAPSED = { x0: 9, x1: 11, y0: 11, y1: 13 };
export const CHASM_FORD = { x0: 3, x1: 4, y0: 11, y1: 13 };

export const PLAYER = { hp: 10, food: 6, torches: 2, damage: 1 };
export const FOOD_EVERY_TURNS = 20;   // one ration eaten per this many turns
export const STARVE_EVERY_TURNS = 10; // at 0 food, lose 1 HP per this many
export const REST_HEAL = 3;            // HP regained resting at a campfire
export const VISION_DARK = 3;          // sight radius in the Hollow w/o lantern

// Quest kinds, one per seed. questForSeed picks the kind and the goal region.
export const QUESTS = {
  relic: { name: 'Recover the Sun Relic', verb: 'relic', goalText: 'Bring the Sun Relic back to Base Camp.' },
  curse: { name: 'Break the Frost Curse', verb: 'curse', goalText: 'Break the curse at the Old Shrine, then return to Base Camp.' },
  beast: { name: 'Drive Out the Ridge Beast', verb: 'beast', goalText: 'Slay the Ridge Beast in its den, then return to Base Camp.' },
};

export const GEAR = {
  rope:     { char: 'r', name: 'Rope',        desc: 'Lets you step onto the chasm.' },
  lantern:  { char: 'l', name: 'Lantern',     desc: 'Full sight in the dark Hollow.' },
  crampons: { char: 'c', name: 'Crampons',    desc: 'No sliding on the ice shelf.' },
  charm:    { char: 'a', name: 'Ward Charm',  desc: 'The curse cannot drain you.' },
  spear:    { char: '/', name: 'Hunting Spear', desc: 'You strike the beast for 2.' },
  torch:    { char: '!', name: 'Torch',       desc: 'Scares a wolf away. Use with T.' },
  ration:   { char: '%', name: 'Ration',      desc: '+2 food.' },
};

// Enemies. The wolf is the tactical centrepiece: it telegraphs its lunge.
export const ENEMY = {
  wolf:   { char: 'w', name: 'Wolf',        hp: 2, damage: 1, lungeDamage: 2, radius: 6, colour: '#d7a55a' },
  bandit: { char: 'b', name: 'Bandit',      hp: 3, damage: 1, radius: 3, colour: '#e5534b' },
  wraith: { char: 's', name: 'Snow Wraith', hp: 2, damage: 1, radius: 5, colour: '#9fd8ff' },
  beast:  { char: 'B', name: 'Ridge Beast', hp: 6, damage: 2, radius: 7, colour: '#ff7a59' },
};
export const BANDIT_TOLL = 2; // rations the bandit takes to let you through
export const WOLF_LUNGE_WINDUP = 1; // turns of crouch before the lunge
export const BEAST_SPEAR_DAMAGE = 2;

export const PALETTE = {
  backdrop: '#0d1117',
  panel: '#161b22',
  panelEdge: '#30363d',
  text: '#e6edf3',
  bright: '#ffd866',
  muted: '#8b949e',
  good: '#7ee787',
  bad: '#ff7b72',
  water: '#58a6ff',
  map: {
    '.': '#c9d1d9', ',': '#7ee787', 'T': '#3fb950', '^': '#8b949e',
    '#': '#6e7681', '~': '#58a6ff', '=': '#d29922', '*': '#a5d6ff',
    '"': '#6e7681', 'X': '#ff7b72', 'f': '#ff9e64', 'S': '#e3b341',
    'o': '#d2a8ff', '$': '#ffd866', 'C': '#bc8cff', 'B': '#ff7a59',
    '@': '#ffd866',
  },
  item: { r: '#e3b341', l: '#ffd866', c: '#a5d6ff', a: '#d2a8ff', '/': '#ff7b72', '!': '#ff9e64', '%': '#7ee787' },
  enemy: { w: '#d7a55a', b: '#e5534b', s: '#9fd8ff', B: '#ff7a59' },
};

export const FONT = '"DejaVu Sans Mono", "Liberation Mono", Menlo, Consolas, monospace';
export const CELL = { width: 15, height: 19 };
export const CANVAS = { width: 1280, height: 800 };
export const MAP_ORIGIN = { x: 14, y: 44 };
export const PANEL_X = 985;
export const LOG_Y = 530;

export const CREDITS = 'An original ASCII roguelike by Rezzrizz25 for make.fun — no borrowed art, no borrowed code.';
