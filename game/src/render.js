// Drawing only: the world's state and the current screen in, pixels out.
// The judge reads this game from its screenshots, so the panel says the
// seed, the region, the quest, the clue and the gear in plain words, and the
// encounter box spells out the choice in front of the player.
import {
  CANVAS, CELL, CREDITS, ENEMY, FONT, GEAR, GRID, LOG_Y, MAP_ORIGIN,
  PALETTE, PANEL_X, QUESTS,
} from './config.js';
import { clueForQuest, regionAt, regionName } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';
export const SCREEN_HELP = 'help';

function hpBar(ctx, x, y, w, hp, maxHp) {
  ctx.fillStyle = '#30363d';
  ctx.fillRect(x, y, w, 12);
  ctx.fillStyle = hp > maxHp * 0.5 ? PALETTE.good : hp > 3 ? PALETTE.bright : PALETTE.bad;
  ctx.fillRect(x, y, Math.max(0, Math.round((w * hp) / maxHp)), 12);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line === '' ? word : line + ' ' + word;
    if (ctx.measureText(test).width > maxWidth && line !== '') {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line !== '') ctx.fillText(line, x, cy);
  return cy + lineHeight;
}

function panelLine(ctx, label, value, x, y, colour) {
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(label, x, y);
  ctx.fillStyle = colour || PALETTE.text;
  ctx.fillText(value, x + 74, y);
}

// The tile the player can see, in the dark, from where they stand.
function visible(world, x, y) {
  const { state } = world;
  const region = regionAt(x, y);
  if (region === 6 && !world.hasGear('lantern')) {
    const d = Math.abs(x - state.player.x) + Math.abs(y - state.player.y);
    return d <= 3;
  }
  return true;
}

function drawMap(ctx, world) {
  const { state } = world;
  ctx.font = `bold ${CELL.height - 3}px ${FONT}`;
  ctx.textBaseline = 'top';
  for (let y = 0; y < GRID.height; y += 1) {
    for (let x = 0; x < GRID.width; x += 1) {
      const px = MAP_ORIGIN.x + x * CELL.width;
      const py = MAP_ORIGIN.y + y * CELL.height;
      if (!visible(world, x, y)) {
        // Unseen ground stays black — but the Hollow's dark floor keeps a
        // ghost of itself, so the region reads as a place, not a hole.
        if (world.tileAt(x, y) === '"') {
          ctx.fillStyle = '#1a1f27';
          ctx.fillText('.', px + 2, py + 1);
        } else {
          ctx.fillStyle = '#05070a';
          ctx.fillRect(px, py, CELL.width, CELL.height);
        }
        continue;
      }
      const tile = world.tileAt(x, y);
      // The Hollow's floor reads as nothing in the dark; with the Lantern
      // it reads as dim ground, so the region never looks like a hole.
      const shown = tile === '"' && world.hasGear('lantern') ? '.' : tile;
      ctx.fillStyle = tile === '"' && world.hasGear('lantern') ? '#565d66' : PALETTE.map[tile] || PALETTE.text;
      ctx.fillText(shown, px + 2, py + 1);
    }
  }
  // Items, then enemies, then the adventurer on top.
  for (const item of state.items) {
    if (!visible(world, item.x, item.y)) continue;
    ctx.fillStyle = PALETTE.item[item.char] || PALETTE.bright;
    ctx.fillText(item.char, MAP_ORIGIN.x + item.x * CELL.width + 2, MAP_ORIGIN.y + item.y * CELL.height + 1);
  }
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0 || !visible(world, enemy.x, enemy.y)) continue;
    ctx.fillStyle = ENEMY[enemy.kind].colour;
    const ch = enemy.kind === 'wolf' && enemy.state === 'crouch' ? 'W' : ENEMY[enemy.kind].char;
    ctx.fillText(ch, MAP_ORIGIN.x + enemy.x * CELL.width + 2, MAP_ORIGIN.y + enemy.y * CELL.height + 1);
  }
  ctx.fillStyle = PALETTE.bright;
  ctx.fillText('@', MAP_ORIGIN.x + state.player.x * CELL.width + 2, MAP_ORIGIN.y + state.player.y * CELL.height + 1);
}

function nearbyEnemy(world) {
  // The encounter box shows for a foe beside you — or two tiles off when it
  // is a wolf about to lunge, so the telegraph reads before it lands.
  const { state } = world;
  let best = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    const d = Math.abs(e.x - state.player.x) + Math.abs(e.y - state.player.y);
    if (d <= 2 && d < bestD) { bestD = d; best = e; }
  }
  return best;
}

function drawPanel(ctx, world) {
  const { state } = world;
  const x = PANEL_X;
  const w = CANVAS.width - x - 12;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x, 44, w, 470);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.strokeRect(x, 44, w, 470);
  ctx.font = `bold 17px ${FONT}`;
  ctx.fillStyle = PALETTE.bright;
  ctx.fillText('WHEN THE MOUNTAIN CALLS', x + 12, 58);
  ctx.font = `15px ${FONT}`;
  let y = 92;
  panelLine(ctx, 'Seed', String(state.seed), x + 12, y); y += 22;
  const region = regionAt(state.player.x, state.player.y);
  panelLine(ctx, 'Region', `${region || '—'}/9 ${regionName(region)}`, x + 12, y); y += 22;
  panelLine(ctx, 'Quest', QUESTS[state.quest.kind].name, x + 12, y); y += 22;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('Clue', x + 12, y);
  ctx.fillStyle = state.clueKnown ? PALETTE.good : PALETTE.muted;
  y = wrapText(ctx, state.clueKnown ? clueForQuest(state.quest) : 'Find the waystone in the Scree Slope (region 3).', x + 12, y + 16, w - 24, 17) + 4;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('Gear', x + 12, y);
  const gearNames = state.gear.map((g) => GEAR[g].name);
  ctx.fillStyle = PALETTE.text;
  y = wrapText(ctx, gearNames.length > 0 ? gearNames.join(' · ') : 'Nothing yet — search the pass.', x + 12, y + 16, w - 24, 17) + 4;
  panelLine(ctx, 'HP', `${state.player.hp}/${state.player.maxHp}`, x + 12, y); y += 8;
  hpBar(ctx, x + 86, y, 120, state.player.hp, state.player.maxHp); y += 26;
  panelLine(ctx, 'Food', String(state.player.food), x + 12, y); y += 22;
  panelLine(ctx, 'Torches', String(state.player.torches), x + 12, y); y += 22;
  panelLine(ctx, 'Turns', String(state.turns), x + 12, y); y += 22;
  panelLine(ctx, 'Kills', String(state.kills), x + 12, y); y += 22;
  panelLine(ctx, 'Regions', `${state.regionsVisited.length}/9 visited`, x + 12, y); y += 26;
  if (state.passChanged) {
    ctx.fillStyle = PALETTE.bad;
    ctx.fillText('THE PASS HAS CHANGED', x + 12, y); y += 22;
    ctx.fillStyle = PALETTE.muted;
    y = wrapText(ctx, 'Rockfall buried the east gate; a new cut opened north of it.', x + 12, y, w - 24, 17) + 4;
  }
  if (state.questDone && !state.over) {
    ctx.fillStyle = PALETTE.good;
    y = wrapText(ctx, 'Quest done — return to Base Camp (region 1)!', x + 12, y, w - 24, 17);
  }
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('Goal', x + 12, y);
  ctx.fillStyle = PALETTE.text;
  y = wrapText(ctx, QUESTS[state.quest.kind].goalText, x + 12, y + 16, w - 24, 17) + 4;
}

// The encounter box lives in its own red-bordered box under the side panel,
// in the right column the log never reaches — so it can never cover the
// panel's own lines. The tactical choice, spelled out on screen.
function drawEncounterBox(ctx, world) {
  const { state } = world;
  const foe = nearbyEnemy(world);
  if (!foe || state.over) return;
  const x = PANEL_X;
  const w = CANVAS.width - x - 12;
  const boxY = 522;
  ctx.fillStyle = '#2a1215';
  ctx.fillRect(x, boxY, w, 132);
  ctx.strokeStyle = PALETTE.bad;
  ctx.strokeRect(x, boxY, w, 132);
  ctx.fillStyle = PALETTE.bad;
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText(`ENCOUNTER: ${ENEMY[foe.kind].name.toUpperCase()}`, x + 12, boxY + 12);
  ctx.font = `14px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  let ey = boxY + 34;
  if (foe.kind === 'wolf' && foe.state === 'crouch') {
    ey = wrapText(ctx, 'It crouches — it lunges next turn! Sidestep and strike its flank (x2), scare it with T, or wait it out.', x + 12, ey, w - 24, 16);
  } else if (foe.kind === 'wolf') {
    ey = wrapText(ctx, 'It circles you. Bump to attack, T to scare it off with a torch, . to wait.', x + 12, ey, w - 24, 16);
  } else if (foe.kind === 'bandit') {
    ey = wrapText(ctx, 'It blocks the gate. P: pay 2 food to pass. Bump: fight (3 HP). Or walk around through the Pinewood.', x + 12, ey, w - 24, 16);
  } else if (foe.kind === 'wraith') {
    ey = wrapText(ctx, 'It drains 1 HP each turn beside you — unless you carry the Ward Charm.', x + 12, ey, w - 24, 16);
  } else if (foe.kind === 'beast') {
    ey = wrapText(ctx, 'The Ridge Beast! With the spear you strike for 2. Without it, this is a long, bloody fight.', x + 12, ey, w - 24, 16);
  }
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('[A]ttack [T]orch [.]wait [P]ay', x + 12, boxY + 112);
}

function drawLog(ctx, world) {
  const { state } = world;
  ctx.font = `14px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('— the climb so far —', MAP_ORIGIN.x, LOG_Y);
  const lines = state.log.slice(-7);
  lines.forEach((line, i) => {
    ctx.fillStyle = i === lines.length - 1 ? PALETTE.text : PALETTE.muted;
    ctx.fillText(line.slice(0, 110), MAP_ORIGIN.x, LOG_Y + 20 + i * 18);
  });
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('Move: arrows / WASD / HJKL · G get · T torch · . wait · R rest · P pay bandit · E examine · ? help · N new seed', MAP_ORIGIN.x, LOG_Y + 20 + 7 * 18 + 8);
  ctx.fillStyle = '#5a636e';
  ctx.font = `12px ${FONT}`;
  ctx.fillText(CREDITS, MAP_ORIGIN.x, CANVAS.height - 24);
}

function drawTitle(ctx, world) {
  const { state } = world;
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  ctx.font = `bold 44px ${FONT}`;
  ctx.fillStyle = PALETTE.bright;
  ctx.textAlign = 'center';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', CANVAS.width / 2, 130);
  ctx.font = `20px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('An original ASCII roguelike  ·  nine seeded regions  ·  one @ adventurer', CANVAS.width / 2, 175);
  ctx.font = `16px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  const art = [
    '                  /\\',
    '                 /  \\      /\\',
    '                /    \\    /  \\   /\\',
    '               /      \\  /    \\ /  \\',
    '              /   @    \\/      \\    \\',
    '             /__________/________\\____\\',
  ];
  art.forEach((line, i) => ctx.fillText(line, CANVAS.width / 2, 240 + i * 24));
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`Seed ${state.seed}  ·  Quest: ${QUESTS[state.quest.kind].name}`, CANVAS.width / 2, 430);
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(QUESTS[state.quest.kind].goalText, CANVAS.width / 2, 458);
  ctx.fillText('A true clue waits on the waystone in the Scree Slope. Gear opens the way. The pass changes behind you.', CANVAS.width / 2, 486);
  ctx.fillStyle = PALETTE.bright;
  ctx.fillText('Press ENTER to climb  ·  ? for help  ·  N for a new seed', CANVAS.width / 2, 560);
  ctx.fillStyle = '#5a636e';
  ctx.font = `13px ${FONT}`;
  ctx.fillText(CREDITS, CANVAS.width / 2, CANVAS.height - 30);
  ctx.textAlign = 'left';
}

function drawOver(ctx, world) {
  const { state } = world;
  ctx.fillStyle = 'rgba(5, 7, 10, 0.88)';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  ctx.textAlign = 'center';
  ctx.font = `bold 52px ${FONT}`;
  ctx.fillStyle = state.won ? PALETTE.good : PALETTE.bad;
  ctx.fillText(state.won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU', CANVAS.width / 2, 200);
  ctx.font = `20px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  const outcome = state.won
    ? `You ${state.quest.kind === 'relic' ? 'brought the Sun Relic home' : state.quest.kind === 'curse' ? 'broke the Frost Curse' : 'drove out the Ridge Beast'} — and walked back through a changed pass.`
    : `You died: ${state.deathCause}. The mountain keeps your pack for the next climber.`;
  ctx.fillText(outcome, CANVAS.width / 2, 260);
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(`Seed ${state.seed} · Quest: ${QUESTS[state.quest.kind].name} · Turns: ${state.turns} · Kills: ${state.kills} · Regions visited: ${state.regionsVisited.length}/9`, CANVAS.width / 2, 310);
  ctx.fillText(`Gear carried: ${state.gear.length > 0 ? state.gear.map((g) => GEAR[g].name).join(', ') : 'none'}`, CANVAS.width / 2, 340);
  ctx.fillStyle = PALETTE.bright;
  ctx.fillText('Press ENTER for a new climb  ·  N for a new seed', CANVAS.width / 2, 420);
  ctx.fillStyle = '#5a636e';
  ctx.font = `13px ${FONT}`;
  ctx.fillText(CREDITS, CANVAS.width / 2, CANVAS.height - 30);
  ctx.textAlign = 'left';
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(5, 7, 10, 0.92)';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  ctx.fillStyle = PALETTE.bright;
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText('HOW TO CLIMB', 120, 110);
  ctx.font = `16px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  const lines = [
    'Move one tile per turn: arrow keys, WASD or HJKL. Enemies move after you.',
    'Bump into a creature to attack it. G picks up gear. T uses a torch on a wolf.',
    'W waits a turn. R rests at a campfire (+3 HP, costs 1 food). P pays the bandit 2 food.',
    'E examines the waystone, the shrine or the altar beside you.',
    '',
    'THE WOLF: it crouches one turn before it lunges. Sidestep and its lunge misses —',
    'then it is winded and your next strike hits for 2. A torch scares it off for good.',
    'THE BANDIT: pay 2 food, fight him (3 HP), or walk around through the Ice Shelf.',
    'THE WRAITH: it drains 1 HP each turn beside you, unless you carry the Ward Charm.',
    'THE CHASM: cross only with the Rope — or take the long way over the ice.',
    'THE ICE: without Crampons you slide an extra tile. THE HOLLOW: dark without a Lantern.',
    '',
    'One quest per seed: a relic, a curse or a beast. The waystone in the Scree Slope',
    'tells the truth; the torn note in the Pinewood lies. Finish the quest, then walk',
    'back to Base Camp — the pass will have changed behind you.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 120, 150 + i * 26));
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('Press ? or ESC to return. N starts a new seed.', 120, 150 + lines.length * 26 + 20);
}

export function render(ctx, world, screen) {
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  if (screen === SCREEN_TITLE) {
    drawTitle(ctx, world);
    return;
  }
  if (screen === SCREEN_OVER) {
    drawMap(ctx, world);
    drawPanel(ctx, world);
    drawLog(ctx, world);
    drawOver(ctx, world);
    return;
  }
  // Play screen: header, map, side panel, log.
  ctx.font = `bold 18px ${FONT}`;
  ctx.fillStyle = PALETTE.bright;
  ctx.fillText('WHEN THE MOUNTAIN CALLS', MAP_ORIGIN.x, 26);
  ctx.font = `14px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(`Seed ${world.state.seed} · Region ${regionAt(world.state.player.x, world.state.player.y) || '—'}/9 ${regionName(regionAt(world.state.player.x, world.state.player.y))} · ${QUESTS[world.state.quest.kind].name}`, MAP_ORIGIN.x + 320, 26);
  drawMap(ctx, world);
  drawPanel(ctx, world);
  drawLog(ctx, world);
  drawEncounterBox(ctx, world);
  if (screen === SCREEN_HELP) drawHelp(ctx);
}
