// What main.cpp needs from an iPhone instead of from Android: logging, files of the app, worker threads and the Vulkan surface (MoltenVK).
#pragma once
#include <cstdio>
#include <functional>
#include <pthread.h>
#include <pthread/qos.h>
#include <CoreFoundation/CoreFoundation.h>
#define VK_USE_PLATFORM_METAL_EXT
#include <vulkan/vulkan.h>
#define LOG(...) do { fprintf(stderr, "saltwake: "); fprintf(stderr, __VA_ARGS__); fputc('\n', stderr); } while (0)
// std::thread gives only 512 KB of stack here, which the shader compiler and the course builder can use up
class Worker {
  pthread_t t{}; bool on = false;
public:
  Worker() = default;
  template <class F> explicit Worker(F f) { auto *g = new std::function<void()>(std::move(f)); pthread_attr_t a; pthread_attr_init(&a); pthread_attr_setstacksize(&a, 8<<20); pthread_attr_set_qos_class_np(&a, QOS_CLASS_USER_INTERACTIVE, 0);
    on = !pthread_create(&t, &a, [](void *p) -> void * { auto *g = (std::function<void()> *)p; (*g)(); delete g; return 0; }, g); pthread_attr_destroy(&a); if (!on) { delete g; throw 3; } }
  Worker(Worker &&o) noexcept : t(o.t), on(o.on) { o.on = false; } Worker &operator=(Worker &&o) noexcept { if (on) std::terminate(); t = o.t; on = o.on; o.on = false; return *this; }
  ~Worker() { if (on) std::terminate(); }
  bool joinable() const { return on; } void join() { pthread_join(t, 0); on = false; }
};
