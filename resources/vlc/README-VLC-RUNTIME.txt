Lumina Media Player — Optional Bundled Windows VLC Runtime Folder
=================================================================

Place a 64-bit Windows libVLC runtime here if you want the Windows installer
(Lumina Media Player-Setup-1.0.0-x64.exe) to bundle VLC out of the box:

  resources/vlc/
    libvlc.dll
    libvlccore.dll
    plugins/          (libVLC codec, demuxer, and audio/video plugins)
    COPYING.txt       (VLC GPL/LGPL license text)

Helper script (on a Windows build machine with VLC 64-bit installed):
  node scripts/stage-vlc-runtime.mjs "C:\Program Files\VideoLAN\VLC"

Licensing note:
- libVLC is licensed under GNU LGPLv2.1+ (full VLC plugins include GPLv2+ modules).
- Because Lumina dynamically loads libvlc.dll from this folder, end users can
  replace or upgrade the DLLs and plugins at any time.
- If this folder does not contain libvlc.dll, Lumina automatically detects an
  installed 64-bit VLC (C:\Program Files\VideoLAN\VLC) or lets the user select
  a VLC folder in Preferences -> VLC Runtime.
