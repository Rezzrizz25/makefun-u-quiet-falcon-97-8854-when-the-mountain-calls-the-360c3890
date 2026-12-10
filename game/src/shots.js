// The screenshot scenes behind ?shot=start|encounter|return|end. Each one
// plays the real rules forward from a fresh world, steered by a small
// autopilot that walks the real quest — rope, waystone, gear, goal, and the
// walk home through the changed pass — so every frame is what a real game
// looks like and the same seed always gives the same frame. The autopilot
// drives through the `play` callback main.js hands it (one player action,
// enemies and upkeep included), so shots never bypass the rules.
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';
import { QUESTS } from './config.js';
import { regionAt } from './world.js';

const MAX_TURNS = 600;

// Walk one step along the path to (tx, ty). Returns false when there is no
// path or we are already there.
function stepTowardTarget(world, play, tx, ty) {
  const { state } = world;
  if (state.player.x === tx && state.player.y === ty) return false;
  let path = world.findPath(tx, ty);
  if (!path || path.length === 0) path = world.findPath(tx, ty, true);
  if (!path || path.length === 0) return false;
  const [nx, ny] = path[0];
  return play({ type: 'move', dx: nx - state.player.x, dy: ny - state.player.y });
}

// Walk toward (tx, ty); if a creature blocks the only road, fight it
// instead of standing still, and wait only when nothing can be done.
function advance(world, play, tx, ty) {
  const { state } = world;
  if (state.player.x === tx && state.player.y === ty) return false;
  if (stepTowardTarget(world, play, tx, ty)) return true;
  const foe = state.enemies.find((e) => e.hp > 0 && Math.abs(e.x - state.player.x) + Math.abs(e.y - state.player.y) === 1);
  if (foe) return play({ type: 'move', dx: foe.x - state.player.x, dy: foe.y - state.player.y });
  return play({ type: 'wait' });
}

// Nearest item of a kind by path length (Infinity when unreachable).
function nearestItem(world, kind) {
  let best = null;
  let bestLen = Infinity;
  for (const it of world.state.items) {
    if (it.kind !== kind) continue;
    const path = world.findPath(it.x, it.y);
    const len = path ? path.length : Infinity;
    if (len < bestLen) { bestLen = len; best = it; }
  }
  return { item: best, length: bestLen };
}

// The autopilot's to-do list, in the order a sensible climber would do it.
function currentGoal(world) {
  const { state } = world;
  if (state.questDone) return { kind: 'home' };
  // Hurt and fed, the fire is worth the walk — but only a short one: a
  // cross-map detour to rest is how climbers starve.
  if (state.player.hp <= 4 && state.player.food > 0) {
    const fire = world.features.campfire;
    const path = world.findPath(fire.x, fire.y);
    if (path && path.length <= 30) return { kind: 'rest' };
  }
  if (!world.hasGear('rope')) {
    const rope = state.items.find((it) => it.kind === 'rope');
    if (rope) return { kind: 'item', item: rope };
  }
  if (!state.clueKnown) return { kind: 'waystone' };
  if (state.quest.kind === 'relic' && state.quest.goalRegion === 6 && !world.hasGear('lantern')) {
    const lantern = state.items.find((it) => it.kind === 'lantern');
    if (lantern) return { kind: 'item', item: lantern };
  }
  if (state.quest.kind === 'curse' && !world.hasGear('charm')) {
    const charm = state.items.find((it) => it.kind === 'charm');
    if (charm) return { kind: 'item', item: charm };
  }
  if (state.quest.kind === 'beast' && !world.hasGear('spear')) {
    const spear = state.items.find((it) => it.kind === 'spear');
    if (spear) return { kind: 'item', item: spear };
  }
  // Crampons stop the sliding: worth a short detour whenever the ice is
  // on the way, and the shelf is on the way to every deep region.
  if (!world.hasGear('crampons')) {
    const { item, length } = nearestItem(world, 'crampons');
    if (item && length <= 25) return { kind: 'item', item };
  }
  // Low on food, a ration nearby is worth the detour; starving, the
  // nearest one anywhere is worth it — but never a cross-map ramble.
  if (state.player.food <= 3) {
    const { item, length } = nearestItem(world, 'ration');
    if (item && (length <= 15 || state.player.food === 0)) return { kind: 'item', item };
  }
  if (state.quest.kind === 'relic') return { kind: 'relic' };
  if (state.quest.kind === 'curse') return { kind: 'altar' };
  return { kind: 'beast' };
}

// One autopilot turn toward the current goal. Returns false when the run is
// over or nothing can be done.
function autopilotTurn(world, play) {
  const { state } = world;
  if (state.over) return false;
  // A fight on your doorstep comes first: a crouching wolf is sidestepped
  // (its lunge misses and it lands winded), anything else adjacent is
  // struck — running from every wolf is how climbers starve.
  const foe = state.enemies.find((e) => e.hp > 0 && Math.abs(e.x - state.player.x) + Math.abs(e.y - state.player.y) === 1);
  if (foe) {
    if (foe.kind === 'beast' && state.quest.kind !== 'beast') {
      // Not our fight: step away from it (cornered, fight — there is no run).
      let best = null;
      let bestD = 1;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = state.player.x + dx;
        const ny = state.player.y + dy;
        if (!world.canEnter(nx, ny)) continue;
        const d = Math.abs(nx - foe.x) + Math.abs(ny - foe.y);
        if (d > bestD) { bestD = d; best = [dx, dy]; }
      }
      if (best) return play({ type: 'move', dx: best[0], dy: best[1] });
    }
    if (foe.kind === 'wolf' && foe.state === 'crouch') {
      const dx = Math.sign(foe.x - state.player.x);
      const dy = Math.sign(foe.y - state.player.y);
      const sidesteps = dx !== 0 ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]];
      for (const [sx, sy] of sidesteps) {
        if (world.canEnter(state.player.x + sx, state.player.y + sy)) {
          return play({ type: 'move', dx: sx, dy: sy });
        }
      }
    }
    if (foe.kind === 'bandit' && !foe.tollPaid && state.player.food >= 2) return play({ type: 'pay' });
    return play({ type: 'move', dx: foe.x - state.player.x, dy: foe.y - state.player.y });
  }
  // Rest at a campfire when hurt and fed.
  if (world.tileAt(state.player.x, state.player.y) === 'f' && state.player.hp < state.player.maxHp && state.player.food > 0) {
    return play({ type: 'rest' });
  }
  const goal = currentGoal(world);
  if (goal.kind === 'home') {
    const home = world.features.start;
    if (state.player.x === home.x && state.player.y === home.y) return false;
    if (!advance(world, play, home.x, home.y)) return false;
    return true;
  }
  if (goal.kind === 'rest') {
    const fire = world.features.campfire;
    if (state.player.x === fire.x && state.player.y === fire.y) return play({ type: 'rest' });
    return advance(world, play, fire.x, fire.y);
  }
  if (goal.kind === 'item') {
    const it = goal.item;
    if (state.player.x === it.x && state.player.y === it.y) return play({ type: 'get' });
    return advance(world, play, it.x, it.y);
  }
  if (goal.kind === 'waystone') {
    const w = world.features.waystone;
    if (state.player.x === w.x && state.player.y === w.y) return play({ type: 'examine' });
    return advance(world, play, w.x, w.y);
  }
  if (goal.kind === 'relic') {
    const r = world.features.relic;
    // Stepping onto the relic takes it (main.js completes the quest there),
    // so standing on it already means the goal is done.
    if (state.player.x === r.x && state.player.y === r.y) return play({ type: 'wait' });
    return advance(world, play, r.x, r.y);
  }
  if (goal.kind === 'altar') {
    const a = world.features.altar;
    if (state.player.x === a.x && state.player.y === a.y) return play({ type: 'examine' });
    return advance(world, play, a.x, a.y);
  }
  if (goal.kind === 'beast') {
    const beast = world.nearestEnemy('beast');
    if (!beast) return false;
    const d = Math.abs(beast.x - state.player.x) + Math.abs(beast.y - state.player.y);
    if (d === 1) return play({ type: 'move', dx: beast.x - state.player.x, dy: beast.y - state.player.y });
    return advance(world, play, beast.x, beast.y);
  }
  return false;
}

// Drive the autopilot until `done(world)` is true or the turn budget runs out.
function driveUntil(world, play, done) {
  for (let i = 0; i < MAX_TURNS && !world.state.over; i += 1) {
    if (done(world)) return true;
    if (!autopilotTurn(world, play)) return false;
  }
  return done(world);
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * `play` is main.js's one-turn driver: play({type:'move',dx,dy}) etc.
 */
export function stageShot(name, world, play) {
  if (name === 'start') {
    // A few steps into the climb: the map, the quest panel and Base Camp.
    world.log(`Seed ${world.state.seed}. ${QUESTS[world.state.quest.kind].name}.`);
    world.log('Find the waystone in the Scree Slope (region 3).');
    const fire = world.features.campfire;
    for (let i = 0; i < 5; i += 1) stepTowardTarget(world, play, fire.x, fire.y);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'encounter') {
    // Walk into the Pinewood, find a wolf, and hold two tiles off until it
    // crouches — the telegraphed lunge, with the choice box on screen.
    driveUntil(world, play, (w) => {
      const wolf = w.nearestEnemy('wolf');
      return !!wolf && Math.abs(wolf.x - w.state.player.x) + Math.abs(wolf.y - w.state.player.y) <= 2;
    });
    for (let i = 0; i < 12; i += 1) {
      const wolf = world.nearestEnemy('wolf');
      if (!wolf) break;
      const d = Math.abs(wolf.x - world.state.player.x) + Math.abs(wolf.y - world.state.player.y);
      if (wolf.state === 'crouch' && d <= 2) break;
      if (d < 2) {
        // Step back to two tiles so the wolf crouches instead of snapping.
        const dx = Math.sign(world.state.player.x - wolf.x);
        const dy = Math.sign(world.state.player.y - wolf.y);
        const nx = world.state.player.x + (dx !== 0 ? dx : 0);
        const ny = world.state.player.y + (dy !== 0 ? dy : 0);
        if (!world.canEnter(nx, ny)) { play({ type: 'wait' }); continue; }
        play({ type: 'move', dx: nx - world.state.player.x, dy: ny - world.state.player.y });
      } else if (d > 2) {
        stepTowardTarget(world, play, wolf.x, wolf.y);
      } else {
        play({ type: 'wait' });
      }
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'return') {
    // Finish the quest, then walk part of the way home through the changed
    // pass: the banner, the buried gate and the new cut all on screen.
    driveUntil(world, play, (w) => w.state.questDone);
    const home = world.features.start;
    for (let i = 0; i < 14 && !world.state.over; i += 1) {
      if (!stepTowardTarget(world, play, home.x, home.y)) break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    // The whole climb: quest, then home. Win or lose, the outcome shows.
    driveUntil(world, play, (w) => w.state.over);
    return { screen: SCREEN_OVER };
  }
  return { screen: SCREEN_PLAY };
}
