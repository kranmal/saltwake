// Saltwake driving rules. No Android or graphics code in here, so the same file runs on the phone and in the automatic lap tests on a PC.
// Everything happens in road coordinates: s = distance along the lap, x = sideways from the middle (right is +), H = height of the craft's origin over the road.
#pragma once
#ifdef __wasm__
extern "C" { float sinf(float); float cosf(float); float atan2f(float, float); float expf(float); }
static inline float sqrtf(float x) { return __builtin_sqrtf(x); } static inline float fabsf(float x) { return __builtin_fabsf(x); } static inline float floorf(float x) { return __builtin_floorf(x); }
#else
#include <cmath>
#endif
#include "courses.h"
static inline float clampf(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
static inline float maxf(float a, float b) { return a > b ? a : b; }
static inline float minf(float a, float b) { return a < b ? a : b; }
static inline float signf(float v) { return v < 0 ? -1.f : 1.f; }
struct V3 { float x, y, z; };
static inline V3 operator+(V3 a, V3 b) { return {a.x+b.x, a.y+b.y, a.z+b.z}; }
static inline V3 operator-(V3 a, V3 b) { return {a.x-b.x, a.y-b.y, a.z-b.z}; }
static inline V3 operator*(V3 a, float s) { return {a.x*s, a.y*s, a.z*s}; }
static inline float dot(V3 a, V3 b) { return a.x*b.x + a.y*b.y + a.z*b.z; }
static inline V3 cross(V3 a, V3 b) { return {a.y*b.z-a.z*b.y, a.z*b.x-a.x*b.z, a.x*b.y-a.y*b.x}; }
static inline V3 norm(V3 a) { return a*(1/sqrtf(dot(a, a))); }

// ---- the course -------------------------------------------------------------------------------------------------
struct Span { float a, b; int side; };          // side: -1 left, 1 right, 0 both (or not used)
struct Spot { float s, x; };
template<class T, int M> struct List { T a[M]; int n = 0; T *begin() { return a; } T *end() { return a+n; } const T *begin() const { return a; } const T *end() const { return a+n; } T &operator[](int i) { return a[i]; } const T &operator[](int i) const { return a[i]; } };
struct Frame { V3 c, T, N, B; float k, dy, ddy, bank, dbank, w; };
struct Track {
  static const int MAX = 3200; int n = 0; float L = 0, ds = 2;
  V3 p[MAX]; float hd[MAX], k[MAX], dy[MAX], ddy[MAX], bk[MAX], dbk[MAX];
  int course = 0; List<Span,6> open; List<Spot,6> wreck; List<Spot,14> pad; List<Span,3> swell; List<Span,4> tube; List<Span,3> cur;
  static constexpr float PADL = 16, PADW = 1.9f, WR = 1.62f, CURW = 1.25f, CURA = 2.7f; // strip length and half width, wreckage radius, current band half width and how far it swings

  float wrap(float s) const { s = s - floorf(s/L)*L; return s >= L ? 0 : s; }
  float gap(float a, float b) const { float d = wrap(b-a); return d; }                          // how far ahead b is
  float near(float a, float b) const { float d = wrap(b-a); return d > L/2 ? d-L : d; }          // signed, shortest way round
  void build(int which = 0) {
    course = which; const Plan &C = PLAN[course]; const int NP = C.np; n = 0; const int M = 6000; static V3 q[M]; static float cum[M+1]; cum[0] = 0;
    for (int i = 0; i < M; i++) { float u = (float)i*NP/M; int j = (int)u; float t = u-j, w[4] = {(1-t)*(1-t)*(1-t)/6, (3*t*t*t-6*t*t+4)/6, (-3*t*t*t+3*t*t+3*t+1)/6, t*t*t/6}; V3 v{0,0,0}; for (int c = 0; c < 4; c++) { const float *r = C.P[(j+c+NP-1)%NP]; v = v + V3{r[0], r[1], r[2]}*w[c]; } q[i] = v; }
    for (int i = 0; i < M; i++) { V3 d = q[(i+1)%M]-q[i]; cum[i+1] = cum[i] + sqrtf(d.x*d.x+d.z*d.z); }
    L = cum[M]; n = (int)(L/2); ds = L/n; int j = 0;
    for (int i = 0; i < n; i++) { float s = i*ds; while (cum[j+1] < s) j++; float t = (s-cum[j])/(cum[j+1]-cum[j]); p[i] = q[j] + (q[(j+1)%M]-q[j])*t; }
    // humps sharp enough to leave the ground at speed
    for (int i = 0; i < n; i++) for (int h = 0; h < C.nh; h++) { const float *u = C.H[h]; float d = near(u[0]*L, i*ds)/u[2]; if (fabsf(d) < 5) p[i].y += u[1]*expf(-d*d*.5f); }
    auto A = [&](int i) { return (i%n+n)%n; };
    for (int i = 0; i < n; i++) { V3 d = p[A(i+1)]-p[A(i-1)]; hd[i] = atan2f(d.x, d.z); dy[i] = d.y/(2*ds); ddy[i] = (p[A(i+1)].y - 2*p[i].y + p[A(i-1)].y)/(ds*ds); }
    static float r[MAX]; for (int i = 0; i < n; i++) { float d = hd[A(i+1)]-hd[A(i-1)]; if (d > 3.14159f) d -= 6.28319f; if (d < -3.14159f) d += 6.28319f; r[i] = d/(2*ds); }
    auto smooth = [&](float *a, int h, int times) { static float o[MAX]; for (int e = 0; e < times; e++) { for (int i = 0; i < n; i++) { float m = 0; for (int c = -h; c <= h; c++) m += a[A(i+c)]; o[i] = m/(2*h+1); } for (int i = 0; i < n; i++) a[i] = o[i]; } };
    smooth(r, 4, 2); smooth(ddy, 4, 2); for (int i = 0; i < n; i++) { k[i] = r[i]; bk[i] = clampf(r[i]*C.bk, -C.bm, C.bm); } smooth(bk, 10, 2);
    for (int i = 0; i < n; i++) dbk[i] = (bk[A(i+1)]-bk[A(i-1)])/(2*ds);
    // places on the lap, as a share of its length
    auto at = [&](float f) { return f*L; };
    open.n = C.no; for (int i = 0; i < C.no; i++) open[i] = {at(C.O[i][0]), at(C.O[i][1]), (int)C.O[i][2]}; wreck.n = C.nw; for (int i = 0; i < C.nw; i++) wreck[i] = {at(C.W[i][0]), C.W[i][1]}; pad.n = C.nb; for (int i = 0; i < C.nb; i++) pad[i] = {at(C.B[i][0]), C.B[i][1]};
    swell.n = C.ns; for (int i = 0; i < C.ns; i++) swell[i] = {at(C.S[i][0]), at(C.S[i][1]), 0}; tube.n = C.nt; for (int i = 0; i < C.nt; i++) tube[i] = {at(C.T[i][0]), at(C.T[i][1]), 0};
    currents();
  }
  // the current band runs down the longest stretches that are clear of open edges, wreckage, boost strips, swells and the start
  void currents() { cur.n = 0; auto busy = [&](float s) { if (s < 40 || s > L - 90) return true; for (auto &o : open) if (s > o.a - 45 && s < o.b + 25) return true; for (auto &w : wreck) if (s > w.s - 95 && s < w.s + 25) return true; for (auto &q : pad) if (s > q.s - 25 && s < q.s + PADL + 25) return true; for (auto &w : swell) if (s > w.a - 20 && s < w.b + 20) return true; for (auto &c : cur) if (s > c.a - 60 && s < c.b + 60) return true; return false; };
    for (int k = 0; k < 3; k++) { float a = 0, best = 0, from = 0; bool in = false; for (float s = 0; s <= L; s += 2) { bool b = busy(s); if (!b && !in) { a = s; in = true; } if ((b || s + 2 > L) && in) { in = false; if (s - 2 - a > best) { best = s - 2 - a; from = a; } } } if (best < 110) break; float len = minf(best, 420); from += (best - len)*.5f; cur[cur.n++] = {from, from + len, 0}; } }
  float curX(float s, float t) const { return CURA*sinf(s*.013f - t*.55f); }                     // the band's middle; it drifts down the road. scene.frag draws the same line
  float inCur(float s) const { s = wrap(s); for (auto &c : cur) if (s > c.a && s < c.b) return minf(1, minf(s-c.a, c.b-s)/18); return 0; }
  float half(float s) const { const Plan &C = PLAN[course]; return C.w + C.wv*sinf(s/L*6.28319f*C.wn + 1); }
  float lerp(const float *a, float s) const { float f = wrap(s)/ds; int i = (int)f; f -= i; i %= n; return a[i] + (a[(i+1)%n]-a[i])*f; }
  Frame frame(float s) const {
    s = wrap(s); float f = s/ds; int i = (int)f; f -= i; i %= n; int j = (i+1)%n; Frame r; r.c = p[i] + (p[j]-p[i])*f; float dh = hd[j]-hd[i]; if (dh > 3.14159f) dh -= 6.28319f; if (dh < -3.14159f) dh += 6.28319f; float h = hd[i]+dh*f;
    r.k = lerp(k, s); r.dy = lerp(dy, s); r.ddy = lerp(ddy, s); r.bank = lerp(bk, s); r.dbank = lerp(dbk, s); r.w = half(s);
    V3 side{cosf(h), 0, -sinf(h)}; r.T = norm({sinf(h), r.dy, cosf(h)}); V3 up = cross(r.T, side); float c = cosf(r.bank), e = sinf(r.bank); r.N = side*c - up*e; r.B = up*c + side*e; return r; }
  V3 world(float s, float x, float h) const { Frame f = frame(s); return f.c + f.N*x + f.B*h; }
  bool isOpen(float s, int side) const { s = wrap(s); for (auto &o : open) if (s > o.a && s < o.b && (!o.side || o.side == side)) return true; return false; }
  float railIn(float s, int side) const { s = wrap(s); for (auto &o : open) if (s > o.a && s < o.b && (!o.side || o.side == side)) return o.b-s; return 0; } // distance to where the rail starts again, 0 = rail here
  // rails flare outwards where an open edge ends, so they guide a craft back in; this is the flare, and the drawing uses it too
  float flare(float s, int side) const { float d = railIn(s, side); return d > 0 ? .11f*maxf(0, d-4) : 0; }
  float inTube(float s, float soft = 14) const { s = wrap(s); for (auto &w : tube) if (s > w.a - soft && s < w.b + soft) return clampf(minf(s-w.a, w.b-s)/soft*.5f + .5f, 0, 1); return 0; } // 1 well inside a tunnel, .5 at its mouth
  float swellAt(float s) const { s = wrap(s); for (auto &w : swell) if (s > w.a && s < w.b) return minf(1, minf(s-w.a, w.b-s)/30); return 0; }
};

// ---- the craft's outline: points on the drawn shape, used for every contact ---------------------------------------
struct Hull { static const int MAX = 160; V3 p[MAX]; int n = 0;
  void add(float x, float y, float z) { p[n++] = {x < .001f ? .001f : x, y, z}; p[n++] = {-(x < .001f ? .001f : x), y, z}; }
  void build(const Make &m) { n = 0; const float kx = m.kx, ky = m.ky, kz = m.kz, kw = m.kw;
    const float a[][3] = {{0,.10f,kx},{0,0,kx},{.05f,-.06f,kx*.75f},{.16f,-.12f,kx*.5f},{ky,-.24f,-.4f},{ky,-.24f,-1.9f},{.82f,0,kx*.5f-.31f},{.82f,0,kx*.5f-.61f},{.4f,0,kx*.5f-.05f},{kz*.88f,.71f,-2.28f},{kz*.82f+.17f,.88f,-2.5f},{kz*.82f+.1f,.88f,-1.9f},{kz*.82f-.17f,.06f,-1.2f},{kz*.82f-.17f,.06f,-2.1f},{ky*.7f,.19f,-2.08f},{ky*.7f,-.09f,-2.08f},{ky*.85f,-.30f,-2.12f},{ky*.85f,-.30f,-1.58f},{.32f,-.12f,kx*.42f-.4f},{.19f,-.12f,kx*.42f+.4f},{ky*.62f+.23f,.37f,.08f},{2.24f,-.21f,-1.55f},{2.24f,.19f,-1.72f},{0,.71f,-2.28f},{0,-.25f,-1.9f},{0,-.25f,-.4f},{0,-.18f,kx*.3f},{0,.26f,kx*.4f}};
    for (auto &q : a) add(q[0], q[1], q[2]);
    const float us[] = {.3f,.45f,.6f,.75f,.9f,1.f}; for (float u : us) { float x = 2.25f*u, y = -.105f-.16f*u, z = -.55f-.85f*u, h = .95f+(.16f-.95f)*u; add(x,y,z+h); add(x,y,z-h); add(x,y+.08f,z+h); }
    float e = kw*.5f+.35f; const float b[][3] = {{kz+.10f,-.17f,-.55f+e},{kz+.27f,-.32f,-.55f-e},{kz-.27f,-.32f,-.55f-e},{kz+.2f,-.32f,-.55f},{kz+.18f,-.37f,-.65f+kw*.45f},{kz-.18f,-.37f,-.65f+kw*.45f},{kz+.18f,-.37f,-.65f-kw*.45f},{kz-.18f,-.37f,-.65f-kw*.45f},{kz,-.07f,-1.08f-kw*.5f},{kz-.2f,-.28f,-1.07f-kw*.5f},{kz+.2f,-.28f,-1.07f-kw*.5f}}; for (auto &q : b) add(q[0], q[1], q[2]); }
};
struct Pose { float s, x, H, yaw, pit, rol, cp, sp, cr, sr, cy, sy; Pose(float s, float x, float H, float yaw, float pit, float rol) : s(s), x(x), H(H), yaw(yaw), pit(pit), rol(rol), cp(cosf(pit)), sp(sinf(pit)), cr(cosf(rol)), sr(sinf(rol)), cy(cosf(yaw)), sy(sinf(yaw)) {} };      // yaw right, nose up and right side down are positive
struct Pt { float x, up, f; };                      // sideways on the road, height over the road, distance ahead of the craft
static inline V3 turnCraft(V3 v, const Pose &q) {   // craft axes to road axes
  float c = q.cp, e = q.sp; v = {v.x, v.y*c + v.z*e, v.z*c - v.y*e}; c = q.cr; e = q.sr; v = {v.x*c + v.y*e, v.y*c - v.x*e, v.z}; c = q.cy; e = q.sy; return {v.x*c + v.z*e, v.y, v.z*c - v.x*e}; }
static inline V3 split(V3 v, float brk) { if (brk <= 0) return v; float g = v.x > 0 ? 1.f : -1.f, a = g*brk*2.2f, c = cosf(a), e = sinf(a); v = {c*v.x - e*v.y, e*v.x + c*v.y, v.z}; a = g*brk*.4f; c = cosf(a); e = sinf(a); v = {c*v.x - e*v.z, v.y, e*v.x + c*v.z}; v.x += g*brk*1.2f; return v; } // two halves tumbling apart

// ---- driving ------------------------------------------------------------------------------------------------------
struct Input { float steer = 0; bool skim = false, surge = false; int kind = 0; float slow = 0; float cap() const { return slow > .03f ? 90*(1 - .75f*slow) : 1e9f; } }; // kind: what a surge buys. 0 speed, 1 a swell that rocks craft ahead, 2 a shell
struct Tune { float sens = 1, help = .5f, shake = 1, glow = 1; };
enum Mode { COUNT, RUN, FALL, WRECK };
enum Event { EV_RAIL = 1, EV_PAD = 2, EV_SURGE = 4, EV_FALL = 8, EV_WRECK = 16, EV_LAP = 32, EV_KNOCK = 64, EV_LAND = 128, EV_FULL = 256, EV_GO = 512, EV_SPLASH = 1024, EV_SWELL = 2048, EV_SHELL = 4096, EV_BLOCK = 8192, EV_ROCK = 16384, EV_FINISH = 32768, EV_BUMP = 65536 };
struct Sim {
  inline static Track tr; inline static float tide = 0; /* race time, for the current band */ inline static Hull hulls[CRAFTS]; int type = 0; Tune tune; Mode mode = COUNT; float t = 0, mt = 0, back = 0, backTo = 0;
  float s = 0, x = 0, h = .42f, hv = 0, v = 0, yaw = 0, psi = 0, steer = 0, skim = 0, charge = .4f, health = 1, boost = 0, burst = 0, rol = 0, pit = 0, H = 1;
  float brk = 0, vs = 0, vx = 0, vh = 0, hitAt = -9, hitX = 0, lapT = 0, lastLap = 0, bestLap = 0; int lap = 1, falls = 0, wrecks = 0, knocks = 0, lastPad = -1, events = 0, side = 1; bool sank = false, clear = false, was = false, dirty = false, held = false;
  V3 spark{0,0,0}; float sparkT = -9, sparkSize = 1; float camX = 0, camH = 0, camYaw = 0, camLean = 0, camV = 0, seenS = 0, seenX = 0, blast = 0; float pace = 1, capV = 1e9f, draft = 0, ride = 0, shell = 0, shove = 0, shoveTo = 0, shoveX = 0; bool wait = false, crowd = false, again = false; // for racing: own pace, speed limit, wake ahead, shell left

  const Hull &hl() const { return hulls[type]; } const Make &mk() const { return MAKE[type]; } float reach() const { return mk().kx + .1f; } // reach: how far the nose stands ahead
  static void shapes() { for (int i = 0; i < CRAFTS; i++) hulls[i].build(MAKE[i]); }
  void init(int course = 0) { tr.build(course); shapes(); restart(); }
  void restart() { mode = COUNT; mt = 0; s = tr.L-30; x = 0; v = yaw = psi = back = steer = skim = boost = burst = brk = 0; h = .42f; hv = 0; charge = .4f; health = 1; lap = 0; lapT = lastLap = 0; lastPad = -1; dirty = held = false; camX = camYaw = camLean = camV = blast = 0; hitAt = sparkT = -9; shell = shove = draft = ride = 0; wait = again = false; H = 1; rol = pit = 0; settle(); camH = H; }
  Pose pose() const { return {s, x, H, yaw, pit, rol}; }
  Pt point(V3 local, const Pose &q, const Frame &f) const { V3 a = turnCraft(split(local, brk), q); float lx = q.x + a.x - .5f*f.k*a.z*a.z; return {lx, q.H + a.y - .5f*f.ddy*a.z*a.z + lx*f.dbank*a.z, a.z}; }
  void settle() { Frame f = tr.frame(s); Pose q = pose(); q.H = 0; float lo = 99; for (int i = 0; i < hl().n; i++) lo = minf(lo, point(hl().p[i], q, f).up); H = h - lo; } // lift until the lowest point has the wanted clearance
  void sparks(float sx, float sh, float size) { spark = {s, sx, sh}; sparkT = t; sparkSize = size; }
  float kmh() const { return v*6; }

  void step(float dt, const Input &in) { t += dt; mt += dt; bool press = in.surge && !held; held = in.surge; if (mode == COUNT) { if (mt > 3) { mode = RUN; events |= EV_GO; v = 22; } settle(); } else if (mode == RUN) drive(dt, in, press); else tumble(dt); camera(dt); }
  void drive(float dt, const Input &in, bool press) {
    Frame f = tr.frame(s); lapT += dt; bool air = h > 1.15f; float grip = air ? 1.0f : 5.5f - 1.4f*maxf(boost, burst);
    steer += (clampf(in.steer, -1, 1) - steer)*minf(1, dt*13); skim += ((in.skim && !air ? 1.f : 0.f) - skim)*minf(1, dt*7); boost = maxf(0, boost - dt/1.5f); burst = maxf(0, burst - dt/2.2f);
    bool fullWas = charge >= 1; if (skim > .5f && in.skim) charge = minf(1, charge + dt*.17f*mk().charge); if (charge >= 1 && !fullWas) events |= EV_FULL;
    if (press && charge >= 1) { charge = 0; events |= EV_SURGE; if (in.kind == 1) events |= EV_SWELL; else if (in.kind == 2) { shell = 12; events |= EV_SHELL; } else burst = 1; } shell = maxf(0, shell - dt);
    float push = maxf(boost, burst), bend = 11*(1/mk().turn - 1)*minf(2.2f, f.k*f.k*12100), top = (64*mk().top + 8*skim + 34*minf(1, push*1.6f) - bend)*pace + 6*draft + 5*ride; v += (top - v)*minf(1, dt*(v < top ? (push > .05f ? 3.2f : .75f + .6f*ride)*mk().pick : 1.0f)); // slow turners scrub off speed in bends, quick ones keep it
    if (v > capV) v = maxf(capV, v - 34*dt);
    // steering turns the nose; the path follows the nose as fast as the grip allows, and slipping sideways costs speed
    float turn = wheel(), bite = .55f*steer + .45f*steer*fabsf(steer), sd = v*cosf(psi)/maxf(.5f, 1 - x*f.k), kk = f.k*sd*(1 - tune.help);
    yaw += (turn*bite - kk - yaw*1.5f*(1 - fabsf(steer)))*dt; psi += (grip*(yaw - psi) - (air ? f.k*sd : kk) + (air ? 0 : f.bank*.10f))*dt; if (back > 0) { back -= dt; yaw += (backTo - yaw)*minf(1, dt*14); } yaw = clampf(yaw, -.6f, .6f); psi = clampf(psi, -.5f, .5f); v -= fabsf(yaw - psi)*16*dt;
    float sw = tr.swellAt(s)*skim; if (sw > 0) { float ph = s*.16f - t*2.2f; psi += sw*.42f*sinf(ph)*dt; hv += sw*7*cosf(ph*2)*dt; } // swells washing over the road shove a low craft
    if (shove > 0) { shove -= dt; x += shoveTo*9*dt; v = 14; psi = yaw = shoveTo*.05f; if ((x - shoveX)*shoveTo > tr.WR + 2.6f) shove = 0; } else { s += sd*dt; x += v*sinf(psi)*dt; } // a shell bounces the craft off wreckage and round it
    // hover: a cushion holds the craft at its height; over a sharp crest the road drops away faster than the cushion can pull
    float want = .42f - .27f*skim, a = 62*(want - h) - 11*hv; a = h < 1.0f ? clampf(a, -21, 200) : -21; hv += (a - f.ddy*v*v)*dt; h += hv*dt; if (h < .06f) { if (hv < -6) { events |= EV_LAND; sparks(x, .1f, .3f); v *= .97f; } h = .06f; hv = maxf(0, -hv*.2f); }
    rol += (clampf(steer*.34f + (yaw - psi)*.5f, -.5f, .5f) - rol)*minf(1, dt*8); pit += (clampf(hv*.03f, -.12f, .16f) + .02f*push - pit)*minf(1, dt*7); settle();
    { float on = !air && tr.inCur(s) > .3f && fabsf(x - tr.curX(s, tide)) < tr.CURW + .45f ? 1 : 0; ride += (on - ride)*minf(1, dt*(on > ride ? 5 : 2.5f)); } // riding the current band
    // boost strips
    for (int i = 0; i < tr.pad.n; i++) { float d = tr.gap(tr.pad[i].s, s); if (d < tr.PADL && fabsf(x - tr.pad[i].x) < tr.PADW + .5f && !air) { if (lastPad != i || boost < .5f) { events |= EV_PAD; health = minf(1, health + .08f); lastPad = i; } boost = 1; } }
    if (s >= tr.L && again) { s -= tr.L; lap++; again = false; } else if (s >= tr.L) { s -= tr.L; if (lap > 0) { lastLap = lapT; if (bestLap <= 0 || lapT < bestLap) bestLap = lapT; } lap++; lapT = 0; events |= EV_LAP; }
    f = tr.frame(s); int sg = x < 0 ? -1 : 1; float room = tr.railIn(s - 3, sg) > 0 ? tr.railIn(s, sg) : 0;
    if (room > 25 && fabsf(x) > f.w + .25f) return leave(FALL);
    rails(f, true); wreckage(f); settle(); }
  float wheel() const { return 1.12f*tune.sens*(1 - .28f*skim)*(1 + (mk().turn - 1)*.6f); }
  void hurt(float d) { d /= mk().tough; if (shell > 0) { if (d >= .09f) { shell = 0; events |= EV_BLOCK; } return; } health -= d; if (health <= 0) leave(WRECK); }
  void shift(float d) { if (mode == WRECK) { s = clampf(s + d, 0, tr.L - .01f); return; } s += d; if (s < 0) { s += tr.L; lap--; again = true; } else if (s >= tr.L) { s -= tr.L; lap++; again = false; } } // moved along the road by contact, even back over the line
  float over(const Frame &f) const { if (fabsf(x) < f.w - 4.4f && mode == RUN) return 0; float a = 0, b = 0; Pose q = pose(); for (int i = 0; i < hl().n; i++) { Pt p = point(hl().p[i], q, f); float m = tr.half(s + p.f) - .18f; if (p.x > 0) a = maxf(a, p.x - m - flareAt(p.f, 1)); else b = maxf(b, -p.x - m - flareAt(p.f, -1)); }
    return b - a; }
  void rails(const Frame &f, bool pain) { float push = over(f); if (push == 0) return; float g = signf(push), hit = maxf(0, -g*v*sinf(psi)); x += push;
    if (hit > 0) { psi = g*minf(.09f, fabsf(psi)*.45f); if (yaw*g < .03f) { back = .16f; backTo = g*.03f; } v -= hit*.55f; }
    v = maxf(12, v - 5/120.f); if (hit > 2.2f && pain) { knocks++; events |= EV_RAIL; sparks(x - g*2.2f, .5f, clampf(hit*.05f, .25f, .7f)); hurt(.010f*hit); } }
  float flareAt(float df, int sg) const { float r = tr.railIn(s + df, sg); return r > 0 ? tr.flare(s + df, sg) : 0; }
  void wreckage(const Frame &f) { if (mode != RUN) return;
    for (auto &w : tr.wreck) { float d = ahead(w, f); if (fabsf(d) > 7) continue; Pose q = pose(); bool body = false, any = false; float far = 0, sg = -signf(w.x);
      for (int i = 0; i < hl().n; i++) { Pt p = point(hl().p[i], q, f); float dz = p.f - d, ex = p.x - w.x, r2 = tr.WR*tr.WR - dz*dz; if (r2 <= 0 || p.up > 1.9f) continue; float r = sqrtf(r2); if (fabsf(ex) < r) { any = true; if (fabsf(hl().p[i].x) < 1) body = true; } far = maxf(far, sg > 0 ? w.x + r - p.x : p.x - w.x + r); }
      if (!any) continue; if (body) { for (int e = 0; e < 60 && touches(w); e++) s -= .1f; if (shell > 0) { shell = 0; events |= EV_BLOCK; shove = .7f; shoveTo = sg; shoveX = w.x; sparks(x, .7f, .8f); return; } return leave(WRECK); }
      x += sg*(far + .02f); psi = sg*.05f; back = .16f; backTo = sg*.04f; if (t - hitAt > .5f) { hitAt = t; v *= .72f; knocks++; events |= EV_KNOCK; sparks(x - sg*2.1f, .6f, .6f); hurt(.18f); if (mode != RUN) return; } } }
  float ahead(const Spot &w, const Frame &f) const { return tr.near(s, w.s)*(1 - w.x*f.k); } // real metres in the wreckage's own lane: shorter inside a bend, longer outside
  bool touches(const Spot &w, float extra = 0) const { Frame f = tr.frame(s); Pose q = pose(); float d = ahead(w, f); for (int i = 0; i < hl().n; i++) { Pt p = point(hl().p[i], q, f); float dz = p.f - d, ex = p.x - w.x; if (dz*dz + ex*ex < (tr.WR+extra)*(tr.WR+extra) && p.up < 1.9f+extra) return true; } return false; }
  float beside(const Spot &w) const { Frame f = tr.frame(s); Pose q = pose(); float d = ahead(w, f), far = 0, sg = -signf(w.x); bool any = false; for (int i = 0; i < hl().n; i++) { Pt p = point(hl().p[i], q, f); float dz = p.f - d, r2 = tr.WR*tr.WR - dz*dz; if (r2 <= 0 || p.up > 1.9f) continue; float r = sqrtf(r2); if (fabsf(p.x - w.x) < r) any = true; far = maxf(far, sg > 0 ? w.x + r - p.x : p.x - w.x + r); } return any ? far : 0; } // sideways room needed to clear wreckage
  void leave(Mode m) { mode = m; mt = 0; side = x < 0 ? -1 : 1; vs = m == FALL ? v*.55f : v*.35f; vx = m == FALL ? side*clampf(fabsf(v*sinf(psi)), 6.5f, 12) : crowd ? signf(x)*3 : signf(-x)*2; shove = 0; shell = 0; vh = m == FALL ? 2.2f : 5; seenS = s; seenX = x; boost = burst = ride = 0; skim = 0; sank = clear = false; dirty = true; health = m == WRECK ? 0 : health; if (m == FALL) { falls++; events |= EV_FALL; } else { wrecks++; events |= EV_WRECK; sparks(x, .8f, 1.1f); } }
  void tumble(float dt) { lapT += dt; v = maxf(0, v - 60*dt); Frame f = tr.frame(s); bool sea = mode == FALL; vh -= (sea ? 13 : 12)*dt; vs *= 1 - dt*(sea ? .9f : 2.2f); s = tr.wrap(s + vs*dt); x += vx*dt; H += vh*dt; f = tr.frame(s);
    if (sea) { rol += side*1.7f*dt; pit -= .5f*dt; yaw *= 1 - dt; float in = 99, up = 0; Pose q = pose(); for (int i = 0; i < hl().n; i++) { Pt p = point(hl().p[i], q, f); float o = p.x*side - tr.half(s + p.f); in = minf(in, o); if (o < .4f) up = maxf(up, .05f - p.up); }
      if (in > .4f) clear = true; if (clear) { float need = tr.railIn(s, side) > 12 ? .4f : 1.1f + tr.flare(s, side); if (in < need) x += side*minf(need - in, 14*dt); } else if (up > 0) { H += up; vh = maxf(vh, 0); }
      if (tr.world(s, x, H).y < .2f && !sank) { sank = true; events |= EV_SPLASH; sparks(x, H, 1); vx *= .1f; vs *= .15f; vh = -2.4f; } if (sank) vh = maxf(vh, -2.6f); }
    else { brk = 1 - expf(-mt*2.1f); rol *= 1 - 3*dt; pit *= 1 - 3*dt; vx *= 1 - dt; for (int e = 0; e < 2; e++) { float a = 0, b = 0, up = 0; Pose q = pose(); for (int i = 0; i < hl().n; i++) { Pt p = point(hl().p[i], q, f); float m = tr.half(s + p.f) - .18f; a = maxf(a, p.x - m); b = maxf(b, -p.x - m); up = maxf(up, .04f - p.up); } if (a > 0 || b > 0) { x += a > 0 && b > 0 ? (b-a)*.5f : b-a; vx *= -.3f; } if (up > 0) { H += up; vh = vh < -1.5f ? -vh*.3f : maxf(0, vh); } }
      for (auto &w : tr.wreck) if (fabsf(tr.near(s, w.s)) < 8) { float o = beside(w); if (o > 0 && o < .35f) { x -= signf(w.x)*(o + .02f); vx = 0; } for (int e = 0; e < 60 && touches(w, .10f); e++) { s = tr.wrap(s - .1f); vs = 0; } } }
    if (mt > (sea ? 2.7f : 2.4f) && !wait) recover(); }
  float spot() const { float q = s; for (auto &w : tr.wreck) { float d = tr.near(q, w.s); if (d > -9 && d < 42) q = tr.wrap(w.s + 9); } for (int g = -1; g < 2; g += 2) { float r = tr.railIn(q, g); if (r > 0 && !crowd) q = tr.wrap(q + r + 2); } return q; } // where it will come back
  void recover() { if (health <= 0) health = 1; mode = RUN; mt = 0; brk = 0; x = 0; yaw = psi = back = steer = rol = pit = hv = 0; h = .42f; v = crowd ? 42 : 26; s = spot(); if (s < seenS - tr.L/2) { lap++; lastLap = lapT; if (lap > 1 && (bestLap <= 0 || lapT < bestLap)) bestLap = lapT; lapT = 0; events |= EV_LAP; } camX = 0; camYaw = 0; settle(); camH = H; }

  // ---- the camera: low and close, lags a little, leans into bends, and a boost pulls it back and widens the view
  void camera(float dt) { float e = maxf(boost, burst)*tune.glow; blast += (e*e*(3 - 2*e) - blast)*minf(1, dt*7); camV += ((mode == RUN ? v : 0) - camV)*minf(1, dt*3); if (mode != RUN && mode != COUNT) return; camX += (x - camX)*minf(1, dt*9); camH += (H - camH)*minf(1, dt*9); camYaw += (yaw - camYaw)*minf(1, dt*5); camLean += (steer - camLean)*minf(1, dt*5); }
  struct Cam { V3 eye, at, up; float foc; };
  Cam view() const { Cam c; float j = tune.shake*(.006f + .035f*blast)*(camV/64);
    if (mode == FALL || mode == WRECK) { float e = 1 - expf(-mt*2), a = mode == FALL ? side*e*1.5f : -side*e*2.0f; c.eye = tr.world(seenS - 5.5f, clampf(seenX*.7f, -5, 5) + a, 2.8f + e*1.4f); c.at = tr.world(s, x, maxf(H, -4.f)); V3 d = c.at - c.eye; float l = sqrtf(dot(d, d)); if (l > 26) c.eye = c.eye + d*((l-26)/l); c.up = {0, 1, 0}; c.foc = 1.35f; return c; }
    float fast = clampf(camV/64, 0, 1.6f); c.eye = tr.world(s - 6.2f - .8f*blast, camX*.86f - camYaw*2.2f + sinf(t*47)*j, 1.65f + camH*.75f - skim*.30f - .30f*blast + sinf(t*61)*j); c.at = tr.world(s + 15, camX*.80f + camYaw*4.5f, .75f + .2f*sinf(t*39)*j);
    Frame f = tr.frame(s - 3); V3 r = norm(cross({0,1,0}, c.at - c.eye)), u = norm(V3{0,1,0} + f.B*2.2f); c.up = norm(u + r*(camLean*.10f)); c.foc = 1.36f - .14f*fast - .06f*skim - .24f*blast; return c; }

  // ---- a simple driver for tests and for the attract mode
  float want = 0; Input drive() { if (mode != RUN) return Input(); goal(); return follow(); }  void goal() { float look = maxf(26, v*.75f); Frame f = tr.frame(s + look*.8f); want = clampf(f.k*260, -2.6f, 2.6f); if (tr.inCur(s + v*.5f) > 0) want = tr.curX(s + v*.5f, tide + .5f);
    for (auto &p : tr.pad) { float d = tr.near(s, p.s); if (d > -12 && d < 85) want = p.x; } for (auto &w : tr.wreck) { float d = tr.near(s, w.s); if (d > -6 && d < 110 && fabsf(want - w.x) < 5.2f) want = -signf(w.x)*2.2f; }
  }  Input follow() { Input in; if (mode != RUN) return in; float kk = tr.frame(s + v*.14f).k*v*(1 - tune.help), goal = clampf((want - x)*.030f, -.13f, .13f), rate = (goal - psi)*3.2f + kk, turn = wheel(), b = clampf(rate/turn, -1, 1), a = fabsf(b); in.steer = signf(b)*(-.55f + sqrtf(.3025f + 1.8f*a))/.9f;
    float bend = maxf(fabsf(tr.frame(s + 20).k), fabsf(tr.frame(s + 70).k)); in.skim = bend < .0055f && charge < 1 && tr.swellAt(s + 20) <= 0; in.surge = charge >= 1 && bend < .004f && boost < .1f && ((int)(t*4)&1); return in; }
};
