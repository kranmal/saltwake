#version 460
#extension GL_GOOGLE_include_directive : enable
#include "common.glsl"
layout(location=0) in vec4 aP; layout(location=2) in vec2 aU;
void main() { int c = int(aP.w + .5); if (hid(c)) { gl_Position = vec4(0.); return; } vec4 p = vec4(aP.xyz, 1.); if (c%32 == 9 && !on(ERODE)) p.xz -= aU; vec4 w = vec4(dot(pc.r0, p), dot(pc.r1, p), dot(pc.r2, p), 1.); gl_Position = (pc.k.w < .5 ? shN : shF)*w; }
