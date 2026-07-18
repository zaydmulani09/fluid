#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uTexture;
uniform float uThreshold;
uniform float uKnee;

out vec4 fragColor;

vec3 brightPass(vec3 col, float threshold) {
  float brightness = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float soft = brightness - threshold + 0.5;
  soft = clamp(soft * soft * 0.25, 0.0, 1.0);
  float contribution = max(soft, brightness - threshold) / max(brightness, 0.0001);
  return col * contribution;
}

void main() {
  vec3 col = texture(uTexture, vUv).rgb;
  fragColor = vec4(brightPass(col, uThreshold), 1.0);
}
