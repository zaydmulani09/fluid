import { createFBO, createDoubleFBO } from './webgl.js';

const BLOOM_ITERATIONS = 4;
const BLOOM_THRESHOLD  = 0.6;

let bloomFBOs    = [];
let prefilterFBO = null;

export function initBloom(gl, simResolution) {
  prefilterFBO = createFBO(gl, simResolution, simResolution, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
  bloomFBOs = [];
  for (let i = 0; i < BLOOM_ITERATIONS; i++) {
    const size = Math.max(1, Math.floor(simResolution / Math.pow(2, i + 1)));
    bloomFBOs.push(createDoubleFBO(gl, size, size, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR));
  }
}

export function applyBloom(gl, programs, blit, drawQuadFn, sourceFBO, destinationFBO, intensity, brightness) {
  const { bloomPrefilter, bloomBlur, bloomFinal } = programs;

  // 1. Prefilter: bright-pass source → prefilterFBO
  blit(gl, prefilterFBO, bloomPrefilter.program, () => {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sourceFBO.read.texture);
    gl.uniform1i(bloomPrefilter.uniforms.uTexture, 0);
    gl.uniform1f(bloomPrefilter.uniforms.uThreshold, BLOOM_THRESHOLD);
    gl.uniform1f(bloomPrefilter.uniforms.uKnee, 0.0);
  }, drawQuadFn);

  // 2. Downsample: blur through 4-level pyramid
  // Level 0: prefilterFBO → bloomFBOs[0]
  {
    const dst = bloomFBOs[0];
    const w = dst.write.width;
    const h = dst.write.height;
    blit(gl, dst.write, bloomBlur.program, () => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, prefilterFBO.texture);
      gl.uniform1i(bloomBlur.uniforms.uTexture, 0);
      gl.uniform2f(bloomBlur.uniforms.uDirection, 1.0, 0.0);
      gl.uniform2f(bloomBlur.uniforms.uResolution, w, h);
    }, drawQuadFn);
    dst.swap();
    blit(gl, dst.write, bloomBlur.program, () => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, dst.read.texture);
      gl.uniform1i(bloomBlur.uniforms.uTexture, 0);
      gl.uniform2f(bloomBlur.uniforms.uDirection, 0.0, 1.0);
      gl.uniform2f(bloomBlur.uniforms.uResolution, w, h);
    }, drawQuadFn);
    dst.swap();
  }
  // Levels 1–3: bloomFBOs[i-1] → bloomFBOs[i]
  for (let i = 1; i < BLOOM_ITERATIONS; i++) {
    const srcTex = bloomFBOs[i - 1].read.texture;
    const dst    = bloomFBOs[i];
    const w = dst.write.width;
    const h = dst.write.height;
    blit(gl, dst.write, bloomBlur.program, () => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, srcTex);
      gl.uniform1i(bloomBlur.uniforms.uTexture, 0);
      gl.uniform2f(bloomBlur.uniforms.uDirection, 1.0, 0.0);
      gl.uniform2f(bloomBlur.uniforms.uResolution, w, h);
    }, drawQuadFn);
    dst.swap();
    blit(gl, dst.write, bloomBlur.program, () => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, dst.read.texture);
      gl.uniform1i(bloomBlur.uniforms.uTexture, 0);
      gl.uniform2f(bloomBlur.uniforms.uDirection, 0.0, 1.0);
      gl.uniform2f(bloomBlur.uniforms.uResolution, w, h);
    }, drawQuadFn);
    dst.swap();
  }

  // 3. Upsample: accumulate back up [3]→[2]→[1]→[0]
  // Each step: clear write, additively blend current level + smaller accumulated level
  for (let i = BLOOM_ITERATIONS - 2; i >= 0; i--) {
    const target = bloomFBOs[i];

    gl.bindFramebuffer(gl.FRAMEBUFFER, target.write.fbo);
    gl.viewport(0, 0, target.write.width, target.write.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    // Current level content (blur with dir=0,0 acts as identity pass-through)
    blit(gl, target.write, bloomBlur.program, () => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, target.read.texture);
      gl.uniform1i(bloomBlur.uniforms.uTexture, 0);
      gl.uniform2f(bloomBlur.uniforms.uDirection, 0.0, 0.0);
      gl.uniform2f(bloomBlur.uniforms.uResolution, target.write.width, target.write.height);
    }, drawQuadFn);

    // Accumulated smaller level (upsampled via bilinear interpolation)
    blit(gl, target.write, bloomBlur.program, () => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, bloomFBOs[i + 1].read.texture);
      gl.uniform1i(bloomBlur.uniforms.uTexture, 0);
      gl.uniform2f(bloomBlur.uniforms.uDirection, 0.0, 0.0);
      gl.uniform2f(bloomBlur.uniforms.uResolution, target.write.width, target.write.height);
    }, drawQuadFn);

    gl.disable(gl.BLEND);
    target.swap();
  }

  // 4. Final combine: original dye + bloom → destinationFBO (or screen if null)
  const finalTarget = destinationFBO ? destinationFBO.write : null;
  blit(gl, finalTarget, bloomFinal.program, () => {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sourceFBO.read.texture);
    gl.uniform1i(bloomFinal.uniforms.uTexture, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, bloomFBOs[0].read.texture);
    gl.uniform1i(bloomFinal.uniforms.uBloom, 1);
    gl.uniform1f(bloomFinal.uniforms.uIntensity, intensity);
    gl.uniform1f(bloomFinal.uniforms.uBrightness, brightness);
  }, drawQuadFn);

  if (destinationFBO) destinationFBO.swap();
}

export function getBloomFBO(index) { return bloomFBOs[index]; }
