#version 300 es
precision highp float;

in vec2 aPosition;

uniform vec2 uTexelSize;

out vec2 vUv;
out vec2 vL;
out vec2 vR;
out vec2 vT;
out vec2 vB;

void main() {
  vUv = aPosition * 0.5 + 0.5;
  vL  = vUv - vec2(uTexelSize.x, 0.0);
  vR  = vUv + vec2(uTexelSize.x, 0.0);
  vT  = vUv + vec2(0.0, uTexelSize.y);
  vB  = vUv - vec2(0.0, uTexelSize.y);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
