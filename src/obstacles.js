import { createFBO } from './webgl.js';

let obstacleFBO = null;
let obstacleList = [];

export function initObstacles(gl, simResolution) {
  obstacleFBO = createFBO(gl, 512, 512, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, obstacleFBO.fbo);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  obstacleList = [];
}

export function addObstacle(gl, programs, blitFn, drawQuadFn, x, y, radius, aspectRatio) {
  obstacleList.push({ x, y, radius });
  const { obstacle } = programs;
  blitFn(gl, obstacleFBO, obstacle.program, () => {
    gl.uniform2f(obstacle.uniforms.uTexelSize, 1 / obstacleFBO.width, 1 / obstacleFBO.height);
    gl.uniform2f(obstacle.uniforms.uCenter, x, y);
    gl.uniform1f(obstacle.uniforms.uRadius, radius);
    gl.uniform1f(obstacle.uniforms.uAspectRatio, aspectRatio);
  }, drawQuadFn);
}

export function clearObstacles(gl) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, obstacleFBO.fbo);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  obstacleList = [];
}

export function getObstacleFBO() {
  return obstacleFBO;
}

export function getObstacleList() {
  return obstacleList;
}
