export const SIM_RESOLUTION = 256;
export const VORTICITY_CONFINEMENT = 30.0;
export const DYE_RESOLUTION = 1024;
export const SPLAT_FORCE    = 6000;
export const SPLAT_RADIUS   = 0.0025;

export function advect(gl, programs, blitFn, drawQuadFn, velocityFBO, sourceFBO, targetFBO, dt, dissipation, isVelocity) {
  const { advection } = programs;
  blitFn(gl, targetFBO.write, advection.program, () => {
    gl.uniform2f(advection.uniforms.uTexelSize,    1 / SIM_RESOLUTION, 1 / SIM_RESOLUTION);
    gl.uniform2f(advection.uniforms.uDyeTexelSize, 1 / DYE_RESOLUTION, 1 / DYE_RESOLUTION);
    gl.uniform1f(advection.uniforms.uDt,           dt);
    gl.uniform1f(advection.uniforms.uDissipation,  dissipation);
    gl.uniform1i(advection.uniforms.uIsDye,        isVelocity ? 0 : 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, velocityFBO.read.texture);
    gl.uniform1i(advection.uniforms.uVelocity, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, sourceFBO.read.texture);
    gl.uniform1i(advection.uniforms.uSource, 1);
  }, drawQuadFn);
  targetFBO.swap();
}

export function computeCurl(gl, programs, blitFn, drawQuadFn, velocityFBO, curlFBO) {
  const { curl } = programs;
  blitFn(gl, curlFBO.write, curl.program, () => {
    gl.uniform2f(curl.uniforms.uTexelSize, 1 / SIM_RESOLUTION, 1 / SIM_RESOLUTION);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, velocityFBO.read.texture);
    gl.uniform1i(curl.uniforms.uVelocity, 0);
  }, drawQuadFn);
  curlFBO.swap();
}

export function applyVorticity(gl, programs, blitFn, drawQuadFn, velocityFBO, curlFBO, confinement, dt) {
  const { vorticity } = programs;
  blitFn(gl, velocityFBO.write, vorticity.program, () => {
    gl.uniform2f(vorticity.uniforms.uTexelSize, 1 / SIM_RESOLUTION, 1 / SIM_RESOLUTION);
    gl.uniform1f(vorticity.uniforms.uConfinement, confinement);
    gl.uniform1f(vorticity.uniforms.uDt, dt);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, velocityFBO.read.texture);
    gl.uniform1i(vorticity.uniforms.uVelocity, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, curlFBO.read.texture);
    gl.uniform1i(vorticity.uniforms.uCurl, 1);
  }, drawQuadFn);
  velocityFBO.swap();
}

export function computeDivergence(gl, programs, blitFn, drawQuadFn, velocityFBO, divergenceFBO) {
  const { divergence } = programs;
  blitFn(gl, divergenceFBO.write, divergence.program, () => {
    gl.uniform2f(divergence.uniforms.uTexelSize, 1 / SIM_RESOLUTION, 1 / SIM_RESOLUTION);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, velocityFBO.read.texture);
    gl.uniform1i(divergence.uniforms.uVelocity, 0);
  }, drawQuadFn);
  divergenceFBO.swap();
}

// Each iteration is one ping-pong blit at SIM_RESOLUTION×SIM_RESOLUTION.
// 30 iterations = 30 draw calls per frame just for pressure.
// This will be exposed as a tunable slider in P14 (range: 10–50).
// Fewer iterations = faster but less accurate incompressibility enforcement.
export const PRESSURE_ITERATIONS = 30;

export function solvePressure(gl, programs, blitFn, drawQuadFn, divergenceFBO, pressureFBO, iterations) {
  // Clear both FBOs before each solve — prevents previous-frame pressure from polluting convergence
  gl.clearColor(0, 0, 0, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, pressureFBO.write.fbo);
  gl.clear(gl.COLOR_BUFFER_BIT);
  pressureFBO.swap();
  gl.bindFramebuffer(gl.FRAMEBUFFER, pressureFBO.write.fbo);
  gl.clear(gl.COLOR_BUFFER_BIT);
  pressureFBO.swap();

  const { pressure } = programs;
  for (let i = 0; i < iterations; i++) {
    blitFn(gl, pressureFBO.write, pressure.program, () => {
      gl.uniform2f(pressure.uniforms.uTexelSize, 1 / SIM_RESOLUTION, 1 / SIM_RESOLUTION);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, pressureFBO.read.texture);
      gl.uniform1i(pressure.uniforms.uPressure, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, divergenceFBO.read.texture);
      gl.uniform1i(pressure.uniforms.uDivergence, 1);
    }, drawQuadFn);
    pressureFBO.swap();
  }
}

export function subtractGradient(gl, programs, blitFn, drawQuadFn, velocityFBO, pressureFBO, obstacleFBO = null) {
  const { gradient } = programs;
  blitFn(gl, velocityFBO.write, gradient.program, () => {
    gl.uniform2f(gradient.uniforms.uTexelSize, 1 / SIM_RESOLUTION, 1 / SIM_RESOLUTION);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, pressureFBO.read.texture);
    gl.uniform1i(gradient.uniforms.uPressure, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, velocityFBO.read.texture);
    gl.uniform1i(gradient.uniforms.uVelocity, 1);
  }, drawQuadFn);
  velocityFBO.swap();

  if (obstacleFBO !== null) {
    const { applyMask } = programs;
    blitFn(gl, velocityFBO.write, applyMask.program, () => {
      gl.uniform2f(applyMask.uniforms.uTexelSize, 1 / SIM_RESOLUTION, 1 / SIM_RESOLUTION);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, velocityFBO.read.texture);
      gl.uniform1i(applyMask.uniforms.uVelocity, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, obstacleFBO.texture);
      gl.uniform1i(applyMask.uniforms.uObstacle, 1);
    }, drawQuadFn);
    velocityFBO.swap();
  }
}

function splatImpl(gl, programs, blitFn, drawQuadFn, fbo, x, y, color, radius, aspectRatio) {
  const { splat } = programs;
  blitFn(gl, fbo.write, splat.program, () => {
    gl.uniform2f(splat.uniforms.uTexelSize, 1 / fbo.read.width, 1 / fbo.read.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fbo.read.texture);
    gl.uniform1i(splat.uniforms.uTarget, 0);
    gl.uniform2f(splat.uniforms.uPoint, x, y);
    gl.uniform3f(splat.uniforms.uColor, color[0], color[1], color[2]);
    gl.uniform1f(splat.uniforms.uRadius, radius);
    gl.uniform1f(splat.uniforms.uAspectRatio, aspectRatio);
  }, drawQuadFn);
  fbo.swap();
}

export function splatVelocity(gl, programs, blitFn, drawQuadFn, velocityFBO, x, y, dx, dy, aspectRatio, radius = SPLAT_RADIUS) {
  splatImpl(gl, programs, blitFn, drawQuadFn, velocityFBO, x, y,
    [dx * SPLAT_FORCE, dy * SPLAT_FORCE, 0],
    radius, aspectRatio);
}

export function splatDye(gl, programs, blitFn, drawQuadFn, dyeFBO, x, y, r, g, b, aspectRatio, radiusMultiplier = 3.0, radius = SPLAT_RADIUS) {
  splatImpl(gl, programs, blitFn, drawQuadFn, dyeFBO, x, y,
    [r, g, b],
    radius * radiusMultiplier, aspectRatio);
}
