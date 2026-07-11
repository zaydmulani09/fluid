#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;

uniform sampler2D uPressure;
uniform sampler2D uDivergence;
uniform vec2 uTexelSize;

out vec4 fragColor;

void main() {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;

  // Neumann boundary condition: zero normal gradient at walls (copy, not negate)
  vec2 C = texture(uPressure, vUv).xx;
  if (vL.x < 0.0) L = C.x;
  if (vR.x > 1.0) R = C.x;
  if (vT.y > 1.0) T = C.x;
  if (vB.y < 0.0) B = C.x;

  float div = texture(uDivergence, vUv).x;
  float pressure = (L + R + T + B - div) / 4.0;
  fragColor = vec4(pressure, 0.0, 0.0, 1.0);
}
