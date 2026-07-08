#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uTexture;
uniform int uDisplayMode;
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
  vec4 c = texture(uTexture, vUv);
  if (uDisplayMode == 1) {
    fragColor = vec4(c.r, c.r, c.r, 1.0);
  } else {
    vec3 color = c.rgb * uBrightness;
    color = acesTonemap(color);
    float vignette = 1.0 - 0.4 * length(vUv - 0.5) * 2.0;
    color *= vignette;
    fragColor = vec4(color, 1.0);
  }
}
