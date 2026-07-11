#version 300 es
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

    // No-slip boundary: negate normal velocity component at walls
    if (vL.x < 0.0) L = -texture(uVelocity, vUv).x;
    if (vR.x > 1.0) R = -texture(uVelocity, vUv).x;
    if (vT.y > 1.0) T = -texture(uVelocity, vUv).y;
    if (vB.y < 0.0) B = -texture(uVelocity, vUv).y;

    float div = 0.5 * (R - L + T - B);
    fragColor = vec4(div, 0.0, 0.0, 1.0);
}
