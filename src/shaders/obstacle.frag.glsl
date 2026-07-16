#version 300 es
precision highp float;

in vec2 vUv;

uniform vec2 uCenter;
uniform float uRadius;
uniform float uAspectRatio;

out vec4 fragColor;

void main() {
  vec2 d = vUv - uCenter;
  d.x *= uAspectRatio;
  if (length(d) < uRadius) {
    fragColor = vec4(1.0);
  } else {
    discard;
  }
}
