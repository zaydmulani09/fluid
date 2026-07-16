#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uVelocity;
uniform sampler2D uObstacle;

out vec4 fragColor;

void main() {
  vec4 vel = texture(uVelocity, vUv);
  float mask = texture(uObstacle, vUv).r;
  if (mask > 0.5) {
    fragColor = vec4(0.0);
  } else {
    fragColor = vel;
  }
}
