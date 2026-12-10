// Keyboard and pointer input for a turn-based game: every key press is one
// action, taken exactly once, so a press between two frames is never lost
// and never counted twice. Clicking a tile steps toward it (or attacks what
// stands on it); clicking the panel does nothing — the keyboard is the game.
export const ACTION_MOVE = 'move';
export const ACTION_GET = 'get';
export const ACTION_TORCH = 'torch';
export const ACTION_WAIT = 'wait';
export const ACTION_REST = 'rest';
export const ACTION_PAY = 'pay';
export const ACTION_EXAMINE = 'examine';
export const ACTION_HELP = 'help';
export const ACTION_CONFIRM = 'confirm';
export const ACTION_NEW_SEED = 'newseed';

const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1], KeyK: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], KeyJ: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], KeyH: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0], KeyL: [1, 0],
};
// No diagonal keys: E stays free for Examine, and Q/Z/C are unbound.

export function createInput(canvas) {
  const queue = [];
  let click = null;

  function onKey(event) {
    if (event.repeat) return;
    const code = event.code;
    if (MOVES[code]) {
      event.preventDefault();
      queue.push({ type: ACTION_MOVE, dx: MOVES[code][0], dy: MOVES[code][1] });
      return;
    }
    const once = {
      KeyG: ACTION_GET, KeyT: ACTION_TORCH,
      KeyR: ACTION_REST, KeyP: ACTION_PAY, KeyE: ACTION_EXAMINE,
      KeyN: ACTION_NEW_SEED, Enter: ACTION_CONFIRM, Space: ACTION_CONFIRM,
    };
    // W is "up" (WASD), never "wait": wait is the period key, below.
    if (code === 'Period') { queue.push({ type: ACTION_WAIT }); return; }
    if (code === 'Slash' && event.shiftKey) { queue.push({ type: ACTION_HELP }); return; }
    if (code === 'Escape') { queue.push({ type: ACTION_HELP }); return; }
    if (once[code]) queue.push({ type: once[code] });
  }

  function onClick(event) {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  window.addEventListener('keydown', onKey);
  canvas.addEventListener('click', onClick);

  return {
    take() { return queue.splice(0, queue.length); },
    takeClick() { const c = click; click = null; return c; },
  };
}
