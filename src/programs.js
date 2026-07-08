import { createProgram } from './webgl.js';

const vertSrc = `#version 300 es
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
}`;

const displayFragSrc = `#version 300 es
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
}`;

const advectionFragSrc = `#version 300 es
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
}`;

const curlFragSrc = `#version 300 es
precision highp float;

in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;

uniform sampler2D uVelocity;
uniform vec2 uTexelSize;

out vec4 fragColor;

void main() {
  float L = texture(uVelocity, vL).y;
  float R = texture(uVelocity, vR).y;
  float T = texture(uVelocity, vT).x;
  float B = texture(uVelocity, vB).x;
  float curl = (R - L - T + B) * 0.5;
  fragColor = vec4(curl, 0.0, 0.0, 1.0);
}`;

const vorticityFragSrc = `#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;

uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform vec2 uTexelSize;
uniform float uConfinement;
uniform float uDt;

out vec4 fragColor;

void main() {
  float L = abs(texture(uCurl, vL).x);
  float R = abs(texture(uCurl, vR).x);
  float T = abs(texture(uCurl, vT).x);
  float B = abs(texture(uCurl, vB).x);

  vec2 force = vec2(abs(T) - abs(B), abs(R) - abs(L)) * 0.5;
  force = normalize(force + vec2(1e-5));

  float curl = texture(uCurl, vUv).x;
  force = force * curl * uConfinement * uTexelSize;

  vec2 vel = texture(uVelocity, vUv).xy;
  vel += force * uDt;

  fragColor = vec4(vel, 0.0, 1.0);
}`;

const divergenceFragSrc = `#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;

uniform sampler2D uVelocity;
uniform vec2 uTexelSize;

out vec4 fragColor;

void main() {
  float L = texture(uVelocity, vL).x;
  float R = texture(uVelocity, vR).x;
  float T = texture(uVelocity, vT).y;
  float B = texture(uVelocity, vB).y;

  if (vL.x < 0.0) L = -texture(uVelocity, vUv).x;
  if (vR.x > 1.0) R = -texture(uVelocity, vUv).x;
  if (vT.y > 1.0) T = -texture(uVelocity, vUv).y;
  if (vB.y < 0.0) B = -texture(uVelocity, vUv).y;

  float div = 0.5 * (R - L + T - B);
  fragColor = vec4(div, 0.0, 0.0, 1.0);
}`;

const pressureFragSrc = `#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;

uniform sampler2D uPressure;
uniform sampler2D uDivergence;
uniform vec2 uTexelSize;

out vec4 fragColor;

void main() {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;

  // Neumann boundary condition: zero normal gradient at walls (copy, not negate)
  vec2 C = texture(uPressure, vUv).xx;
  if (vL.x < 0.0) L = C.x;
  if (vR.x > 1.0) R = C.x;
  if (vT.y > 1.0) T = C.x;
  if (vB.y < 0.0) B = C.x;

  float div = texture(uDivergence, vUv).x;
  float pressure = (L + R + T + B - div) / 4.0;
  fragColor = vec4(pressure, 0.0, 0.0, 1.0);
}`;

const gradientFragSrc = `#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;

uniform sampler2D uPressure;
uniform sampler2D uVelocity;
uniform vec2 uTexelSize;

out vec4 fragColor;

void main() {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;

  // Neumann BC on pressure neighbors (same as pressure solver — copy, not negate)
  vec2 C = texture(uPressure, vUv).xx;
  if (vL.x < 0.0) L = C.x;
  if (vR.x > 1.0) R = C.x;
  if (vT.y > 1.0) T = C.x;
  if (vB.y < 0.0) B = C.x;

  vec2 gradient = vec2(R - L, T - B) * 0.5;
  vec2 vel = texture(uVelocity, vUv).xy;
  vel -= gradient;

  // No-slip BC: zero normal velocity at walls
  if (vL.x < 0.0 || vR.x > 1.0) vel.x = 0.0;
  if (vT.y > 1.0 || vB.y < 0.0) vel.y = 0.0;

  fragColor = vec4(vel, 0.0, 1.0);
}`;

const splatFragSrc = `#version 300 es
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
}`;

const obstacleFragSrc = `#version 300 es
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
}`;

const applyMaskFragSrc = `#version 300 es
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
}`;

const bloomPrefilterFragSrc = `#version 300 es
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
}`;

const bloomBlurFragSrc = `#version 300 es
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
}`;

const bloomFinalFragSrc = `#version 300 es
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
}`;

const overlayFragSrc = `#version 300 es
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
  vec3 col0 = vec3(0.0, 0.0, 1.0);
  vec3 col1 = vec3(0.0, 1.0, 1.0);
  vec3 col2 = vec3(0.0, 1.0, 0.0);
  vec3 col3 = vec3(1.0, 1.0, 0.0);
  vec3 col4 = vec3(1.0, 0.0, 0.0);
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
    vec2 vel = texture(uVelocity, vUv).xy;
    float mag = length(vel) * 3.0;
    outColor = mix(rawDye, heatmap(mag), 0.7);
  } else if (uMode == 2) {
    float pressure = texture(uPressure, vUv).r;
    float p = pressure * 2.0 + 0.5;
    outColor = mix(rawDye, heatmap(p), 0.7);
  } else if (uMode == 3) {
    float curl = texture(uCurl, vUv).r;
    float v = abs(curl) * 5.0;
    vec3 vortColor = mix(vec3(0.5, 0.0, 1.0), vec3(1.0), clamp(v, 0.0, 1.0));
    outColor = mix(rawDye, vortColor, 0.8);
  } else {
    float obs  = texture(uObstacle, vUv).r;
    float obsL = texture(uObstacle, vL).r;
    float obsR = texture(uObstacle, vR).r;
    float obsT = texture(uObstacle, vT).r;
    float obsB = texture(uObstacle, vB).r;
    bool isSolid      = obs > 0.5;
    bool neighborFluid = (obsL < 0.5) || (obsR < 0.5) || (obsT < 0.5) || (obsB < 0.5);
    bool neighborSolid = (obsL > 0.5) || (obsR > 0.5) || (obsT > 0.5) || (obsB > 0.5);
    bool isBoundary   = (isSolid && neighborFluid) || (!isSolid && neighborSolid);
    if (isBoundary)    { outColor = vec3(1.0); }
    else if (isSolid)  { outColor = vec3(0.15); }
    else               { outColor = rawDye; }
  }

  outColor = acesTonemap(outColor);
  float vignette = 1.0 - 0.4 * length(vUv - 0.5) * 2.0;
  outColor *= vignette;
  fragColor = vec4(outColor, 1.0);
}`;

export let programs = null;

export function initPrograms(gl) {
  const displayProg         = createProgram(gl, vertSrc, displayFragSrc);
  const advectionProg       = createProgram(gl, vertSrc, advectionFragSrc);
  const curlProg            = createProgram(gl, vertSrc, curlFragSrc);
  const vorticityProg       = createProgram(gl, vertSrc, vorticityFragSrc);
  const divergenceProg      = createProgram(gl, vertSrc, divergenceFragSrc);
  const pressureProg        = createProgram(gl, vertSrc, pressureFragSrc);
  const gradientProg        = createProgram(gl, vertSrc, gradientFragSrc);
  const splatProg           = createProgram(gl, vertSrc, splatFragSrc);
  const obstacleProg        = createProgram(gl, vertSrc, obstacleFragSrc);
  const applyMaskProg       = createProgram(gl, vertSrc, applyMaskFragSrc);
  const overlayProg         = createProgram(gl, vertSrc, overlayFragSrc);
  const bloomPrefilterProg  = createProgram(gl, vertSrc, bloomPrefilterFragSrc);
  const bloomBlurProg       = createProgram(gl, vertSrc, bloomBlurFragSrc);
  const bloomFinalProg      = createProgram(gl, vertSrc, bloomFinalFragSrc);
  programs = {
    display: {
      program: displayProg,
      uniforms: {
        uTexture:     gl.getUniformLocation(displayProg, 'uTexture'),
        uTexelSize:   gl.getUniformLocation(displayProg, 'uTexelSize'),
        uDisplayMode: gl.getUniformLocation(displayProg, 'uDisplayMode'),
        uBrightness:  gl.getUniformLocation(displayProg, 'uBrightness'),
      },
    },
    advection: {
      program: advectionProg,
      uniforms: {
        uVelocity:    gl.getUniformLocation(advectionProg, 'uVelocity'),
        uSource:      gl.getUniformLocation(advectionProg, 'uSource'),
        uTexelSize:   gl.getUniformLocation(advectionProg, 'uTexelSize'),
        uDyeTexelSize:gl.getUniformLocation(advectionProg, 'uDyeTexelSize'),
        uDt:          gl.getUniformLocation(advectionProg, 'uDt'),
        uDissipation: gl.getUniformLocation(advectionProg, 'uDissipation'),
        uIsDye:       gl.getUniformLocation(advectionProg, 'uIsDye'),
      },
    },
    curl: {
      program: curlProg,
      uniforms: {
        uVelocity:  gl.getUniformLocation(curlProg, 'uVelocity'),
        uTexelSize: gl.getUniformLocation(curlProg, 'uTexelSize'),
      },
    },
    vorticity: {
      program: vorticityProg,
      uniforms: {
        uVelocity:    gl.getUniformLocation(vorticityProg, 'uVelocity'),
        uCurl:        gl.getUniformLocation(vorticityProg, 'uCurl'),
        uTexelSize:   gl.getUniformLocation(vorticityProg, 'uTexelSize'),
        uConfinement: gl.getUniformLocation(vorticityProg, 'uConfinement'),
        uDt:          gl.getUniformLocation(vorticityProg, 'uDt'),
      },
    },
    divergence: {
      program: divergenceProg,
      uniforms: {
        uVelocity:  gl.getUniformLocation(divergenceProg, 'uVelocity'),
        uTexelSize: gl.getUniformLocation(divergenceProg, 'uTexelSize'),
      },
    },
    pressure: {
      program: pressureProg,
      uniforms: {
        uPressure:   gl.getUniformLocation(pressureProg, 'uPressure'),
        uDivergence: gl.getUniformLocation(pressureProg, 'uDivergence'),
        uTexelSize:  gl.getUniformLocation(pressureProg, 'uTexelSize'),
      },
    },
    gradient: {
      program: gradientProg,
      uniforms: {
        uPressure:  gl.getUniformLocation(gradientProg, 'uPressure'),
        uVelocity:  gl.getUniformLocation(gradientProg, 'uVelocity'),
        uTexelSize: gl.getUniformLocation(gradientProg, 'uTexelSize'),
      },
    },
    splat: {
      program: splatProg,
      uniforms: {
        uTarget:      gl.getUniformLocation(splatProg, 'uTarget'),
        uPoint:       gl.getUniformLocation(splatProg, 'uPoint'),
        uColor:       gl.getUniformLocation(splatProg, 'uColor'),
        uRadius:      gl.getUniformLocation(splatProg, 'uRadius'),
        uAspectRatio: gl.getUniformLocation(splatProg, 'uAspectRatio'),
        uTexelSize:   gl.getUniformLocation(splatProg, 'uTexelSize'),
      },
    },
    obstacle: {
      program: obstacleProg,
      uniforms: {
        uCenter:      gl.getUniformLocation(obstacleProg, 'uCenter'),
        uRadius:      gl.getUniformLocation(obstacleProg, 'uRadius'),
        uAspectRatio: gl.getUniformLocation(obstacleProg, 'uAspectRatio'),
        uTexelSize:   gl.getUniformLocation(obstacleProg, 'uTexelSize'),
      },
    },
    applyMask: {
      program: applyMaskProg,
      uniforms: {
        uVelocity:  gl.getUniformLocation(applyMaskProg, 'uVelocity'),
        uObstacle:  gl.getUniformLocation(applyMaskProg, 'uObstacle'),
        uTexelSize: gl.getUniformLocation(applyMaskProg, 'uTexelSize'),
      },
    },
    overlay: {
      program: overlayProg,
      uniforms: {
        uDye:       gl.getUniformLocation(overlayProg, 'uDye'),
        uVelocity:  gl.getUniformLocation(overlayProg, 'uVelocity'),
        uPressure:  gl.getUniformLocation(overlayProg, 'uPressure'),
        uCurl:      gl.getUniformLocation(overlayProg, 'uCurl'),
        uObstacle:  gl.getUniformLocation(overlayProg, 'uObstacle'),
        uMode:      gl.getUniformLocation(overlayProg, 'uMode'),
        uBrightness:gl.getUniformLocation(overlayProg, 'uBrightness'),
        uTexelSize: gl.getUniformLocation(overlayProg, 'uTexelSize'),
      },
    },
    bloomPrefilter: {
      program: bloomPrefilterProg,
      uniforms: {
        uTexture:   gl.getUniformLocation(bloomPrefilterProg, 'uTexture'),
        uThreshold: gl.getUniformLocation(bloomPrefilterProg, 'uThreshold'),
        uKnee:      gl.getUniformLocation(bloomPrefilterProg, 'uKnee'),
      },
    },
    bloomBlur: {
      program: bloomBlurProg,
      uniforms: {
        uTexture:    gl.getUniformLocation(bloomBlurProg, 'uTexture'),
        uDirection:  gl.getUniformLocation(bloomBlurProg, 'uDirection'),
        uResolution: gl.getUniformLocation(bloomBlurProg, 'uResolution'),
      },
    },
    bloomFinal: {
      program: bloomFinalProg,
      uniforms: {
        uTexture:   gl.getUniformLocation(bloomFinalProg, 'uTexture'),
        uBloom:     gl.getUniformLocation(bloomFinalProg, 'uBloom'),
        uIntensity: gl.getUniformLocation(bloomFinalProg, 'uIntensity'),
        uBrightness:gl.getUniformLocation(bloomFinalProg, 'uBrightness'),
      },
    },
  };
}
