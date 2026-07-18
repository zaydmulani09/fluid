#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uTexture;
uniform sampler2D uBloom;
uniform float uIntensity;
uniform float uBrightness;

out vec4 fragColor;

vec3 acesTonemap(vec3 x) {
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((x*(a*x+b))/(x*(c*x+d)+e), 0.0, 1.0);
}

void main() {
  vec3 col      = texture(uTexture, vUv).rgb;
  vec3 bloomCol = texture(uBloom,   vUv).rgb;
  vec3 combined = (col + bloomCol * uIntensity) * uBrightness;
  combined = acesTonemap(combined);
  float vignette = 1.0 - 0.4 * length(vUv - 0.5) * 2.0;
  combined *= vignette;
  fragColor = vec4(combined, 1.0);
}
