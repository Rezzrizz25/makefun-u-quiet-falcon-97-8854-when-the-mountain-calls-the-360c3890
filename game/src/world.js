// When the Mountain Calls — the seeded pass itself.
// No drawing and no browser in here: a grid of ASCII tiles, nine regions,
// the quest, the clue, the gear, the enemies and the rules that move them.
// main.js drives it one keyboard turn at a time; shots.js drives it with an
// autopilot through the same public functions, so every screenshot is a real
// game state.
import {
  BANDIT_TOLL, BEAST_SPEAR_DAMAGE, CHASM, CHASM_COLLAPSED, CHASM_FORD,
  ENEMY, FOOD_EVERY_TURNS, GATE_BURIED, GATE_OPENED, GATES, GEAR, GRID,
  PLAYER, QUESTS, REGION, REGION_NAMES, REST_HEAL, STARVE_EVERY_TURNS,
  VISION_DARK,
} from './config.js';
import { createRandom, intBetween, pick } from './random.js';

export const TILE = {
  floor: '.', grass: ',', tree: 'T', rock: '^', wall: '#', water: '~',
  chasm: '=', ice: '*', dark: '"', trap: 'X', fire: 'f', stone: 'S',
  shrine: 'o', relic: '$', altar: 'C',
};

// Which seed sets which quest, and where its goal waits. The waystone in
// region 3 always tells the truth; the torn note in region 2 always lies.
export function questForSeed(seed) {
  const kinds = ['relic', 'curse', 'beast'];
  const kind = kinds[seed % 3];
  if (kind === 'curse') return { kind, goalRegion: 7 };
  if (kind === 'beast') return { kind, goalRegion: 8 };
  // Relic: the seed picks the Hollow (6) or the Summit (9).
  return { kind, goalRegion: seed % 2 === 0 ? 6 : 9 };
}

export function clueForQuest(quest) {
  if (quest.kind === 'relic') {
    return quest.goalRegion === 6
      ? 'The Sun Relic sleeps in the Hollow (region 6).'
      : 'The Sun Relic waits on the Summit (region 9).';
  }
  if (quest.kind === 'curse') return 'The Frost Curse is bound at the Old Shrine (region 7).';
  return "The Ridge Beast dens in region 8 — bring a spear.";
}

export function rumorForQuest(quest) {
  if (quest.kind === 'relic') return "A torn note: 'The relic is in the Beast's Den!' — it smells of a lie.";
  if (quest.kind === 'curse') return "A torn note: 'The curse lives on the Summit!' — it smells of a lie.";
  return "A torn note: 'The beast fled to the Hollow!' — it smells of a lie.";
}

// Guarantee the pass is connected (see createWorld): flood from the start
// over tiles that need no gear; for every walkable tile the flood misses,
// carve the cheapest path to the flood (0-1 BFS: floor costs 0, a scattered
// blocker costs 1 carve, walls and the chasm are never carved).
function repairConnectivity(grid, startX, startY) {
  const WALK = new Set(['.', ',', '"', '*', 'X', 'f', 'S', 'o', 'C', '$']);
  const CARVE = new Set(['T', '^', '~']);
  const inBounds = (x, y) => x >= 0 && y >= 0 && x < GRID.width && y < GRID.height;
  const key = (x, y) => y * GRID.width + x;
  function flood() {
    const seen = new Set([key(startX, startY)]);
    const queue = [[startX, startY]];
    while (queue.length > 0) {
      const [x, y] = queue.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inBounds(nx, ny) || seen.has(key(nx, ny))) continue;
        if (!WALK.has(grid[ny][nx])) continue;
        seen.add(key(nx, ny));
        queue.push([nx, ny]);
      }
    }
    return seen;
  }
  // Cheapest path from (sx, sy) to any tile in `target`; null if none.
  function cheapestPath(sx, sy, target) {
    const dist = new Map([[key(sx, sy), 0]]);
    const prev = new Map();
    const deque = [[sx, sy]];
    while (deque.length > 0) {
      const [x, y] = deque.shift();
      const d = dist.get(key(x, y));
      if (target.has(key(x, y))) {
        const path = [];
        let cur = [x, y];
        while (cur) { path.unshift(cur); cur = prev.get(key(cur[0], cur[1])); }
        return path;
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inBounds(nx, ny)) continue;
        const t = grid[ny][nx];
        if (t === TILE.wall || t === TILE.chasm) continue;
        const cost = WALK.has(t) ? 0 : CARVE.has(t) ? 1 : Infinity;
        if (cost === Infinity) continue;
        const nd = d + cost;
        if (nd < (dist.get(key(nx, ny)) ?? Infinity)) {
          dist.set(key(nx, ny), nd);
          prev.set(key(nx, ny), [x, y]);
          if (cost === 0) deque.unshift([nx, ny]); else deque.push([nx, ny]);
        }
      }
    }
    return null;
  }
  for (let round = 0; round < 40; round += 1) {
    const reached = flood();
    let missing = null;
    for (let y = 0; y < GRID.height && !missing; y += 1) {
      for (let x = 0; x < GRID.width; x += 1) {
        if (WALK.has(grid[y][x]) && !reached.has(key(x, y))) { missing = [x, y]; break; }
      }
    }
    if (!missing) return;
    const path = cheapestPath(missing[0], missing[1], reached);
    if (!path) return; // nothing carvable reaches it (should not happen)
    for (const [x, y] of path) {
      if (CARVE.has(grid[y][x])) grid[y][x] = TILE.floor;
    }
  }
}

// Region rect for a 1-based region number.
export function regionRect(region) {
  const col = (region - 1) % 3;
  const row = Math.floor((region - 1) / 3);
  const x0 = 1 + col * (REGION.width + REGION.border);
  const y0 = 1 + row * (REGION.height + REGION.border);
  return { x0, y0, x1: x0 + REGION.width - 1, y1: y0 + REGION.height - 1 };
}

export function regionAt(x, y) {
  if (x < 1 || y < 1 || x >= GRID.width - 1 || y >= GRID.height - 1) return 0;
  const col = Math.floor((x - 1) / (REGION.width + REGION.border));
  const row = Math.floor((y - 1) / (REGION.height + REGION.border));
  const inCol = (x - 1) % (REGION.width + REGION.border) < REGION.width;
  const inRow = (y - 1) % (REGION.height + REGION.border) < REGION.height;
  if (!inCol || !inRow) return 0; // standing on a border line, not a region
  return row * 3 + col + 1;
}

export function regionName(region) {
  return region >= 1 && region <= 9 ? REGION_NAMES[region - 1] : 'The Border';
}

function randomFloorTile(random, region, x, y) {
  const r = random();
  if (region === 2) return r < 0.22 ? TILE.tree : r < 0.30 ? TILE.grass : TILE.floor;
  if (region === 3) return r < 0.20 ? TILE.rock : r < 0.26 ? TILE.grass : TILE.floor;
  if (region === 5) return r < 0.38 ? TILE.ice : TILE.floor;
  if (region === 6) return r < 0.55 ? TILE.dark : TILE.floor;
  if (region === 8) return r < 0.25 ? TILE.grass : TILE.floor;
  if (region === 9) return r < 0.10 ? TILE.rock : TILE.floor;
  return r < 0.08 ? TILE.grass : TILE.floor;
}

export function createWorld(seed) {
  const random = createRandom(seed * 7919 + 13);
  const quest = questForSeed(seed);
  const grid = [];
  for (let y = 0; y < GRID.height; y += 1) {
    grid.push(new Array(GRID.width).fill(TILE.wall));
  }
  // Carve the nine regions out of the mountain.
  for (let region = 1; region <= 9; region += 1) {
    const { x0, y0, x1, y1 } = regionRect(region);
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) grid[y][x] = randomFloorTile(random, region, x, y);
    }
  }
  // Open the gates.
  for (const [gx, gy] of GATES) grid[gy][gx] = TILE.floor;
  // The chasm band across the Chasm region.
  for (let y = CHASM.y0; y <= CHASM.y1; y += 1) {
    for (let x = CHASM.x0; x <= CHASM.x1; x += 1) grid[y][x] = TILE.chasm;
  }
  // A gate is only a gate if you can reach it: force the tiles beside each
  // gate clear of scattered rock, trees and water. The chasm itself stays —
  // the Rope is the way through it, and the ford after the pass changes.
  for (const [gx, gy] of GATES) {
    for (const [nx, ny] of [[gx - 1, gy], [gx + 1, gy], [gx, gy - 1], [gx, gy + 1]]) {
      if (nx < 1 || ny < 1 || nx >= GRID.width - 1 || ny >= GRID.height - 1) continue;
      const t = grid[ny][nx];
      if (t === TILE.rock || t === TILE.tree || t === TILE.water) grid[ny][nx] = TILE.floor;
    }
  }
  // A stream through the Pinewood — a short run, never a wall: it crosses
  // only the middle rows so the region stays walkable around both ends.
  const streamX = intBetween(random, 24, 30);
  for (let y = 2; y <= 5; y += 1) if (grid[y][streamX] === TILE.floor) grid[y][streamX] = TILE.water;
  for (let i = 0; i < 4; i += 1) {
    const tx = intBetween(random, 44, 60);
    const ty = intBetween(random, 2, 6);
    if (grid[ty][tx] === TILE.floor) grid[ty][tx] = TILE.trap;
  }

  const state = {
    seed,
    quest,
    grid,
    player: { x: 5, y: 4, hp: PLAYER.hp, maxHp: PLAYER.hp, food: PLAYER.food, torches: PLAYER.torches },
    gear: [],
    items: [],
    enemies: [],
    turns: 0,
    kills: 0,
    regionsVisited: [1],
    clueKnown: false,
    rumorKnown: false,
    questDone: false,
    passChanged: false,
    over: false,
    won: false,
    deathCause: '',
    log: [],
  };

  function placeItem(kind, region, avoid) {
    const { x0, y0, x1, y1 } = regionRect(region);
    for (let tries = 0; tries < 60; tries += 1) {
      const x = intBetween(random, x0, x1);
      const y = intBetween(random, y0, y1);
      if (grid[y][x] !== TILE.floor && grid[y][x] !== TILE.grass) continue;
      if (avoid && avoid.some(([ax, ay]) => ax === x && ay === y)) continue;
      if (state.items.some((it) => it.x === x && it.y === y)) continue;
      state.items.push({ kind, x, y, char: GEAR[kind].char });
      return { x, y };
    }
    return null;
  }

  function placeEnemy(kind, region) {
    const { x0, y0, x1, y1 } = regionRect(region);
    for (let tries = 0; tries < 80; tries += 1) {
      const x = intBetween(random, x0, x1);
      const y = intBetween(random, y0, y1);
      if (grid[y][x] !== TILE.floor && grid[y][x] !== TILE.grass && grid[y][x] !== TILE.dark) continue;
      if (Math.abs(x - state.player.x) + Math.abs(y - state.player.y) < 6) continue;
      if (state.enemies.some((e) => e.x === x && e.y === y)) continue;
      const def = ENEMY[kind];
      state.enemies.push({ kind, x, y, hp: def.hp, state: 'prowl', lungeX: 0, lungeY: 0, tollPaid: false });
      return { x, y };
    }
    return null;
  }

  // Fixed features: campfire at Base Camp, waystone in the Scree Slope.
  const camp = regionRect(1);
  grid[3][camp.x0 + 8] = TILE.fire;
  state.player.x = camp.x0 + 2;
  state.player.y = 3;
  const scree = regionRect(3);
  grid[4][scree.x0 + 10] = TILE.stone;
  // Shrine tiles in the Old Shrine, altar at its heart.
  const shrine = regionRect(7);
  grid[shrine.y0 + 2][shrine.x0 + 9] = TILE.shrine;
  grid[shrine.y0 + 3][shrine.x0 + 10] = TILE.altar;
  grid[shrine.y0 + 2][shrine.x0 + 11] = TILE.shrine;
  // The quest goal.
  if (quest.kind === 'relic') {
    const goal = regionRect(quest.goalRegion);
    grid[goal.y0 + 3][goal.x0 + 10] = TILE.relic;
  }
  // Guarantee the pass is connected: a chance wall of trees or rocks can
  // seal a region shut, so flood from the start over tiles that need no
  // gear and carve the cheapest path to anything the flood misses. Walls
  // and the chasm are never carved — the Rope stays the way through it.
  repairConnectivity(grid, state.player.x, state.player.y);
  // Gear caches: rope in the Pinewood, lantern by the waystone, crampons on
  // the ice, the ward charm at the shrine's door, the spear before the den.
  placeItem('rope', 2);
  placeItem('lantern', 3, [[scree.x0 + 10, 4]]);
  placeItem('crampons', 5);
  placeItem('charm', 7);
  placeItem('spear', 8);
  placeItem('torch', 2);
  placeItem('torch', 4);
  placeItem('ration', 1);
  placeItem('ration', 6);
  placeItem('ration', 9);
  // The torn note's lie is told when the player first enters the Pinewood
  // (main.js logs it), not as an item on the ground.
  // Enemies: wolves in the woods and scree, one bandit on the chasm gate,
  // wraiths in the Hollow, the beast in its den.
  placeEnemy('wolf', 2);
  placeEnemy('wolf', 2);
  placeEnemy('wolf', 3);
  placeEnemy('wraith', 6);
  placeEnemy('wraith', 6);
  const bandit = placeEnemy('bandit', 4);
  // The bandit guards the east gate of the Chasm from the Ice Shelf side,
  // on solid ground — never standing on the chasm itself.
  if (bandit) { state.enemies[state.enemies.length - 1].x = 22; state.enemies[state.enemies.length - 1].y = 12; }
  const den = regionRect(8);
  state.enemies.push({ kind: 'beast', x: den.x0 + 10, y: den.y0 + 3, hp: ENEMY.beast.hp, state: 'prowl', lungeX: 0, lungeY: 0, tollPaid: false });

  function tileAt(x, y) {
    if (x < 0 || y < 0 || x >= GRID.width || y >= GRID.height) return TILE.wall;
    return grid[y][x];
  }

  function hasGear(kind) {
    return state.gear.includes(kind);
  }

  function enemyAt(x, y) {
    return state.enemies.find((e) => e.x === x && e.y === y && e.hp > 0) || null;
  }

  // Can the player step onto this tile right now? Gear gates the chasm:
  // without the Rope it is a wall of air. (After the pass changes, the new
  // gravel ford is plain floor, so it needs no rope at all.)
  function canEnter(x, y) {
    const t = tileAt(x, y);
    if (t === TILE.wall || t === TILE.tree || t === TILE.rock || t === TILE.water) return false;
    if (t === TILE.chasm && !hasGear('rope')) return false;
    if (enemyAt(x, y)) return false;
    return true;
  }

  function log(message) {
    state.log.push(message);
    if (state.log.length > 40) state.log.shift();
  }

  function markRegion(region) {
    if (region >= 1 && region <= 9 && !state.regionsVisited.includes(region)) {
      state.regionsVisited.push(region);
    }
  }

  // The pass changes behind you: the old east gate is buried, a new cut
  // opens two tiles north, the chasm's old crossing collapses and a gravel
  // ford rises at the west end. The return journey is never the same road.
  function applyPassChange() {
    if (state.passChanged) return;
    state.passChanged = true;
    const [bx, by] = GATE_BURIED;
    grid[by][bx] = TILE.wall;
    const [ox, oy] = GATE_OPENED;
    grid[oy][ox] = TILE.floor;
    for (let y = CHASM_COLLAPSED.y0; y <= CHASM_COLLAPSED.y1; y += 1) {
      for (let x = CHASM_COLLAPSED.x0; x <= CHASM_COLLAPSED.x1; x += 1) grid[y][x] = TILE.rock;
    }
    for (let y = CHASM_FORD.y0; y <= CHASM_FORD.y1; y += 1) {
      for (let x = CHASM_FORD.x0; x <= CHASM_FORD.x1; x += 1) grid[y][x] = TILE.floor;
    }
    log('THE PASS HAS CHANGED — rockfall buries the east gate; a new cut opens north of it.');
    log('The old chasm crossing is gone; a gravel ford rises at the west end.');
  }

  function nearestEnemy(kind) {
    let best = null;
    let bestD = Infinity;
    for (const e of state.enemies) {
      if (e.kind !== kind || e.hp <= 0) continue;
      const d = Math.abs(e.x - state.player.x) + Math.abs(e.y - state.player.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  // Breadth-first search over tiles the player can enter right now. The
  // autopilot and the mouse both steer with this; it never cheats the gates.
  // With throughEnemies, enemy tiles count as passable (the caller then
  // bumps into them to fight): a wolf guarding a gate must not strand the
  // autopilot on the wrong side of the pass.
  function findPath(tx, ty, throughEnemies = false) {
    const key = (x, y) => y * GRID.width + x;
    const prev = new Map();
    const queue = [[state.player.x, state.player.y]];
    prev.set(key(state.player.x, state.player.y), null);
    while (queue.length > 0) {
      const [x, y] = queue.shift();
      if (x === tx && y === ty) {
        const path = [];
        let cur = [x, y];
        while (cur) {
          path.unshift(cur);
          cur = prev.get(key(cur[0], cur[1]));
        }
        return path.slice(1);
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (prev.has(key(nx, ny))) continue;
        const passable = canEnter(nx, ny) || (throughEnemies && enemyAt(nx, ny) !== null);
        if (!passable && !(nx === tx && ny === ty && tileAt(nx, ny) !== TILE.wall)) continue;
        prev.set(key(nx, ny), [x, y]);
        queue.push([nx, ny]);
      }
    }
    return null;
  }

  function itemAt(x, y) {
    return state.items.find((it) => it.x === x && it.y === y) || null;
  }

  return {
    state, tileAt, hasGear, enemyAt, canEnter, findPath, itemAt, log,
    markRegion, applyPassChange, nearestEnemy, questForSeed, clueForQuest,
    rumorForQuest, regionAt, regionName,
    // Exposed for the autopilot: the fixed features it must visit.
    features: {
      waystone: { x: scree.x0 + 10, y: 4 },
      campfire: { x: camp.x0 + 8, y: 3 },
      altar: { x: shrine.x0 + 10, y: shrine.y0 + 3 },
      relic: quest.kind === 'relic' ? { x: regionRect(quest.goalRegion).x0 + 10, y: regionRect(quest.goalRegion).y0 + 3 } : null,
      beastDen: { x: den.x0 + 10, y: den.y0 + 3 },
      start: { x: camp.x0 + 2, y: 3 },
    },
  };
}
