#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 uTexelSize;
uniform vec2 uDyeTexelSize;
uniform float uDt;
uniform float uDissipation;
uniform bool uIsDye;

out vec4 fragColor;

void main() {
  vec2 vel = texture(uVelocity, vUv).xy;
  vec2 ts  = uIsDye ? uDyeTexelSize : uTexelSize;
  vec2 coord = vUv - uDt * vel * ts;
  fragColor = uDissipation * texture(uSource, coord);
}
