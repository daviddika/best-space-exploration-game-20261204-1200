// Keyboard + mouse input. Thrust on WASD/arrows, aim follows the mouse, hold the
// mouse button (or Space) to fire the mining laser / blaster. E docks and warps,
// P pauses, Enter confirms. Actions are edge-triggered and consumed once.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_INTERACT = 4;
export const ACTION_SCAN = 8;

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    firing: false,
  };
  let actions = 0;

  function keyName(event) {
    const k = event.key.toLowerCase();
    return k === ' ' ? 'space' : k;
  }

  window.addEventListener('keydown', (event) => {
    const k = keyName(event);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'space'].includes(k)) event.preventDefault();
    if (!event.repeat) {
      if (k === 'enter' || k === 'space') actions |= ACTION_CONFIRM;
      if (k === 'p' || k === 'escape') actions |= ACTION_PAUSE;
      if (k === 'e') actions |= ACTION_INTERACT;
      if (k === 'q') actions |= ACTION_SCAN;
    }
    keys.add(k);
  });
  window.addEventListener('keyup', (event) => keys.delete(keyName(event)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    state.mouseX = event.clientX - rect.left;
    state.mouseY = event.clientY - rect.top;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) state.mouseDown = true;
  });
  window.addEventListener('mouseup', () => { state.mouseDown = false; });

  return {
    // Thrust direction as a unit-ish vector from the held keys.
    thrust() {
      let x = 0;
      let y = 0;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (x !== 0 && y !== 0) {
        const len = Math.hypot(x, y);
        x /= len;
        y /= len;
      }
      return { x, y };
    },
    isFiring() {
      return state.mouseDown || keys.has('space');
    },
    mouse() {
      return { x: state.mouseX, y: state.mouseY };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
