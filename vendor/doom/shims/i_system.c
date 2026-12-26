// Emscripten system shim for Linux DOOM 1.10 embedded in Garlic.
// Replaces gettimeofday()/SIGINT/X11 shutdown with browser-safe equivalents.

#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "doomdef.h"
#include "m_misc.h"
#include "i_video.h"
#include "i_sound.h"
#include "d_net.h"
#include "g_game.h"
#include "i_system.h"

#include <emscripten.h>

EM_JS(void, doomNotifyError, (const char *message), {
  const text = UTF8ToString(message);
  if (globalThis.garlicDoomUI && globalThis.garlicDoomUI.onError) {
    globalThis.garlicDoomUI.onError(text);
  }
  console.error('[Garlic DOOM]', text);
});

EM_JS(void, doomNotifyQuit, (void), {
  emscripten_cancel_main_loop();
  if (globalThis.garlicDoomUI && globalThis.garlicDoomUI.onQuit) {
    globalThis.garlicDoomUI.onQuit();
  }
});

int doom_stopped = 0;
int mb_used = 6;

void I_Tactile(int on, int off, int total)
{
    (void)on;
    (void)off;
    (void)total;
}

ticcmd_t emptycmd;
ticcmd_t *I_BaseTiccmd(void)
{
    return &emptycmd;
}

int I_GetHeapSize(void)
{
    return mb_used * 1024 * 1024;
}

byte *I_ZoneBase(int *size)
{
    *size = mb_used * 1024 * 1024;
    return (byte *)malloc(*size);
}

int I_GetTime(void)
{
    static double basetime = 0;
    double now = emscripten_get_now();
    if (!basetime) basetime = now;
    return (int)((now - basetime) * TICRATE / 1000.0);
}

void I_StartFrame(void)
{
}

void I_Init(void)
{
    I_InitSound();
}

void I_Quit(void)
{
    D_QuitNetGame();
    I_ShutdownSound();
    I_ShutdownMusic();
    M_SaveDefaults();
    I_ShutdownGraphics();
    doom_stopped = 1;
    doomNotifyQuit();
}

void I_WaitVBL(int count)
{
    (void)count;
}

void I_BeginRead(void)
{
}

void I_EndRead(void)
{
}

byte *I_AllocLow(int length)
{
    byte *mem = (byte *)malloc(length);
    memset(mem, 0, length);
    return mem;
}

extern boolean demorecording;

void I_Error(char *error, ...)
{
    char buffer[1024];
    va_list argptr;

    va_start(argptr, error);
    vsnprintf(buffer, sizeof(buffer), error, argptr);
    va_end(argptr);

    if (demorecording) G_CheckDemoStatus();
    D_QuitNetGame();
    I_ShutdownGraphics();
    doom_stopped = 1;
    doomNotifyError(buffer);
    emscripten_cancel_main_loop();
    exit(-1);
}
