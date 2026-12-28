#include "audio.h"
extern "C" { void *memset(void *d, int c, unsigned long n) { char *p = (char *)d; while (n--) *p++ = c; return d; } void *memcpy(void *d, const void *s, unsigned long n) { char *p = (char *)d; const char *q = (const char *)s; while (n--) *p++ = *q++; return d; } }
static au::Mixer M; static au::In I; static float L[48000], R[48000]; static float S[4];
#define EX extern "C" __attribute__((visibility("default")))
EX void init() { M.init(); }
EX float *left() { return L; } EX float *right() { return R; }
EX void place(int mode, int pl, int race, int course, int craft, int menu, float music, float fx) { I.mode = mode; I.place = pl; I.race = race; I.course = course; I.craft = craft; I.menu = menu; I.music = music; I.fx = fx; }
EX void drive(float v, float h, float boost, float steer, float draft, float tube, float mt, float x) { I.v = v; I.h = h; I.boost = boost; I.steer = steer; I.draft = draft; I.tube = tube; I.mt = mt; I.x = x; }
EX void near(int k, float d, float x, float v, int kind) { I.n[k] = {d, x, v, kind}; }
EX void event(int e) { M.event(e, I); }
EX void render(int n) { for (int i = 0; i+32 <= n && i+32 <= 48000; i += 32) { I.mt += 32/48000.f; M.block(I, L+i, R+i); } }
EX float *stat() { int a = 0, b = 0; for (auto &q : M.m.s) a += q.on; for (auto &q : M.m.h) b += q.on; S[0] = a; S[1] = b; S[2] = M.lim.low; S[3] = M.m.step; M.lim.low = 1; return S; }
