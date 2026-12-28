// The calls the Swift side makes into main.cpp. They match the native methods of MainActivity.java one for one.
#pragma once
#include <stdbool.h>
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
int32_t sw_begin(void *layer, const char *bundle); // the CAMetalLayer to draw into, and the folder with the shaders and models; waits for the old thread, so not from the main thread
void sw_halt(int32_t who);                         // also waits
void sw_input(float steer, bool skim, bool surge, int32_t kind, float slow);
void sw_tune(float a, float b, float c, float g);
void sw_sound(bool on);
void sw_sound_reset(void);                         // the output has to be opened again
void sw_levels(float music, float fx, bool quiet);
void sw_awake(void);
void sw_heat(int32_t h);
void sw_camera(int32_t c);
void sw_pause(bool p);
void sw_autopilot(bool p);
void sw_effects(int32_t bits, float blur);
void sw_command(int32_t c);
void sw_best(int32_t course, float best);
int32_t sw_state(float *out96);                    // fills 96 numbers, returns the events since the last call
void sw_map(float *xz, int32_t points);
void sw_setup(bool race, int32_t level, int32_t course, int32_t craft, const char *dir);
#ifdef __cplusplus
}
#endif
