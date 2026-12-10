// Boot and the one loop: input is read every frame, each action is one
// turn, and the renderer paints what is there. The game moves between four
// screens: title, play, help and game over. Death ends the run; finishing
// the quest changes the pass behind you and the climb home decides the win.
//
// ?seed=N fixes the pass. ?shot=start|encounter|return|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { CANVAS, CELL, ENEMY, GEAR, GRID, MAP_ORIGIN } from './config.js';
import { TILE, createWorld, clueForQuest, regionAt, regionName, rumorForQuest } from './world.js';
import { SCREEN_HELP, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, render } from './render.js';
import {
  ACTION_CONFIRM, ACTION_EXAMINE, ACTION_GET, ACTION_HELP, ACTION_MOVE,
  ACTION_NEW_SEED, ACTION_PAY, ACTION_REST, ACTION_TORCH, ACTION_WAIT,
  createInput,
} from './input.js';
import { stageShot } from './shots.js';
import {
  BANDIT_TOLL, BEAST_SPEAR_DAMAGE, FOOD_EVERY_TURNS, PLAYER,
  REST_HEAL, STARVE_EVERY_TURNS,
} from './config.js';

const params = new URLSearchParams(location.search);
const seed = Math.max(1, parseInt(params.get('seed') || '7', 10) || 7);

const canvas = document.getElementById('game');
canvas.width = CANVAS.width;
canvas.height = CANVAS.height;
const ctx = canvas.getContext('2d');

const world = createWorld(seed);
let screen = SCREEN_TITLE;
let channelTurns = 0; // turns spent channeling the curse-break

function say(message) {
  world.log(message);
}

function describeTile() {
  const { state } = world;
  const tile = world.tileAt(state.player.x, state.player.y);
  // A tile's note fires once per tile kind: walking a whole ice shelf
  // should not fill the log with the same line.
  if (tile === state.lastDescribed) return '';
  state.lastDescribed = tile;
  if (tile === 'f') return 'A campfire crackles. R rests here.';
  if (tile === 'S') return 'A carved waystone. E reads it.';
  if (tile === 'C') return 'The Frost Curse altar. E breaks it — with a charm, or by channeling.';
  if (tile === '$') return 'The Sun Relic, warm as a coal. Step onto it to take it.';
  if (tile === '=') return 'Chasm below. The rope holds you.';
  if (tile === '*') return 'Blue ice. Crampons or a careful slide.';
  if (tile === '"') return 'Dark as a closed eye. A lantern would help.';
  return '';
}

function adjacentFoe() {
  const { state } = world;
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    if (Math.abs(e.x - state.player.x) + Math.abs(e.y - state.player.y) === 1) return e;
  }
  return null;
}

// One player turn: move, attack, use, wait, rest, pay or examine. Returns
// true when the turn passes (so enemies move), false for a no-op.
function playerTurn(action) {
  const { state } = world;
  if (state.over) return false;
  if (action.type === ACTION_MOVE) return movePlayer(action.dx, action.dy);
  if (action.type === ACTION_GET) return getItem();
  if (action.type === ACTION_TORCH) return useTorch();
  if (action.type === ACTION_WAIT) { say('You wait, listening to the mountain.'); return true; }
  if (action.type === ACTION_REST) return rest();
  if (action.type === ACTION_PAY) return payBandit();
  if (action.type === ACTION_EXAMINE) return examine();
  return false;
}

function movePlayer(dx, dy) {
  const { state } = world;
  const fromRegion = regionAt(state.player.x, state.player.y);
  const nx = state.player.x + dx;
  const ny = state.player.y + dy;
  const foe = world.enemyAt(nx, ny);
  if (foe) return attack(foe);
  if (!world.canEnter(nx, ny)) {
    const tile = world.tileAt(nx, ny);
    if (tile === '=') say('The chasm gapes. You need the Rope — or the long way over the ice.');
    else if (tile === 'T') say('Pines crowd too thick to pass.');
    else if (tile === '~') say('The stream is too cold and fast to wade.');
    else say('The mountain says no.');
    return false;
  }
  state.player.x = nx;
  state.player.y = ny;
  // Ice without crampons: slide one extra tile the same way.
  if (world.tileAt(nx, ny) === '*' && !world.hasGear('crampons')) {
    const sx = nx + dx;
    const sy = ny + dy;
    if (world.canEnter(sx, sy)) {
      state.player.x = sx;
      state.player.y = sy;
      say('You slide across the ice!');
    }
  }
  const region = regionAt(state.player.x, state.player.y);
  if (region >= 1) {
    world.markRegion(region);
    // Region-entry notes fire once, on arrival — never on every step.
    if (region !== fromRegion) {
      if (region === 2 && !state.rumorKnown) {
        state.rumorKnown = true;
        say(rumorForQuest(state.quest));
      }
      if (region === 6 && !world.hasGear('lantern')) say('The Hollow swallows the light. Your sight shrinks to an arm’s length.');
      if (region === 5 && !world.hasGear('crampons')) say('The ice shelf — every step wants to slide.');
    }
  }
  const here = describeTile();
  if (here) say(here);
  // Stepping onto the relic takes it: the quest is the walk, not a key press.
  if (world.tileAt(state.player.x, state.player.y) === TILE.relic && state.quest.kind === 'relic' && !state.questDone) {
    world.state.grid[state.player.y][state.player.x] = TILE.floor;
    completeQuest('You lift the Sun Relic — it is warm as a coal in your hands.');
  }
  const item = world.itemAt(state.player.x, state.player.y);
  if (item) say(`Here lies a ${GEAR[item.kind].name} (${item.char}). G picks it up.`);
  checkReturnHome();
  return true;
}

function attack(foe) {
  const { state } = world;
  let damage = PLAYER.damage;
  let note = '';
  if (foe.kind === 'beast' && world.hasGear('spear')) damage = BEAST_SPEAR_DAMAGE;
  if (foe.kind === 'wolf' && foe.state === 'winded') { damage = 2; note = ' — winded, it takes double!'; }
  foe.hp -= damage;
  state.kills += foe.hp <= 0 ? 1 : 0;
  say(`You strike the ${ENEMY[foe.kind].name} for ${damage}${note}`);
  if (foe.hp <= 0) {
    say(`The ${ENEMY[foe.kind].name} falls.`);
    if (foe.kind === 'beast' && state.quest.kind === 'beast') completeQuest('You drove out the Ridge Beast!');
  }
  return true;
}

function getItem() {
  const { state } = world;
  const item = world.itemAt(state.player.x, state.player.y);
  if (!item) { say('Nothing here to pick up.'); return false; }
  if (item.kind === 'ration') {
    state.player.food += 2;
    say('You pocket the ration. +2 food.');
  } else if (item.kind === 'torch') {
    state.player.torches += 1;
    say('You take the torch. +1 torch.');
  } else {
    state.gear.push(item.kind);
    say(`You take the ${GEAR[item.kind].name}. ${GEAR[item.kind].desc}`);
  }
  state.items = state.items.filter((it) => it !== item);
  return true;
}

function useTorch() {
  const { state } = world;
  const foe = adjacentFoe();
  if (!foe || foe.kind !== 'wolf') { say('No wolf beside you to scare.'); return false; }
  if (state.player.torches <= 0) { say('No torches left.'); return false; }
  state.player.torches -= 1;
  foe.hp = 0;
  state.kills += 1;
  say('You thrust the torch forward — the wolf yelps and flees into the pines.');
  return true;
}

function rest() {
  const { state } = world;
  if (world.tileAt(state.player.x, state.player.y) !== 'f') { say('No campfire here to rest at.'); return false; }
  if (state.player.food <= 0) { say('No food left to cook over the fire.'); return false; }
  if (state.player.hp >= state.player.maxHp) { say('You are already hale. The fire is for the cold.'); return false; }
  state.player.food -= 1;
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + REST_HEAL);
  say(`You rest by the fire, eat, and mend. +${REST_HEAL} HP, -1 food.`);
  return true;
}

function payBandit() {
  const { state } = world;
  const foe = adjacentFoe();
  if (!foe || foe.kind !== 'bandit') { say('No bandit here to pay.'); return false; }
  if (foe.tollPaid) { say('Already paid. He waves you through.'); return false; }
  if (state.player.food < BANDIT_TOLL) { say(`He wants ${BANDIT_TOLL} food. You have ${state.player.food}. Fight him, or go around.`); return false; }
  state.player.food -= BANDIT_TOLL;
  foe.tollPaid = true;
  foe.hp = 0;
  say(`You hand over ${BANDIT_TOLL} food. The bandit pockets it and steps aside.`);
  return true;
}

function examine() {
  const { state } = world;
  const tile = world.tileAt(state.player.x, state.player.y);
  if (tile === 'S') {
    state.clueKnown = true;
    say(`The waystone reads: "${clueForQuest(state.quest)}"`);
    return true;
  }
  if (tile === 'C') {
    if (state.quest.kind !== 'curse') { say('A cold altar. Nothing here answers you.'); return true; }
    if (state.questDone) { say('The altar is quiet now. The curse is broken.'); return true; }
    if (world.hasGear('charm')) {
      completeQuest('The Ward Charm burns bright — the Frost Curse shatters like spring ice!');
    } else {
      channelTurns += 1;
      say(`You press your hands to the altar and channel. ${3 - channelTurns} more turns — the cold bites (1 HP).`);
      state.player.hp -= 1;
      if (channelTurns >= 3) completeQuest('Three turns of cold — and the Frost Curse breaks!');
      if (state.player.hp <= 0) die('the curse’s cold');
    }
    return true;
  }
  if (tile === 'o') { say('Old shrine stones, worn smooth by a thousand hands.'); return true; }
  say('Nothing here needs a closer look.');
  return false;
}

function completeQuest(message) {
  const { state } = world;
  if (state.questDone) return;
  state.questDone = true;
  channelTurns = 0;
  say(message);
  say('The mountain shudders. Something behind you gives way…');
  world.applyPassChange();
}

function checkReturnHome() {
  const { state } = world;
  if (!state.questDone || state.over) return;
  if (regionAt(state.player.x, state.player.y) === 1) {
    state.over = true;
    state.won = true;
    say('You walk back into Base Camp as the sun breaks over the ridge.');
  }
}

function die(cause) {
  const { state } = world;
  if (state.over) return;
  state.over = true;
  state.won = false;
  state.deathCause = cause;
  say(`You fall. ${cause}.`);
}

// Enemy turns. The wolf telegraphs: prowl → crouch (one turn) → lunge two
// tiles at where you stood when it crouched. Step aside and it misses, and
// it lands winded — your next strike on it hits for 2.
function enemiesAct() {
  const { state } = world;
  for (const foe of state.enemies) {
    if (foe.hp <= 0 || state.over) continue;
    const dist = Math.abs(foe.x - state.player.x) + Math.abs(foe.y - state.player.y);
    const def = ENEMY[foe.kind];
    if (foe.kind === 'wolf') {
      if (foe.state === 'crouch') {
        // Lunge up to two tiles toward the spot the player stood on when it
        // crouched, stopping short of the player: landing on them is a hit,
        // not a shared tile. Step aside and it misses, landing winded.
        const tx = foe.lungeX;
        const ty = foe.lungeY;
        let lx = foe.x;
        let ly = foe.y;
        let hit = false;
        for (let s = 0; s < 2; s += 1) {
          const nx = lx + Math.sign(tx - lx);
          const ny = ly + Math.sign(ty - ly);
          if (nx === state.player.x && ny === state.player.y) { hit = true; break; }
          if (!world.canEnter(nx, ny) || world.tileAt(nx, ny) === TILE.chasm) break;
          lx = nx; ly = ny;
          if (lx === tx && ly === ty) break;
        }
        foe.x = lx; foe.y = ly;
        foe.state = 'winded';
        if (hit) {
          state.player.hp -= def.lungeDamage;
          say(`The wolf lunges and tears into you! -${def.lungeDamage} HP.`);
        } else {
          say('The wolf lunges — and misses! It lands winded. Strike now for 2.');
        }
        continue;
      }
      if (foe.state === 'winded') foe.state = 'prowl';
      if (dist <= def.radius) {
        if (dist === 2) {
          foe.state = 'crouch';
          foe.lungeX = state.player.x;
          foe.lungeY = state.player.y;
          say('The wolf crouches low — it lunges next turn!');
        } else if (dist === 1) {
          state.player.hp -= def.damage;
          say(`The wolf snaps at you! -${def.damage} HP.`);
        } else {
          stepToward(foe);
        }
      } else {
        wander(foe);
      }
      continue;
    }
    if (foe.kind === 'bandit') {
      if (foe.tollPaid) continue;
      if (dist === 1) {
        state.player.hp -= def.damage;
        say(`The bandit clubs you! -${def.damage} HP. (P pays ${BANDIT_TOLL} food to pass.)`);
      } else if (dist <= def.radius) {
        stepToward(foe);
      }
      continue;
    }
    if (foe.kind === 'wraith') {
      if (dist === 1) {
        if (!world.hasGear('charm')) {
          state.player.hp -= 1;
          say('The wraith’s cold drains you! -1 HP. (The Ward Charm stops this.)');
        }
        state.player.hp -= def.damage;
        say(`The wraith touches you! -${def.damage} HP.`);
      } else if (dist <= def.radius) {
        stepToward(foe);
      } else {
        wander(foe);
      }
      continue;
    }
    if (foe.kind === 'beast') {
      if (dist === 1) {
        state.player.hp -= def.damage;
        say(`The Ridge Beast mauls you! -${def.damage} HP.`);
      } else if (dist <= def.radius) {
        stepToward(foe);
      }
      continue;
    }
  }
  if (state.player.hp <= 0 && !state.over) {
    die(foeCause());
  }
}

function foeCause() {
  const { state } = world;
  for (const e of state.enemies) {
    if (e.hp > 0 && Math.abs(e.x - state.player.x) + Math.abs(e.y - state.player.y) <= 1) {
      return `slain by the ${ENEMY[e.kind].name}`;
    }
  }
  return 'the mountain’s cold';
}

function stepToward(foe) {
  // Enemies walk the ground, never the chasm and never through each other.
  // (world.canEnter is the player's rule — it would let them use your rope.)
  const { state } = world;
  const dx = Math.sign(state.player.x - foe.x);
  const dy = Math.sign(state.player.y - foe.y);
  const options = Math.abs(dx) >= Math.abs(dy) ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
  for (const [ox, oy] of options) {
    const nx = foe.x + ox;
    const ny = foe.y + oy;
    if (nx === state.player.x && ny === state.player.y) continue;
    if (world.enemyAt(nx, ny)) continue;
    const t = world.tileAt(nx, ny);
    if (t === TILE.wall || t === TILE.tree || t === TILE.rock || t === TILE.water || t === TILE.chasm) continue;
    foe.x = nx; foe.y = ny;
    return;
  }
}

function wander(foe) {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const [dx, dy] = dirs[(foe.x * 7 + foe.y * 13 + world.state.turns) % 4];
  const nx = foe.x + dx;
  const ny = foe.y + dy;
  if (world.canEnter(nx, ny)) { foe.x = nx; foe.y = ny; }
}

// Hunger, starvation and the curse's cold, once per turn.
function upkeep() {
  const { state } = world;
  if (state.over) return;
  state.turns += 1;
  if (state.turns % FOOD_EVERY_TURNS === 0) {
    if (state.player.food > 0) {
      state.player.food -= 1;
      say('You eat a ration on the move. -1 food.');
    }
  }
  if (state.player.food <= 0 && state.turns % STARVE_EVERY_TURNS === 0) {
    state.player.hp -= 1;
    say('Hunger gnaws. -1 HP. Find food.');
  }
  if (state.quest.kind === 'curse' && !state.questDone) {
    const altar = world.features.altar;
    const d = Math.abs(altar.x - state.player.x) + Math.abs(altar.y - state.player.y);
    if (d <= 2 && !world.hasGear('charm')) {
      state.player.hp -= 1;
      say('The curse’s cold seeps into you. -1 HP.');
    }
  }
  if (state.player.hp <= 0) die('hunger and cold');
}

function endTurn() {
  enemiesAct();
  upkeep();
  if (world.state.over) screen = SCREEN_OVER;
}

function handleAction(action) {
  if (screen === SCREEN_TITLE) {
    if (action.type === ACTION_CONFIRM) { screen = SCREEN_PLAY; say(`Seed ${world.state.seed}. ${world.state.quest.name}. Find the waystone in the Scree Slope.`); }
    else if (action.type === ACTION_NEW_SEED) newGame(seed + 1);
    else if (action.type === ACTION_HELP) screen = SCREEN_HELP;
    return;
  }
  if (screen === SCREEN_HELP) {
    if (action.type === ACTION_HELP || action.type === ACTION_CONFIRM) screen = SCREEN_PLAY;
    return;
  }
  if (screen === SCREEN_OVER) {
    if (action.type === ACTION_CONFIRM) newGame(world.state.seed);
    else if (action.type === ACTION_NEW_SEED) newGame(world.state.seed + 1);
    return;
  }
  if (action.type === ACTION_HELP) { screen = SCREEN_HELP; return; }
  if (action.type === ACTION_NEW_SEED) { newGame(world.state.seed + 1); return; }
  if (action.type === ACTION_CONFIRM) return;
  if (playerTurn(action)) endTurn();
  render(ctx, world, screen);
}

function newGame(nextSeed) {
  // Swap in a fresh world: the new object's methods close over its own
  // state, so one assign replaces the whole game.
  const fresh = createWorld(nextSeed);
  Object.assign(world, fresh);
  channelTurns = 0;
  screen = SCREEN_TITLE;
  render(ctx, world, screen);
}

function clickToAction(click) {
  const { state } = world;
  const tx = Math.floor((click.x - MAP_ORIGIN.x) / CELL.width);
  const ty = Math.floor((click.y - MAP_ORIGIN.y) / CELL.height);
  if (tx < 0 || ty < 0 || tx >= GRID.width || ty >= GRID.height) return null;
  const foe = world.enemyAt(tx, ty);
  if (foe && Math.abs(foe.x - state.player.x) + Math.abs(foe.y - state.player.y) === 1) return { type: 'attack-click', foe };
  const path = world.findPath(tx, ty);
  if (!path || path.length === 0) return null;
  const [nx, ny] = path[0];
  return { type: ACTION_MOVE, dx: nx - state.player.x, dy: ny - state.player.y };
}

const input = createInput(canvas);

function frame() {
  for (const action of input.take()) handleAction(action);
  const click = input.takeClick();
  if (click && screen === SCREEN_PLAY) {
    const action = clickToAction(click);
    if (action) {
      if (action.foe) { attack(action.foe); endTurn(); }
      else handleAction(action);
    }
  }
  render(ctx, world, screen);
  requestAnimationFrame(frame);
}

// A staged screenshot scene: play the real rules forward, then paint.
const shot = params.get('shot');
if (shot) {
  const play = (action) => {
    if (playerTurn(action)) { endTurn(); return true; }
    return false;
  };
  const staged = stageShot(shot, world, play);
  screen = staged.screen;
  render(ctx, world, screen);
  render(ctx, world, screen);
  window.__shotReady = true;
} else {
  say('The mountain calls. Press ENTER to climb.');
  render(ctx, world, screen);
  requestAnimationFrame(frame);
}
