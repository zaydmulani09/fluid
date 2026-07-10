#version 300 es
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

    // Gradient of |curl| with axis swap: x uses T/B, y uses R/L
    vec2 force = vec2(abs(T) - abs(B), abs(R) - abs(L)) * 0.5;
    force = normalize(force + vec2(1e-5));

    float curl = texture(uCurl, vUv).x;
    // Perpendicular force amplifies existing rotation, scaled by h = texel size
    force = force * curl * uConfinement * uTexelSize;

    vec2 vel = texture(uVelocity, vUv).xy;
    vel += force * uDt;

    fragColor = vec4(vel, 0.0, 1.0);
}
