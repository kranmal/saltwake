#version 460
#extension GL_GOOGLE_include_directive : enable
#include "common.glsl"
layout(location=0) in vec4 aP; layout(location=1) in vec4 aN; layout(location=2) in vec2 aU;
layout(location=0) out vec3 vW; layout(location=1) out vec3 vN; layout(location=2) out vec3 vL; layout(location=3) out vec2 vU; layout(location=4) flat out vec2 vM; layout(location=5) out float vT;
void main() { vec4 p = vec4(aP.xyz, 1.); int code = int(aP.w + .5); vT = code >= 512 ? aU.x : 0.; if (MAT != 1 && hid(code)) { gl_Position = vec4(0.); vW = vN = vL = vec3(0); vU = vM = vec2(0); return; } if (code%32 == 9 && !on(ERODE)) p.xz -= aU;
  if (MAT == 1) { vec2 g = sign(aP.xz)*pow(abs(aP.xz), vec2(2.6))*1700. + floor(cam.xz/2.)*2., d; float y = waves(g, cam.w, length(g - cam.xz), d); vW = vec3(g.x, y - .35, g.y); vN = vec3(0,1,0); vL = vec3(y); vU = vec2(0); vM = vec2(5., 0.); }
  else { vW = vec3(dot(pc.r0, p), dot(pc.r1, p), dot(pc.r2, p)); vN = vec3(dot(pc.r0.xyz, aN.xyz), dot(pc.r1.xyz, aN.xyz), dot(pc.r2.xyz, aN.xyz)); vL = aP.xyz; vU = aU; vM = vec2(float(code%32), aN.w); }
  gl_Position = (MAT >= 4 ? vpM : vp)*vec4(vW, 1.); }