#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;

uniform sampler2D uDye;
uniform sampler2D uVelocity;
uniform sampler2D uPressure;
uniform sampler2D uCurl;
uniform sampler2D uObstacle;
uniform int uMode;
uniform float uBrightness;
uniform vec2 uTexelSize;

out vec4 fragColor;

vec3 acesTonemap(vec3 x) {
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((x*(a*x+b))/(x*(c*x+d)+e), 0.0, 1.0);
}

vec3 heatmap(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 col0 = vec3(0.0, 0.0, 1.0); // blue
  vec3 col1 = vec3(0.0, 1.0, 1.0); // cyan
  vec3 col2 = vec3(0.0, 1.0, 0.0); // green
  vec3 col3 = vec3(1.0, 1.0, 0.0); // yellow
  vec3 col4 = vec3(1.0, 0.0, 0.0); // red
  if (t < 0.25) return mix(col0, col1, t * 4.0);
  if (t < 0.5)  return mix(col1, col2, (t - 0.25) * 4.0);
  if (t < 0.75) return mix(col2, col3, (t - 0.5) * 4.0);
  return mix(col3, col4, (t - 0.75) * 4.0);
}

void main() {
  vec3 rawDye = texture(uDye, vUv).rgb * uBrightness;

  vec3 outColor;

  if (uMode == 0) {
    // bloomFinal already applied brightness + ACES + vignette; pass through directly
    fragColor = vec4(rawDye, 1.0);
    return;
  } else if (uMode == 1) {
    // Velocity magnitude heatmap
    vec2 vel = texture(uVelocity, vUv).xy;
    float mag = length(vel) * 3.0;
    outColor = mix(rawDye, heatmap(mag), 0.7);
  } else if (uMode == 2) {
    // Pressure heatmap
    float pressure = texture(uPressure, vUv).r;
    float p = pressure * 2.0 + 0.5;
    outColor = mix(rawDye, heatmap(p), 0.7);
  } else if (uMode == 3) {
    // Vorticity magnitude — purple→white
    float curl = texture(uCurl, vUv).r;
    float v = abs(curl) * 5.0;
    vec3 vortColor = mix(vec3(0.5, 0.0, 1.0), vec3(1.0), clamp(v, 0.0, 1.0));
    outColor = mix(rawDye, vortColor, 0.8);
  } else {
    // Mode 4: obstacle visualization
    float obs  = texture(uObstacle, vUv).r;
    float obsL = texture(uObstacle, vL).r;
    float obsR = texture(uObstacle, vR).r;
    float obsT = texture(uObstacle, vT).r;
    float obsB = texture(uObstacle, vB).r;

    bool isSolid      = obs > 0.5;
    bool neighborFluid = (obsL < 0.5) || (obsR < 0.5) || (obsT < 0.5) || (obsB < 0.5);
    bool neighborSolid = (obsL > 0.5) || (obsR > 0.5) || (obsT > 0.5) || (obsB > 0.5);
    bool isBoundary   = (isSolid && neighborFluid) || (!isSolid && neighborSolid);

    if (isBoundary) {
      outColor = vec3(1.0);
    } else if (isSolid) {
      outColor = vec3(0.15);
    } else {
      outColor = rawDye;
    }
  }

  // ACES tonemapping + vignette applied to all modes
  outColor = acesTonemap(outColor);
  float vignette = 1.0 - 0.4 * length(vUv - 0.5) * 2.0;
  outColor *= vignette;

  fragColor = vec4(outColor, 1.0);
}
