let currentMode = 0;
let hudVisible   = true;
const MODE_NAMES = ['Dye', 'Velocity', 'Pressure', 'Vorticity', 'Obstacles'];

export function initOverlay() {
  window.addEventListener('keydown', e => {
    const n = parseInt(e.key);
    if (!isNaN(n) && n >= 0 && n <= 4) currentMode = n;
    if (e.key === 'h' || e.key === 'H') hudVisible = !hudVisible;
  });
}

export function getOverlayMode() { return currentMode; }
export function getModeName()    { return MODE_NAMES[currentMode]; }
export function getHudVisible()  { return hudVisible; }
