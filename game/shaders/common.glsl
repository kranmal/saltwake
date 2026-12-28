#extension GL_EXT_control_flow_attributes : enable
layout(constant_id = 0) const int MAT = 0;
layout(set=0, binding=0) uniform U { mat4 vp, shN, shF; vec4 cam, camR, camU, camF, sun, res, misc, sky, spark, spark2; vec4 craft[3]; mat4 prevVP, vpM; vec4 plane; vec4 lightP[8], lightC[8]; uvec4 fx; vec4 tune; vec4 oth[24], oi[8], wav[8]; vec4 mood[9], tub[4], cur[4]; };
// mood: 0 sun or moon and kind of course, 1 sky overhead and night, 2 sky low down and wetness, 3 deep water and craft light, 4 wave crests and haze, 5 light from all round, 6 cloud light and cover, 7 light inside tunnels and road scale, 8 lamps. tub: tunnels, from and to
// oth: where up to eight rivals are, nearest first. oi: boost, drawn, shell (the last one is the player's), close enough to keep out of the motion blur. wav: both ends of each swell on the road
// cur: stretches with a current band, from and to; the last one is race time, your place across the road, its half width there, and how well you ride the band
// plane: the road surface that mirrors. lightP: place, reach. fx.x: one bit per effect. tune: blur strength, picture before this one is unusable
const int NOISE=0, WAVE=1, NORM=2, AO=3, HDRI=4, SOFT=5, PLANAR=6, SSS=7, PART=8, VOL=9, GRADE=10, ERODE=11, PBR=12, ATMO=13, CLOUD=14, ROUGH=15, SHADOW=16, GI=17, SSR=18, INST=19, DIRECT=20, DYN=21, COAT=22, UNLIT=23, WET=24, FINE=25, FACADE=26, LAND=27, BLUR=28;
bool on(int b) { return ((fx.x >> uint(b)) & 1u) != 0u; }
bool hid(int c) { return ((c & 32) != 0 && !on(FINE)) || ((c & 64) != 0 && !on(FACADE)) || ((c & 128) != 0 && !on(LAND)) || ((c & 256) != 0 && on(LAND)); } // parts that a switch takes away
vec3 toCraft(vec3 p) { vec3 d = p - vec3(craft[0].w, craft[1].w, craft[2].w); return vec3(dot(d, vec3(craft[0].x, craft[1].x, craft[2].x)), dot(d, vec3(craft[0].y, craft[1].y, craft[2].y)), dot(d, vec3(craft[0].z, craft[1].z, craft[2].z))); }
bool inCraft(vec3 p) { if (misc.w < .5) return false; vec3 q = toCraft(p); return abs(q.x) < 2.8 && q.y > -.30 && q.y < 1.3 && abs(q.z) < 3.9; }
bool inAny(vec3 p) { if (inCraft(p)) return true; for (int i = 0; i < 3; i++) { if (oi[i].w < .5) break; vec3 d = p - vec3(oth[i*3].w, oth[i*3+1].w, oth[i*3+2].w); if (dot(d, d) > 21.) continue; vec3 q = d.x*oth[i*3].xyz + d.y*oth[i*3+1].xyz + d.z*oth[i*3+2].xyz; if (abs(q.x) < 2.6 && q.y > -.30 && q.y < 1.3 && abs(q.z) < 3.9) return true; } return false; }
// cam: place, time. camR.w aspect, camU.w lens, camF.w distance. misc: boost, speed, skim, craft visible. sky: screen turn, cloud blend, cloud time, frame
layout(push_constant) uniform P { vec4 r0, r1, r2; vec4 k; } pc; // where the thing is; which broken half, boost
const float NEAR = .2;
#define SUNC mood[0].rgb
#define KIND int(mood[0].a + .5)
#define NIGHT mood[1].a
float h1(float n) { return fract(sin(n*12.9898 + 4.1)*43758.5453); }
float ign(vec2 p) { return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }
mat2 R(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
vec2 pano(vec3 d) { return vec2(atan(d.x, d.z)/6.2831853 + .5, acos(clamp(d.y, -1., 1.))/3.14159265); }
vec2 dome(vec3 d) { return vec2(atan(d.x, d.z)/6.2831853 + .5, sqrt(clamp(d.y, 0., 1.))); } // upper half only, finest at the horizon
vec3 ray(vec2 uv) { vec2 q = uv*2. - 1.; return camF.xyz + camR.xyz*(q.x*camR.w/camU.w) - camU.xyz*(q.y/camU.w); }
vec3 airColor(vec3 d) { // scattering: blue-grey overhead, warm haze low down, gold toward the sun
  if (!on(ATMO)) return mix(vec3(.46,.44,.46), vec3(.05,.05,.07), NIGHT); float mu = max(dot(d, sun.xyz), 0.), h = max(d.y, 0.); vec3 c = mix(mood[2].rgb, mood[1].rgb, 1. - exp(-h*3.0));
  return c + SUNC*(.055*pow(mu, 4.) + .16*pow(mu, 28.) + .30*pow(mu, 260.)); }
vec3 haze(vec3 c, vec3 D, float z) { if (!on(ATMO)) return c; vec3 e = exp(-max(z - 25., 0.)*vec3(.0011,.0014,.0018)*mood[4].a); return c*e + airColor(normalize(vec3(D.x, max(D.y, .03), D.z)))*.92*(1. - e); }
const vec3 WV[6] = vec3[](vec3(.80,.60,.10), vec3(-.17,.98,.17), vec3(-.95,.31,.29), vec3(.62,-.78,.50), vec3(.94,.34,.86), vec3(-.40,.92,1.45)); // direction, how tight
float waves(vec2 p, float t, float far, out vec2 g) { float y = 0., a = .50; g = vec2(0); if (!on(WAVE)) return 0.; for (int i = 0; i < 6; i++) { float f = WV[i].z, k = a*exp(-far*f*f*.05), s = dot(p, WV[i].xy)*f + t*(3.1*sqrt(f)); float e = sin(s); y += k*e; g += WV[i].xy*f*k*cos(s); a *= .60; } return y; }