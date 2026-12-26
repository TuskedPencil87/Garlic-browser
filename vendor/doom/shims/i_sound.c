// Web Audio SFX shim for Linux DOOM 1.10 embedded in Garlic.
// Music calls are no-ops, matching Linux DOOM 1.10's dummy music backend.

#include <math.h>
#include <stdio.h>
#include <string.h>

#include "doomdef.h"
#include "doomstat.h"
#include "i_sound.h"
#include "sounds.h"
#include "w_wad.h"
#include "z_zone.h"

#include <emscripten.h>

EM_JS(void, doomAudioStart, (int handle, const void *pcm, int length, double rate, double gain, double pan, double speed), {
  const api = globalThis.garlicDoomAudio;
  if (api) api.start(handle, HEAPU8.subarray(pcm, pcm + length), rate, gain, pan, speed);
});

EM_JS(void, doomAudioStop, (int handle), {
  const api = globalThis.garlicDoomAudio;
  if (api) api.stop(handle);
});

EM_JS(int, doomAudioIsPlaying, (int handle), {
  const api = globalThis.garlicDoomAudio;
  return api ? (api.isPlaying(handle) ? 1 : 0) : 0;
});

EM_JS(void, doomAudioUpdate, (int handle, double gain, double pan, double speed), {
  const api = globalThis.garlicDoomAudio;
  if (api) api.update(handle, gain, pan, speed);
});

#ifdef SNDSERV
char *sndserver_filename = "sndserver";
#endif

static int next_handle = 1;

void I_InitSound(void)
{
    next_handle = 1;
}

void I_ShutdownSound(void)
{
    EM_ASM({
      const api = globalThis.garlicDoomAudio;
      if (api) api.stopAll();
    });
}

void I_UpdateSound(void)
{
}

void I_SubmitSound(void)
{
}

void I_SetChannels(void)
{
}

int I_GetSfxLumpNum(sfxinfo_t *sfx)
{
    char namebuf[9];
    sprintf(namebuf, "ds%s", sfx->name);
    return W_GetNumForName(namebuf);
}

static double sfx_gain(int vol)
{
    if (vol <= 0) return 0;
    return (double)vol / 15.0 * 0.45;
}

static double sfx_pan(int sep)
{
    double pan = ((double)sep - 128.0) / 128.0;
    if (pan < -1) pan = -1;
    if (pan > 1) pan = 1;
    return pan;
}

static double sfx_speed(int pitch)
{
    if (pitch <= 0) return 0.5;
    double speed = pow(2.0, ((double)pitch - 128.0) / 64.0);
    if (speed < 0.25) speed = 0.25;
    if (speed > 4.0) speed = 4.0;
    return speed;
}

int I_StartSound(int id, int vol, int sep, int pitch, int priority)
{
    (void)priority;
    if (id < 1 || id >= NUMSFX) return 0;

    sfxinfo_t *sfx = &S_sfx[id];
    if (sfx->lumpnum < 0) {
        sfx->lumpnum = I_GetSfxLumpNum(sfx);
    }
    if (sfx->lumpnum < 0) return 0;

    int length = W_LumpLength(sfx->lumpnum);
    if (length <= 8) return 0;

    byte *data = W_CacheLumpNum(sfx->lumpnum, PU_CACHE);
    if (!data) return 0;

    // DOOM sound lump header: 2 bytes format, 2 bytes sample rate (LE),
    // 4 bytes sample count (LE), followed by unsigned 8-bit PCM.
    int rate = data[2] | (data[3] << 8);
    if (rate < 4000 || rate > 48000) rate = 11025;

    int handle = next_handle++;
    if (next_handle > 100000) next_handle = 1;

    doomAudioStart(handle, data + 8, length - 8, (double)rate,
                   sfx_gain(vol), sfx_pan(sep), sfx_speed(pitch));
    return handle;
}

void I_StopSound(int handle)
{
    doomAudioStop(handle);
}

int I_SoundIsPlaying(int handle)
{
    return doomAudioIsPlaying(handle);
}

void I_UpdateSoundParams(int handle, int vol, int sep, int pitch)
{
    doomAudioUpdate(handle, sfx_gain(vol), sfx_pan(sep), sfx_speed(pitch));
}

void I_InitMusic(void)
{
}

void I_ShutdownMusic(void)
{
}

void I_SetMusicVolume(int volume)
{
    (void)volume;
}

void I_PauseSong(int handle)
{
    (void)handle;
}

void I_ResumeSong(int handle)
{
    (void)handle;
}

int I_RegisterSong(void *data)
{
    (void)data;
    return 0;
}

void I_PlaySong(int handle, int looping)
{
    (void)handle;
    (void)looping;
}

void I_StopSong(int handle)
{
    (void)handle;
}

void I_UnRegisterSong(int handle)
{
    (void)handle;
}
