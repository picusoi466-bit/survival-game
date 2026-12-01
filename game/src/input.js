// Emberfall Vale — input: keyboard and mouse.
// One clear job: turn browser events into a small, plain state object the
// game loop reads (move vector, gather held, clicks, pressed-once keys).
// No game logic here.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    // Pressed-once keys, consumed by the game loop each frame.
    pressed: new Set(),
    mouse: { x: 0, y: 0, down: false, clicked: false, worldX: 0, worldY: 0 },
    gatherHeld: false,
  };

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
  };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    const mapped = KEYMAP[e.code];
    if (mapped) input.keys.add(mapped);
    if (e.code === 'KeyE') input.gatherHeld = true;
    if (!e.repeat) input.pressed.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    const mapped = KEYMAP[e.code];
    if (mapped) input.keys.delete(mapped);
    if (e.code === 'KeyE') input.gatherHeld = false;
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.gatherHeld = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = e.clientX - r.left;
    input.mouse.y = e.clientY - r.top;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    input.mouse.down = true;
    input.mouse.clicked = true;
    const r = canvas.getBoundingClientRect();
    input.mouse.x = e.clientX - r.left;
    input.mouse.y = e.clientY - r.top;
  });
  window.addEventListener('mouseup', () => {
    input.mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return input;
}

// Movement vector from the held keys, normalised.
export function moveVector(input) {
  let x = 0;
  let y = 0;
  if (input.keys.has('left')) x -= 1;
  if (input.keys.has('right')) x += 1;
  if (input.keys.has('up')) y -= 1;
  if (input.keys.has('down')) y += 1;
  const len = Math.hypot(x, y);
  if (len > 0) {
    x /= len;
    y /= len;
  }
  return { x, y };
}

// True once when the key was pressed since the last frame; consumes it.
export function wasPressed(input, code) {
  if (input.pressed.has(code)) {
    input.pressed.delete(code);
    return true;
  }
  return false;
}

export function endFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
}
