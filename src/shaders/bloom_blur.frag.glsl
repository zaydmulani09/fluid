#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uTexture;
uniform vec2 uDirection;
uniform vec2 uResolution;

out vec4 fragColor;

void main() {
  float kernel[5];
  kernel[0] = 0.0625;
  kernel[1] = 0.25;
  kernel[2] = 0.375;
  kernel[3] = 0.25;
  kernel[4] = 0.0625;

  vec2 texelStep = uDirection / uResolution;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 5; i++) {
    vec2 offset = float(i - 2) * texelStep;
    sum += texture(uTexture, vUv + offset).rgb * kernel[i];
  }
  fragColor = vec4(sum, 1.0);
}
