// Emscripten entry point for Linux DOOM 1.10 embedded in Garlic.
// Based on the original i_main.c (id Software, DOOM Source Code License).

#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

#include "doomdef.h"
#include "m_argv.h"
#include "d_main.h"

static char *single_args[] = { "doom", NULL };
static char *pwad_args[] = { "doom", "-file", "/doom/pwad.wad", NULL };

int main(int argc, char **argv)
{
    (void)argc;
    (void)argv;

    // IdentifyVersion() and M_SaveDefaults() use these paths inside MEMFS.
    setenv("HOME", "/doom", 1);
    setenv("DOOMWADDIR", "/doom", 1);

    if (!access("/doom/pwad.wad", R_OK)) {
        myargc = 3;
        myargv = pwad_args;
    } else {
        myargc = 1;
        myargv = single_args;
    }

    D_DoomMain();
    return 0;
}
