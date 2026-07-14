#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;

uniform sampler2D uPressure;
uniform sampler2D uVelocity;
uniform vec2 uTexelSize;

out vec4 fragColor;

void main() {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;

  // Neumann BC on pressure neighbors (same as pressure solver — copy, not negate)
  vec2 C = texture(uPressure, vUv).xx;
  if (vL.x < 0.0) L = C.x;
  if (vR.x > 1.0) R = C.x;
  if (vT.y > 1.0) T = C.x;
  if (vB.y < 0.0) B = C.x;

  vec2 gradient = vec2(R - L, T - B) * 0.5;
  vec2 vel = texture(uVelocity, vUv).xy;
  vel -= gradient;

  // No-slip BC: zero normal velocity at walls
  if (vL.x < 0.0 || vR.x > 1.0) vel.x = 0.0;
  if (vT.y > 1.0 || vB.y < 0.0) vel.y = 0.0;

  fragColor = vec4(vel, 0.0, 1.0);
}
