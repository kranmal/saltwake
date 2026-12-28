// The phone's side of the sound: opens the output, feeds it from audio.h, and keeps going when headphones come and go.
#pragma once
#include <aaudio/AAudio.h>
#include "audio.h"
struct Sound {
  enum { MODE, PLACE, RACE, COURSE, CRAFT, OVER, V, H, SKIM, BOOST, STEER, DRAFT, TUBE, MT, SHELL, X, N0, N1 = N0+4, COUNT = N1+4 }; std::atomic<float> a[COUNT] = {}, music{1}, fx{1}; std::atomic<int> ev{0}; std::atomic<bool> menu{true}, quiet{false}, broken{false}; std::atomic<float> load{0}, peak{0}, rms{0}; std::atomic<int> low{0};
  AAudioStream *st = 0; bool want = false, made = false; au::Mixer mix; float bl[au::BL], br[au::BL]; int have = 0, xr = 0; std::mutex m;
  static aaudio_data_callback_result_t feed(AAudioStream *s, void *u, void *out, int32_t n) { ((Sound *)u)->fill(s, (float *)out, n); return AAUDIO_CALLBACK_RESULT_CONTINUE; }
  static void lost(AAudioStream *, void *u, aaudio_result_t) { ((Sound *)u)->broken = true; } // the output changed, for example headphones were plugged in; the game loop opens the new one
  void fill(AAudioStream *s, float *o, int n) {
#ifdef __aarch64__
    uint64_t c; asm volatile("mrs %0, fpcr" : "=r"(c)); asm volatile("msr fpcr, %0" :: "r"(c | 1ull << 24)); // very quiet tails are rounded to nothing instead of slowing down
#endif
    timespec t0, t1; clock_gettime(CLOCK_MONOTONIC, &t0); auto g = [&](int i) { return a[i].load(std::memory_order_relaxed); }; au::In in; in.mode = (int)g(MODE); in.place = (int)g(PLACE); in.race = (int)g(RACE); in.course = (int)g(COURSE); in.craft = (int)g(CRAFT); in.over = (int)g(OVER); in.v = g(V); in.h = g(H); in.skim = g(SKIM); in.boost = g(BOOST); in.steer = g(STEER); in.draft = g(DRAFT); in.tube = g(TUBE); in.mt = g(MT); in.shell = g(SHELL); in.x = g(X); for (int k = 0; k < 2; k++) in.n[k] = {g(N0+4*k), g(N0+4*k+1), g(N0+4*k+2), (int)g(N0+4*k+3)}; in.menu = menu; in.music = music; in.fx = fx; if (int e = ev.exchange(0)) mix.event(e, in);
    bool q = quiet; for (int i = 0; i < n; i++) { if (!have) { mix.block(in, bl, br); have = au::BL; } int k = au::BL-have--; o[2*i] = q ? 0 : bl[k]; o[2*i+1] = q ? 0 : br[k]; }
    clock_gettime(CLOCK_MONOTONIC, &t1); float used = (t1.tv_sec-t0.tv_sec)+(t1.tv_nsec-t0.tv_nsec)*1e-9f, l = used*au::SR/n; if (l > load) load = l; if (mix.count >= 48000) { peak = mix.peak; rms = sqrtf(mix.sum/(2*mix.count)); mix.peak = mix.sum = 0; mix.count = 0; }
    int x = AAudioStream_getXRunCount(s); if (x > xr) { low += x-xr; xr = x; int b = AAudioStream_getFramesPerBurst(s), z = AAudioStream_getBufferSizeInFrames(s); if (z+b <= AAudioStream_getBufferCapacityInFrames(s) && z < b*10) AAudioStream_setBufferSizeInFrames(s, z+b); } }
  void open() { if (!made) { mix.init(); made = true; } AAudioStreamBuilder *b; if (AAudio_createStreamBuilder(&b) != AAUDIO_OK) return; AAudioStreamBuilder_setPerformanceMode(b, AAUDIO_PERFORMANCE_MODE_LOW_LATENCY); AAudioStreamBuilder_setFormat(b, AAUDIO_FORMAT_PCM_FLOAT); AAudioStreamBuilder_setChannelCount(b, 2); AAudioStreamBuilder_setSampleRate(b, 48000); AAudioStreamBuilder_setUsage(b, AAUDIO_USAGE_GAME); AAudioStreamBuilder_setContentType(b, AAUDIO_CONTENT_TYPE_MUSIC); AAudioStreamBuilder_setDataCallback(b, feed, this); AAudioStreamBuilder_setErrorCallback(b, lost, this);
    aaudio_result_t r = AAudioStreamBuilder_openStream(b, &st); AAudioStreamBuilder_delete(b); if (r != AAUDIO_OK) { st = 0; __android_log_print(ANDROID_LOG_WARN, "saltwake", "no sound: %s", AAudio_convertResultToText(r)); return; } xr = 0; int q = AAudioStream_getFramesPerBurst(st); AAudioStream_setBufferSizeInFrames(st, q*4); r = AAudioStream_requestStart(st); __android_log_print(ANDROID_LOG_INFO, "saltwake", "sound on: %d Hz, burst %d, buffer %d, fast path %d, %s", AAudioStream_getSampleRate(st), q, AAudioStream_getBufferSizeInFrames(st), AAudioStream_getPerformanceMode(st) == AAUDIO_PERFORMANCE_MODE_LOW_LATENCY, AAudio_convertResultToText(r)); }
  void shut() { if (st) { AAudioStream_requestStop(st); AAudioStream_close(st); st = 0; } }
  void set(bool on) { std::lock_guard<std::mutex> l(m); if (on == want) return; want = on; if (on) open(); else shut(); }
  void mend() { if (!broken.exchange(false)) return; std::lock_guard<std::mutex> l(m); shut(); if (want) open(); }
  void tell(Race &r, bool paused) { Sim &s = r.c[0]; auto p = [&](int i, float v) { a[i].store(v, std::memory_order_relaxed); }; Track &t = Sim::tr; p(MODE, s.mode); p(PLACE, r.place); p(RACE, r.race); p(COURSE, r.course); p(CRAFT, s.type); p(OVER, r.over); p(V, s.v); p(H, s.h); p(SKIM, s.skim); p(BOOST, std::max(s.boost, s.burst)); p(STEER, s.steer); p(DRAFT, std::max(s.draft, s.ride*.8f)); p(TUBE, t.inTube(s.s)); p(MT, s.mt); p(SHELL, s.shell); p(X, s.x); menu = paused;
    float best[2] = {70, 70}, q[2][4] = {{0,0,0,-1},{0,0,0,-1}}; auto look = [&](float at, float x, float v, int kind) { float d = t.near(s.s, at), z = fabsf(d); int k = z < best[0] ? 0 : z < best[1] ? 1 : 2; if (k > 1) return; if (!k) { best[1] = best[0]; memcpy(q[1], q[0], 16); } best[k] = z; q[k][0] = d; q[k][1] = x-s.x; q[k][2] = v; q[k][3] = kind; };
    if (r.race) { for (int i = 1; i < r.N; i++) if (r.c[i].mode == RUN) look(r.c[i].s, r.c[i].x, r.c[i].v, r.c[i].type); for (int i = 0; i < r.NG; i++) look(r.g[i].s, r.g[i].x, r.g[i].v, 4); } for (int k = 0; k < 2; k++) for (int j = 0; j < 4; j++) p(N0+4*k+j, q[k][j]); }
};
static Sound gSound;
