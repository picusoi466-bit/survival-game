// Keyboard + mouse input. Keys are read as a held set; clicks and presses are
// consumed once through takeActions so a single tap never fires twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_INTERACT = 4;
export const ACTION_ATTACK = 8;
export const ACTION_EAT = 16;
export const ACTION_BANDAGE = 32;
export const ACTION_STOKE = 64;
export const ACTION_CRAFT_MENU = 128;

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  Space: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyE: ACTION_INTERACT,
  KeyQ: ACTION_EAT,
  KeyH: ACTION_BANDAGE,
  KeyF: ACTION_STOKE,
  KeyC: ACTION_CRAFT_MENU,
};

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  let mouse = { x: 0, y: 0, down: false, clicked: false };
  let craftKey = 0;

  function codeOf(event) {
    return event.code ?? '';
  }

  window.addEventListener('keydown', (event) => {
    const code = codeOf(event);
    if (code === 'Space' || code.startsWith('Arrow')) event.preventDefault();
    if (!event.repeat) {
      held.add(code);
      if (KEY_ACTIONS[code] !== undefined) queued |= KEY_ACTIONS[code];
      if (code.startsWith('Digit')) {
        const n = Number.parseInt(code.slice(5), 10);
        if (n >= 1 && n <= 6) craftKey = n;
      }
    }
  });
  window.addEventListener('keyup', (event) => held.delete(codeOf(event)));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) {
      mouse.down = true;
      mouse.clicked = true;
      queued |= ACTION_ATTACK;
    }
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });

  function axis(neg, pos) {
    return (held.has(pos) ? 1 : 0) - (held.has(neg) ? 1 : 0);
  }

  return {
    direction() {
      const x = axis('KeyA', 'KeyD') + axis('ArrowLeft', 'ArrowRight');
      const y = axis('KeyW', 'KeyS') + axis('ArrowUp', 'ArrowDown');
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    takeActions() {
      const actions = queued;
      queued = 0;
      const craft = craftKey;
      craftKey = 0;
      const click = mouse.clicked;
      mouse.clicked = false;
      return { actions, craft, click, mouse: { x: mouse.x, y: mouse.y } };
    },
    mousePos() {
      return { x: mouse.x, y: mouse.y };
    },
  };
}
