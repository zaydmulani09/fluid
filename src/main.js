import { createDoubleFBO, blit } from './webgl.js';
import { initQuad, drawQuad } from './quad.js';
import { initPrograms, programs } from './programs.js';
import { SIM_RESOLUTION, DYE_RESOLUTION, advect, computeCurl, applyVorticity, computeDivergence, solvePressure, subtractGradient, splatVelocity, splatDye } from './solver.js';
import { initInput, getPointer, clearDelta, getRightClick, clearRightClick, getShouldClearObstacles, clearShouldClearObstacles, initRightClick, hsvToRgb } from './input.js';
import { initObstacles, addObstacle, clearObstacles, getObstacleFBO } from './obstacles.js';
import { initOverlay, getOverlayMode, getModeName, getHudVisible } from './overlay.js';
import { initUI, getParams } from './ui.js';
import { initBloom, applyBloom } from './bloom.js';

// --- Canvas + WebGL2 init ---

export const canvas = document.getElementById('canvas');

let hudCanvas = null;

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = window.innerWidth + 'px';
  canvas.style.height = window.innerHeight + 'px';
  if (hudCanvas) {
    hudCanvas.width = canvas.width;
    hudCanvas.height = canvas.height;
    hudCanvas.style.width = canvas.style.width;
    hudCanvas.style.height = canvas.style.height;
  }
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

export const gl = canvas.getContext('webgl2', {
  antialias: false,
  alpha: false,
  depth: false,
  stencil: false,
});

if (!gl) {
  const msg = document.createElement('div');
  msg.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);color:#ff4444;font:16px monospace;text-align:center;';
  msg.textContent = 'WebGL2 is not supported in this browser.';
  document.body.appendChild(msg);
  throw new Error('WebGL2 not available');
}

const ext = gl.getExtension('EXT_color_buffer_float');
if (!ext) {
  const msg = document.createElement('div');
  msg.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);color:#ff4444;font:16px monospace;text-align:center;';
  msg.textContent = 'EXT_color_buffer_float is not supported. Float textures required.';
  document.body.appendChild(msg);
  throw new Error('EXT_color_buffer_float not available');
}

const linearExt = gl.getExtension('OES_texture_float_linear');
const dyeFilter = linearExt ? gl.LINEAR : gl.NEAREST;

// --- FBO refs (assigned in startup block below) ---
export let velocityFBO, pressureFBO, divergenceFBO, curlFBO, dyeFBO;

try {
  // --- Quad + programs + input ---
  initQuad(gl);
  initPrograms(gl);
  initInput(canvas);
  initRightClick(canvas);
  initOverlay();
  initUI();

  // HUD canvas — 2D overlay for mode name and keyboard hints
  hudCanvas = document.createElement('canvas');
  hudCanvas.id = 'hud';
  hudCanvas.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;';
  hudCanvas.width = canvas.width;
  hudCanvas.height = canvas.height;
  document.body.appendChild(hudCanvas);
  const hudCtx = hudCanvas.getContext('2d');

  // --- FBO allocation ---
  function tryCreateDoubleFBO(width, height, internalFormat, format, type, label, filter = null) {
    try {
      return createDoubleFBO(gl, width, height, internalFormat, format, type, filter);
    } catch (e) {
      const msg = document.createElement('div');
      msg.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);color:#ff4444;font:16px monospace;text-align:center;';
      msg.textContent = `Failed to create ${label} FBO: ${e.message}`;
      document.body.appendChild(msg);
      throw e;
    }
  }

  velocityFBO   = tryCreateDoubleFBO(SIM_RESOLUTION, SIM_RESOLUTION, gl.RG32F,   gl.RG,   gl.FLOAT,          'velocity');
  pressureFBO   = tryCreateDoubleFBO(SIM_RESOLUTION, SIM_RESOLUTION, gl.R32F,    gl.RED,  gl.FLOAT,          'pressure');
  divergenceFBO = tryCreateDoubleFBO(SIM_RESOLUTION, SIM_RESOLUTION, gl.R32F,    gl.RED,  gl.FLOAT,          'divergence');
  curlFBO       = tryCreateDoubleFBO(SIM_RESOLUTION, SIM_RESOLUTION, gl.R32F,    gl.RED,  gl.FLOAT,          'curl');
  dyeFBO        = tryCreateDoubleFBO(DYE_RESOLUTION, DYE_RESOLUTION, gl.RGBA32F, gl.RGBA, gl.FLOAT,          'dye', dyeFilter);
  const outputFBO = tryCreateDoubleFBO(DYE_RESOLUTION, DYE_RESOLUTION, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE,  'output', gl.LINEAR);

  // --- Bloom ---
  initBloom(gl, SIM_RESOLUTION);

  // --- Obstacles ---
  initObstacles(gl, SIM_RESOLUTION);
  const aspect = canvas.width / canvas.height;
  const dq = drawQuad.bind(null, gl);
  addObstacle(gl, programs, blit, dq, 0.35, 0.5, 0.04, aspect);

  // R key — reset simulation: clear all FBOs to zero, re-add default cylinder
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'r' && e.key !== 'R') return;
    gl.clearColor(0, 0, 0, 0);
    for (const fbo of [velocityFBO, pressureFBO, divergenceFBO, curlFBO, dyeFBO, outputFBO]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.read.fbo);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.write.fbo);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    clearObstacles(gl);
    const resetAspect = canvas.width / canvas.height;
    addObstacle(gl, programs, blit, dq, 0.35, 0.5, 0.04, resetAspect);
  });

  // --- Render loop ---
  let lastTime = performance.now();
  let frameCount = 0;
  let smoothDt = 0.016;
  const fpsSamples = new Float32Array(60);
  let fpsSampleIdx = 0;
  let fpsSamplesFilled = 0;

  function loop() {
    const now = performance.now();
    const rawDt = Math.min((now - lastTime) / 1000, 0.05);
    smoothDt = smoothDt * 0.9 + rawDt * 0.1;
    const dt = smoothDt;
    lastTime = now;

    fpsSamples[fpsSampleIdx] = rawDt;
    fpsSampleIdx = (fpsSampleIdx + 1) % 60;
    if (fpsSamplesFilled < 60) fpsSamplesFilled++;
    let avgDt = 0;
    for (let i = 0; i < fpsSamplesFilled; i++) avgDt += fpsSamples[i];
    avgDt /= fpsSamplesFilled;
    const fps = Math.round(1 / avgDt);

    const params = getParams();
    const effectiveDt = dt * params.simSpeed;
    const loopAspect = canvas.width / canvas.height;

    // Right-click: place obstacle
    const rc = getRightClick();
    if (rc.fired) {
      addObstacle(gl, programs, blit, dq, rc.x, rc.y, 0.035, loopAspect);
      clearRightClick();
    }

    // Double-right-click / middle-click: clear obstacles
    if (getShouldClearObstacles()) {
      clearObstacles(gl);
      clearShouldClearObstacles();
    }

    frameCount++;

    // Background rightward flow — velocity every frame, dye every 6 frames
    const bgYs = [0.15, 0.3, 0.5, 0.7, 0.85];
    for (const y of bgYs) {
      splatVelocity(gl, programs, blit, dq, velocityFBO, 0.05, y, 0.003, 0.0, loopAspect, params.splatRadius);
    }
    if (frameCount % 6 === 0) {
      for (const y of bgYs) {
        const hue = (frameCount * 0.5 + y * 360) % 360;
        const [r, g, b] = hsvToRgb(hue, 1.0, 1.0);
        splatDye(gl, programs, blit, dq, dyeFBO, 0.05, y, r, g, b, loopAspect, 1.5, params.splatRadius);
      }
    }

    // Left-drag input
    const ptr = getPointer();
    if (ptr.isDown && (Math.abs(ptr.dx) > 0 || Math.abs(ptr.dy) > 0)) {
      splatVelocity(gl, programs, blit, dq, velocityFBO, ptr.x, ptr.y, ptr.dx, ptr.dy, loopAspect, params.splatRadius);
      splatDye(gl, programs, blit, dq, dyeFBO, ptr.x, ptr.y, ptr.color[0], ptr.color[1], ptr.color[2], loopAspect, 3.0, params.splatRadius);
    }
    clearDelta();

    // Solver
    advect(gl, programs, blit, dq, velocityFBO, velocityFBO, velocityFBO, effectiveDt, params.velocityDissipation, true);
    advect(gl, programs, blit, dq, velocityFBO, dyeFBO,      dyeFBO,      effectiveDt, params.dyeDissipation,      false);
    computeCurl(gl, programs, blit, dq, velocityFBO, curlFBO);
    applyVorticity(gl, programs, blit, dq, velocityFBO, curlFBO, params.vorticity, effectiveDt);
    computeDivergence(gl, programs, blit, dq, velocityFBO, divergenceFBO);
    solvePressure(gl, programs, blit, dq, divergenceFBO, pressureFBO, params.pressureIterations);
    subtractGradient(gl, programs, blit, dq, velocityFBO, pressureFBO, getObstacleFBO());

    // Bloom (mode 0 only) — writes bloom+tonemap result into outputFBO
    const overlayMode = getOverlayMode();
    if (overlayMode === 0) {
      applyBloom(gl, programs, blit, dq, dyeFBO, outputFBO, params.bloomIntensity, params.brightness);
    }

    // Overlay blit — mode 0 reads pre-processed outputFBO; modes 1–4 read raw dyeFBO
    const { overlay } = programs;
    const dyeTex        = overlayMode === 0 ? outputFBO.read.texture : dyeFBO.read.texture;
    const dispBrightness = overlayMode === 0 ? 1.0 : params.brightness;
    blit(gl, null, overlay.program, () => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, dyeTex);
      gl.uniform1i(overlay.uniforms.uDye, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, velocityFBO.read.texture);
      gl.uniform1i(overlay.uniforms.uVelocity, 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, pressureFBO.read.texture);
      gl.uniform1i(overlay.uniforms.uPressure, 2);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, curlFBO.read.texture);
      gl.uniform1i(overlay.uniforms.uCurl, 3);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, getObstacleFBO().texture);
      gl.uniform1i(overlay.uniforms.uObstacle, 4);
      gl.uniform1i(overlay.uniforms.uMode, overlayMode);
      gl.uniform1f(overlay.uniforms.uBrightness, dispBrightness);
      gl.uniform2f(overlay.uniforms.uTexelSize, 1 / SIM_RESOLUTION, 1 / SIM_RESOLUTION);
    }, dq);

    // HUD — mode name + key hints + live indicator
    hudCtx.clearRect(0, 0, hudCanvas.width, hudCanvas.height);
    const h = hudCanvas.height;
    const w = hudCanvas.width;
    if (getHudVisible()) {
      hudCtx.font = '14px monospace';
      hudCtx.fillStyle = 'rgba(255,255,255,0.9)';
      hudCtx.fillText(getModeName(), 12, h - 32);
      hudCtx.font = '11px monospace';
      hudCtx.fillStyle = 'rgba(180,180,180,0.7)';
      hudCtx.fillText('[0] Dye  [1] Velocity  [2] Pressure  [3] Vorticity  [4] Obstacles  [H] Toggle UI  [R] Reset', 12, h - 14);
    }
    const fpsColor = fps >= 45 ? '#00ff44' : fps >= 30 ? '#ffcc00' : '#ff4444';
    const liveText = `⬤ LIVE ${fps}fps`;
    hudCtx.font = '12px monospace';
    hudCtx.fillStyle = fpsColor;
    hudCtx.fillText(liveText, w - hudCtx.measureText(liveText).width - 12, 20);

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
} catch (err) {
  const div = document.createElement('div');
  div.style.cssText = 'position:fixed;top:0;left:0;color:red;background:#000;padding:16px;font:14px monospace;z-index:9999;white-space:pre';
  div.textContent = 'STARTUP ERROR:\n' + err.message + '\n' + err.stack;
  document.body.appendChild(div);
}
