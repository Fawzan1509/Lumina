# Third-Party Licenses & Open-Source Notices

Lumina Media Player uses open-source libraries. Full license terms apply to each respective component listed below.

---

## 1. VideoLAN / libVLC Runtime (GNU LGPLv2.1+ & GNU GPLv2+)

Lumina dynamically loads `libvlc` (`libvlc.dll` and `libvlccore.dll`) at runtime via FFI (`koffi`) so playback runs inside Lumina's own desktop window.

- **libVLC Core Libraries (`libvlc.dll`, `libvlccore.dll`)**: Licensed under the **GNU Lesser General Public License v2.1 or later (LGPLv2.1+)** by the VideoLAN team.
- **VLC Plugins (`plugins/` directory)**: Standard desktop VLC distributions include both LGPLv2.1+ and **GNU General Public License v2 or later (GPLv2+)** decoder/demuxer plugins (such as certain FFmpeg/x264/x265 modules).
- **Dynamic Linking & User Replaceability**: Lumina never statically links libVLC. The runtime lives either in the unencrypted `resources/vlc/` directory next to the installed app or in the user's chosen VLC installation directory (`Preferences → VLC Runtime`). Users may freely replace, rebuild, or upgrade `libvlc.dll`, `libvlccore.dll`, and the `plugins/` folder with any ABI-compatible libVLC build.
- **Corresponding Source & Distribution**:
  - Official VLC / libVLC source code: <https://www.videolan.org/vlc/download-sources.html> and <https://code.videolan.org/videolan/vlc>
  - If you distribute a Lumina installer that bundles a pre-staged `resources/vlc/` runtime containing GPLv2+ plugins, you must accompany the distribution with the corresponding VLC license texts (`COPYING.txt` / `COPYING.LIB.txt`) and comply with GPLv2+/LGPLv2.1+ source-offer requirements for the bundled VLC version.
  - Alternatively, distribute Lumina without bundled VLC binaries so the app dynamically uses the user's locally installed VLC runtime (first-run setup in `Preferences → VLC Runtime`).

---

## 2. Koffi (MIT License)

- Project: <https://koffi.dev/>
- License: MIT License
- Used for native N-API C FFI loading of `libvlc.dll` and Win32 `kernel32.dll` (`GetSystemPowerStatus`) without requiring a local C++ compiler toolchain.

---

## 3. Electron & Chromium (MIT / BSD Licenses)

- Project: <https://www.electronjs.org/>
- License: MIT License (Electron) and BSD/open-source licenses (Chromium, V8, Node.js).

---

## 4. Application UI & Tooling Dependencies (MIT / ISC Licenses)

- **React & React DOM** — MIT License
- **Tailwind CSS** — MIT License
- **Lucide Icons** — ISC License
- **Vite & TypeScript** — MIT / Apache-2.0 Licenses
