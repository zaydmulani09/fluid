#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uTarget;
uniform vec2 uPoint;
uniform vec3 uColor;
uniform float uRadius;
uniform float uAspectRatio;
uniform vec2 uTexelSize;

out vec4 fragColor;

void main() {
  vec2 p = vUv - uPoint;
  p.x *= uAspectRatio;
  float splat = exp(-dot(p, p) / uRadius);
  vec4 existing = texture(uTarget, vUv);
  fragColor = existing + vec4(uColor * splat, 0.0);
}
