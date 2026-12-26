// Emscripten video/input shim for Linux DOOM 1.10 embedded in Garlic.
// The 320x200 indexed framebuffer and 768-byte palette are read directly by
// doom-loader.js, which renders them onto a canvas and forwards input events.

#include <string.h>

#include "doomdef.h"
#include "d_event.h"
#include "d_main.h"
#include "i_video.h"
#include "v_video.h"

#include <emscripten.h>

EM_JS(void, garlic_doom_frame_ready, (void), {
  if (globalThis.garlicDoomUI && globalThis.garlicDoomUI.onFrame) {
    globalThis.garlicDoomUI.onFrame();
  }
});

static byte doom_palette[768];

void I_StartTic(void)
{
    // Input events arrive asynchronously via I_PostKey / I_PostMouse.
}

void I_InitGraphics(void)
{
}

void I_ShutdownGraphics(void)
{
}

void I_SetPalette(byte *palette)
{
    memcpy(doom_palette, palette, 768);
}

void I_UpdateNoBlit(void)
{
}

void I_FinishUpdate(void)
{
    garlic_doom_frame_ready();
}

void I_ReadScreen(byte *scr)
{
    memcpy(scr, screens[0], SCREENWIDTH * SCREENHEIGHT);
}

int I_GetFramebuffer(void)
{
    return (int)(long)screens[0];
}

int I_GetPalette(void)
{
    return (int)(long)doom_palette;
}

void I_PostKey(int down, int code)
{
    event_t event;
    event.type = down ? ev_keydown : ev_keyup;
    event.data1 = code;
    event.data2 = 0;
    event.data3 = 0;
    D_PostEvent(&event);
}

void I_PostMouse(int buttons, int dx, int dy)
{
    event_t event;
    event.type = ev_mouse;
    event.data1 = buttons;
    event.data2 = dx;
    event.data3 = dy;
    D_PostEvent(&event);
}
