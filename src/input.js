export function hsvToRgb(h, s, v) {
  h = h / 360;
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0: return [v, t, p];
    case 1: return [q, v, p];
    case 2: return [p, v, t];
    case 3: return [p, q, v];
    case 4: return [t, p, v];
    case 5: return [v, p, q];
  }
}

let mouseHue = 0;

const pointer = {
  isDown: false,
  x: 0, y: 0,
  dx: 0, dy: 0,
  prevX: 0, prevY: 0,
  color: [1, 0, 0],
};

function toUV(px, py, canvas) {
  const rect = canvas.getBoundingClientRect();
  return [
    (px - rect.left) / rect.width,
    1.0 - (py - rect.top) / rect.height,
  ];
}

export function initInput(canvas) {
  canvas.addEventListener('mousedown', e => {
    pointer.isDown = true;
    pointer.color = hsvToRgb(mouseHue, 0.9, 1.0);
    mouseHue = (mouseHue + 25) % 360;
    const [x, y] = toUV(e.clientX, e.clientY, canvas);
    pointer.x = x; pointer.y = y;
    pointer.prevX = x; pointer.prevY = y;
    pointer.dx = 0; pointer.dy = 0;
  });

  canvas.addEventListener('mousemove', e => {
    const [x, y] = toUV(e.clientX, e.clientY, canvas);
    pointer.dx = x - pointer.prevX;
    pointer.dy = y - pointer.prevY;
    pointer.prevX = pointer.x;
    pointer.prevY = pointer.y;
    pointer.x = x;
    pointer.y = y;
  });

  window.addEventListener('mouseup', () => {
    pointer.isDown = false;
  });

  canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    pointer.isDown = true;
    pointer.color = hsvToRgb(mouseHue, 0.9, 1.0);
    mouseHue = (mouseHue + 25) % 360;
    const t = e.touches[0];
    const [x, y] = toUV(t.clientX, t.clientY, canvas);
    pointer.x = x; pointer.y = y;
    pointer.prevX = x; pointer.prevY = y;
    pointer.dx = 0; pointer.dy = 0;
  }, { passive: false });

  canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    const t = e.touches[0];
    const [x, y] = toUV(t.clientX, t.clientY, canvas);
    pointer.dx = x - pointer.prevX;
    pointer.dy = y - pointer.prevY;
    pointer.prevX = pointer.x;
    pointer.prevY = pointer.y;
    pointer.x = x;
    pointer.y = y;
  }, { passive: false });

  window.addEventListener('touchend', () => {
    pointer.isDown = false;
  });
}

const rightClickState = { fired: false, x: 0, y: 0 };
let shouldClearObstacles = false;
let lastRightClickTime = 0;

export function initRightClick(canvas) {
  canvas.addEventListener('contextmenu', e => {
    e.preventDefault();
    const now = Date.now();
    const [x, y] = toUV(e.clientX, e.clientY, canvas);
    if (now - lastRightClickTime < 400) {
      shouldClearObstacles = true;
      rightClickState.fired = false;
    } else {
      rightClickState.fired = true;
      rightClickState.x = x;
      rightClickState.y = y;
    }
    lastRightClickTime = now;
  });

  canvas.addEventListener('auxclick', e => {
    if (e.button === 1) {
      e.preventDefault();
      shouldClearObstacles = true;
    }
  });
}

export function getPointer() {
  return pointer;
}

export function clearDelta() {
  pointer.dx = 0;
  pointer.dy = 0;
}

export function getRightClick() { return rightClickState; }
export function clearRightClick() { rightClickState.fired = false; }
export function getShouldClearObstacles() { return shouldClearObstacles; }
export function clearShouldClearObstacles() { shouldClearObstacles = false; }
