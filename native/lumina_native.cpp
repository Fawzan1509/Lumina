/**
 * Lumina Media Player — Native C++17 Performance Core
 *
 * Eliminates HTML/JS overhead for the hottest media paths:
 *  1. Zero-MJPEG libVLC I420 (YUV 4:2:0) triple-buffered video callback engine:
 *     - Hooks libvlc_video_set_format_callbacks & libvlc_video_set_callbacks on
 *       libVLC's native decoder thread with zero heap allocation per frame.
 *     - Outputs planar I420 directly so libVLC skips CPU YUV->RGB conversion
 *       and skips MJPEG software re-encoding completely.
 *     - Computes 4-corner BT.709 Ambient Light RGB palette in C++ (<0.05 ms).
 *  2. High-speed C++17 std::filesystem recursive local media directory scanner.
 *  3. Zero-allocation C++ binary container magic-byte header prober.
 *
 * Exports a stable C ABI loaded in-process via koffi (no Electron N-API ABI lock-in).
 */

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <mutex>
#include <string>
#include <vector>

#if defined(_WIN32)
  #ifndef NOMINMAX
    #define NOMINMAX
  #endif
  #include <windows.h>
  #define LUMINA_EXPORT extern "C" __declspec(dllexport)
#else
  #include <dlfcn.h>
  #define LUMINA_EXPORT extern "C" __attribute__((visibility("default")))
#endif

namespace fs = std::filesystem;

namespace {

// libVLC callback typedefs matching <vlc/libvlc_media_player.h>
using libvlc_video_lock_cb = void* (*)(void* opaque, void** planes);
using libvlc_video_unlock_cb = void (*)(void* opaque, void* picture, void* const* planes);
using libvlc_video_display_cb = void (*)(void* opaque, void* picture);
using libvlc_video_format_cb = unsigned (*)(void** opaque,
                                            char* chroma,
                                            unsigned* width,
                                            unsigned* height,
                                            unsigned* pitches,
                                            unsigned* lines);
using libvlc_video_cleanup_cb = void (*)(void* opaque);

using fn_libvlc_video_set_callbacks = void (*)(void* mp,
                                               libvlc_video_lock_cb lock,
                                               libvlc_video_unlock_cb unlock,
                                               libvlc_video_display_cb display,
                                               void* opaque);
using fn_libvlc_video_set_format_callbacks = void (*)(void* mp,
                                                      libvlc_video_format_cb setup,
                                                      libvlc_video_cleanup_cb cleanup);

struct I420FrameSlot {
  std::vector<uint8_t> data;
  uint32_t width = 0;
  uint32_t height = 0;
  uint32_t ySize = 0;
  uint32_t uvSize = 0;
  uint64_t seq = 0;
  uint8_t ambientRgb[12] = {24, 34, 58, 30, 42, 66, 22, 32, 54, 28, 38, 60};
};

inline uint8_t clampByte(int v) {
  return static_cast<uint8_t>(v < 0 ? 0 : (v > 255 ? 255 : v));
}

inline void yuvToRgbBt709(uint8_t y, uint8_t u, uint8_t v, uint8_t& r, uint8_t& g, uint8_t& b) {
  const int c = static_cast<int>(y) - 16;
  const int d = static_cast<int>(u) - 128;
  const int e = static_cast<int>(v) - 128;
  const int yScaled = 298 * (c > 0 ? c : 0);
  r = clampByte((yScaled + 459 * e + 128) >> 8);
  g = clampByte((yScaled - 55 * d - 136 * e + 128) >> 8);
  b = clampByte((yScaled + 541 * d + 128) >> 8);
}

void computeAmbientPaletteI420(I420FrameSlot& slot) {
  const uint32_t w = slot.width;
  const uint32_t h = slot.height;
  if (w < 8 || h < 8 || slot.data.size() < slot.ySize + slot.uvSize * 2) return;

  const uint8_t* yPlane = slot.data.data();
  const uint8_t* uPlane = yPlane + slot.ySize;
  const uint8_t* vPlane = uPlane + slot.uvSize;
  const uint32_t uvW = w / 2;

  // Sample 4 quadrants (top-left, top-right, bottom-left, bottom-right)
  struct Box { uint32_t x0, x1, y0, y1; };
  const Box boxes[4] = {
    {0, w / 2, 0, h / 2},
    {w / 2, w, 0, h / 2},
    {0, w / 2, h / 2, h},
    {w / 2, w, h / 2, h},
  };

  const uint32_t stepX = std::max<uint32_t>(4, w / 32);
  const uint32_t stepY = std::max<uint32_t>(4, h / 18);

  for (int q = 0; q < 4; ++q) {
    uint64_t sumR = 0, sumG = 0, sumB = 0, count = 0;
    for (uint32_t y = boxes[q].y0; y < boxes[q].y1; y += stepY) {
      const uint32_t yRow = y * w;
      const uint32_t uvRow = (y >> 1) * uvW;
      for (uint32_t x = boxes[q].x0; x < boxes[q].x1; x += stepX) {
        const uint8_t Y = yPlane[yRow + x];
        const uint8_t U = uPlane[uvRow + (x >> 1)];
        const uint8_t V = vPlane[uvRow + (x >> 1)];
        uint8_t r, g, b;
        yuvToRgbBt709(Y, U, V, r, g, b);
        sumR += r;
        sumG += g;
        sumB += b;
        ++count;
      }
    }
    if (count > 0) {
      slot.ambientRgb[q * 3 + 0] = static_cast<uint8_t>(sumR / count);
      slot.ambientRgb[q * 3 + 1] = static_cast<uint8_t>(sumG / count);
      slot.ambientRgb[q * 3 + 2] = static_cast<uint8_t>(sumB / count);
    }
  }
}

struct NativeVlcFrameEngine {
  std::mutex mtx;
  I420FrameSlot slots[3];
  bool slotInUse[3] = {false, false, false};
  int readyIdx = 0;

  std::atomic<uint32_t> maxWidth{1920};
  std::atomic<uint32_t> maxHeight{1080};
  std::atomic<uint64_t> frameCounter{0};
  uint32_t configuredWidth = 0;
  uint32_t configuredHeight = 0;
  uint8_t lastAmbientRgb[12] = {24, 34, 58, 30, 42, 66, 22, 32, 54, 28, 38, 60};

  void allocateForDimensions(uint32_t w, uint32_t h) {
    // Ensure 4-byte aligned width and even height for I420 (YUV 4:2:0) & WebGL upload
    w = std::max<uint32_t>(16, w & ~3u);
    h = std::max<uint32_t>(16, h & ~1u);
    const uint32_t ySize = w * h;
    const uint32_t uvSize = (w / 2) * (h / 2);
    const uint32_t totalSize = ySize + uvSize * 2;

    std::lock_guard<std::mutex> lock(mtx);
    configuredWidth = w;
    configuredHeight = h;
    readyIdx = 0;
    for (int i = 0; i < 3; ++i) {
      slotInUse[i] = false;
      slots[i].width = w;
      slots[i].height = h;
      slots[i].ySize = ySize;
      slots[i].uvSize = uvSize;
      slots[i].seq = 0;
      slots[i].data.resize(totalSize, 0);
      // Neutral black YUV init (Y=16, U=128, V=128)
      std::memset(slots[i].data.data(), 16, ySize);
      std::memset(slots[i].data.data() + ySize, 128, uvSize * 2);
    }
  }

  void publishSlotLocked(int slotIdx) {
    if (slotIdx < 0 || slotIdx >= 3) return;
    I420FrameSlot& written = slots[slotIdx];
    if (written.data.empty()) return;

    const uint64_t nextSeq = frameCounter.fetch_add(1, std::memory_order_acq_rel) + 1;
    const bool sampleAmbient = (nextSeq == 1 || (nextSeq % 6) == 0);
    written.seq = nextSeq;
    if (sampleAmbient) {
      computeAmbientPaletteI420(written);
      std::memcpy(lastAmbientRgb, written.ambientRgb, 12);
    } else {
      std::memcpy(written.ambientRgb, lastAmbientRgb, 12);
    }
    readyIdx = slotIdx;
  }
};

unsigned vlcFormatCb(void** opaque,
                     char* chroma,
                     unsigned* width,
                     unsigned* height,
                     unsigned* pitches,
                     unsigned* lines) {
  auto* eng = static_cast<NativeVlcFrameEngine*>(*opaque);
  if (!eng || !width || !height || !pitches || !lines) return 0;

  uint32_t srcW = std::max<uint32_t>(16, *width);
  uint32_t srcH = std::max<uint32_t>(16, *height);
  const uint32_t capW = std::max<uint32_t>(320, eng->maxWidth.load(std::memory_order_relaxed));
  const uint32_t capH = std::max<uint32_t>(180, eng->maxHeight.load(std::memory_order_relaxed));

  // Scale down cleanly only when exceeding cap while preserving aspect ratio
  if (srcW > capW || srcH > capH) {
    const double scale = std::min(static_cast<double>(capW) / srcW,
                                  static_cast<double>(capH) / srcH);
    srcW = static_cast<uint32_t>(std::round(srcW * scale));
    srcH = static_cast<uint32_t>(std::round(srcH * scale));
  }

  srcW = std::max<uint32_t>(16, srcW & ~3u);
  srcH = std::max<uint32_t>(16, srcH & ~1u);

  // Request planar I420 directly so libVLC avoids CPU YUV->RGB conversion
  chroma[0] = 'I';
  chroma[1] = '4';
  chroma[2] = '2';
  chroma[3] = '0';

  *width = srcW;
  *height = srcH;
  pitches[0] = srcW;
  pitches[1] = srcW / 2;
  pitches[2] = srcW / 2;
  lines[0] = srcH;
  lines[1] = srcH / 2;
  lines[2] = srcH / 2;

  eng->allocateForDimensions(srcW, srcH);
  return 1;
}

void vlcCleanupCb(void* /*opaque*/) {
  // Buffers remain owned by NativeVlcFrameEngine until destroy()
}

void* vlcLockCb(void* opaque, void** planes) {
  auto* eng = static_cast<NativeVlcFrameEngine*>(opaque);
  if (!eng || !planes) return nullptr;

  std::lock_guard<std::mutex> lock(eng->mtx);
  int chosen = -1;
  // Pick a free slot that is neither currently displayed (readyIdx) nor locked
  for (int i = 0; i < 3; ++i) {
    if (i != eng->readyIdx && !eng->slotInUse[i]) {
      chosen = i;
      break;
    }
  }
  if (chosen < 0) {
    chosen = (eng->readyIdx + 1) % 3;
  }

  I420FrameSlot& slot = eng->slots[chosen];
  if (slot.data.empty()) return nullptr;
  eng->slotInUse[chosen] = true;
  planes[0] = slot.data.data();
  planes[1] = slot.data.data() + slot.ySize;
  planes[2] = slot.data.data() + slot.ySize + slot.uvSize;
  return reinterpret_cast<void*>(static_cast<uintptr_t>(chosen + 1));
}

void vlcUnlockCb(void* opaque, void* picture, void* const* /*planes*/) {
  auto* eng = static_cast<NativeVlcFrameEngine*>(opaque);
  if (!eng) return;

  std::lock_guard<std::mutex> lock(eng->mtx);
  const int slotIdx = static_cast<int>(reinterpret_cast<uintptr_t>(picture)) - 1;
  if (slotIdx >= 0 && slotIdx < 3) {
    eng->slotInUse[slotIdx] = false;
    // If no frame has been published yet since reset/start (e.g. initial frame or paused seek),
    // publish immediately so the viewport never stays black waiting for display timing.
    if (eng->slots[eng->readyIdx].seq == 0) {
      eng->publishSlotLocked(slotIdx);
    }
  }
}

void vlcDisplayCb(void* opaque, void* picture) {
  auto* eng = static_cast<NativeVlcFrameEngine*>(opaque);
  if (!eng) return;

  std::lock_guard<std::mutex> lock(eng->mtx);
  const int slotIdx = static_cast<int>(reinterpret_cast<uintptr_t>(picture)) - 1;
  if (slotIdx >= 0 && slotIdx < 3) {
    eng->slotInUse[slotIdx] = false;
    eng->publishSlotLocked(slotIdx);
  }
}

std::string toLowerAscii(std::string s) {
  for (char& c : s) {
    if (c >= 'A' && c <= 'Z') c = static_cast<char>(c - 'A' + 'a');
  }
  return s;
}

bool isSupportedMediaExt(const std::string& ext) {
  static const char* kExts[] = {
    ".mp4", ".m4v", ".mkv", ".avi", ".mov", ".webm", ".wmv", ".flv", ".ts", ".m2ts", ".ogv", ".mpg", ".mpeg",
    ".mp3", ".flac", ".wav", ".aac", ".m4a", ".ogg", ".opus", ".wma", ".aiff", ".alac", ".weba"
  };
  for (const char* k : kExts) {
    if (ext == k) return true;
  }
  return false;
}

void appendJsonEscaped(std::string& out, const std::string& s) {
  out.push_back('"');
  for (unsigned char c : s) {
    switch (c) {
      case '"':  out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\b': out += "\\b"; break;
      case '\f': out += "\\f"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default:
        if (c < 0x20) {
          char buf[8];
          std::snprintf(buf, sizeof(buf), "\\u%04x", c);
          out += buf;
        } else {
          out.push_back(static_cast<char>(c));
        }
    }
  }
  out.push_back('"');
}

} // namespace

// ============================================================================
// Public C ABI Exports
// ============================================================================

LUMINA_EXPORT const char* lumina_native_version() {
  return "lumina-cpp17-1.0.0";
}

LUMINA_EXPORT void* lumina_vlc_engine_create(uint32_t maxWidth, uint32_t maxHeight) {
  auto* eng = new NativeVlcFrameEngine();
  eng->maxWidth.store(std::clamp<uint32_t>(maxWidth ? maxWidth : 1920, 320, 3840));
  eng->maxHeight.store(std::clamp<uint32_t>(maxHeight ? maxHeight : 1080, 180, 2160));
  return eng;
}

LUMINA_EXPORT void lumina_vlc_engine_set_bounds(void* handle, uint32_t maxWidth, uint32_t maxHeight) {
  if (!handle) return;
  auto* eng = static_cast<NativeVlcFrameEngine*>(handle);
  eng->maxWidth.store(std::clamp<uint32_t>(maxWidth ? maxWidth : 1920, 320, 3840), std::memory_order_relaxed);
  eng->maxHeight.store(std::clamp<uint32_t>(maxHeight ? maxHeight : 1080, 180, 2160), std::memory_order_relaxed);
}

LUMINA_EXPORT int lumina_vlc_engine_attach(void* handle,
                                           void* libvlcMp,
                                           void* setCallbacksAddr,
                                           void* setFormatCallbacksAddr) {
  if (!handle || !libvlcMp || !setCallbacksAddr || !setFormatCallbacksAddr) return 0;
  auto setCbs = reinterpret_cast<fn_libvlc_video_set_callbacks>(setCallbacksAddr);
  auto setFmtCbs = reinterpret_cast<fn_libvlc_video_set_format_callbacks>(setFormatCallbacksAddr);
  // Register opaque handle via set_callbacks before setting format callbacks
  setCbs(libvlcMp, &vlcLockCb, &vlcUnlockCb, &vlcDisplayCb, handle);
  setFmtCbs(libvlcMp, &vlcFormatCb, &vlcCleanupCb);
  return 1;
}

LUMINA_EXPORT int lumina_vlc_engine_detach(void* handle,
                                           void* libvlcMp,
                                           void* setCallbacksAddr,
                                           void* setFormatCallbacksAddr) {
  if (!handle || !libvlcMp || !setCallbacksAddr || !setFormatCallbacksAddr) return 0;
  auto setCbs = reinterpret_cast<fn_libvlc_video_set_callbacks>(setCallbacksAddr);
  auto setFmtCbs = reinterpret_cast<fn_libvlc_video_set_format_callbacks>(setFormatCallbacksAddr);
  setCbs(libvlcMp, nullptr, nullptr, nullptr, nullptr);
  setFmtCbs(libvlcMp, nullptr, nullptr);
  return 1;
}

namespace {
bool resolveLibvlcVideoFns(const char* libvlcPath,
                           fn_libvlc_video_set_callbacks& outSetCbs,
                           fn_libvlc_video_set_format_callbacks& outSetFmtCbs) {
  outSetCbs = nullptr;
  outSetFmtCbs = nullptr;
#if defined(_WIN32)
  HMODULE mod = GetModuleHandleA("libvlc.dll");
  if (!mod && libvlcPath && libvlcPath[0]) {
    mod = GetModuleHandleA(libvlcPath);
  }
  if (!mod) return false;
  outSetCbs = reinterpret_cast<fn_libvlc_video_set_callbacks>(
      GetProcAddress(mod, "libvlc_video_set_callbacks"));
  outSetFmtCbs = reinterpret_cast<fn_libvlc_video_set_format_callbacks>(
      GetProcAddress(mod, "libvlc_video_set_format_callbacks"));
  return outSetCbs != nullptr && outSetFmtCbs != nullptr;
#else
  void* mod = nullptr;
  if (libvlcPath && libvlcPath[0]) {
    mod = dlopen(libvlcPath, RTLD_LAZY | RTLD_NOLOAD);
  }
  if (!mod) mod = RTLD_DEFAULT;
  outSetCbs = reinterpret_cast<fn_libvlc_video_set_callbacks>(
      dlsym(mod, "libvlc_video_set_callbacks"));
  outSetFmtCbs = reinterpret_cast<fn_libvlc_video_set_format_callbacks>(
      dlsym(mod, "libvlc_video_set_format_callbacks"));
  return outSetCbs != nullptr && outSetFmtCbs != nullptr;
#endif
}
} // namespace

LUMINA_EXPORT int lumina_vlc_engine_attach_libvlc(void* handle,
                                                  void* libvlcMp,
                                                  const char* libvlcPath) {
  if (!handle || !libvlcMp) return 0;
  fn_libvlc_video_set_callbacks setCbs = nullptr;
  fn_libvlc_video_set_format_callbacks setFmtCbs = nullptr;
  if (!resolveLibvlcVideoFns(libvlcPath, setCbs, setFmtCbs)) return 0;
  setCbs(libvlcMp, &vlcLockCb, &vlcUnlockCb, &vlcDisplayCb, handle);
  setFmtCbs(libvlcMp, &vlcFormatCb, &vlcCleanupCb);
  return 1;
}

LUMINA_EXPORT int lumina_vlc_engine_detach_libvlc(void* handle,
                                                  void* libvlcMp,
                                                  const char* libvlcPath) {
  if (!handle || !libvlcMp) return 0;
  fn_libvlc_video_set_callbacks setCbs = nullptr;
  fn_libvlc_video_set_format_callbacks setFmtCbs = nullptr;
  if (!resolveLibvlcVideoFns(libvlcPath, setCbs, setFmtCbs)) return 0;
  setCbs(libvlcMp, nullptr, nullptr, nullptr, nullptr);
  setFmtCbs(libvlcMp, nullptr, nullptr);
  return 1;
}

LUMINA_EXPORT int lumina_vlc_engine_reset(void* handle) {
  if (!handle) return 0;
  auto* eng = static_cast<NativeVlcFrameEngine*>(handle);
  std::lock_guard<std::mutex> lock(eng->mtx);
  for (int i = 0; i < 3; ++i) {
    eng->slotInUse[i] = false;
    eng->slots[i].seq = 0;
  }
  return 1;
}

LUMINA_EXPORT int lumina_vlc_engine_poll_meta(void* handle,
                                              uint64_t* outSeq,
                                              uint32_t* outWidth,
                                              uint32_t* outHeight,
                                              uint32_t* outByteSize,
                                              uint8_t* outAmbientRgb12) {
  if (!handle) return 0;
  auto* eng = static_cast<NativeVlcFrameEngine*>(handle);
  std::lock_guard<std::mutex> lock(eng->mtx);
  const I420FrameSlot& ready = eng->slots[eng->readyIdx];
  if (ready.seq == 0 || ready.data.empty()) return 0;

  if (outSeq) *outSeq = ready.seq;
  if (outWidth) *outWidth = ready.width;
  if (outHeight) *outHeight = ready.height;
  if (outByteSize) *outByteSize = static_cast<uint32_t>(ready.data.size());
  if (outAmbientRgb12) std::memcpy(outAmbientRgb12, ready.ambientRgb, 12);
  return 1;
}

LUMINA_EXPORT uint32_t lumina_vlc_engine_copy_frame(void* handle,
                                                    uint8_t* dstBuffer,
                                                    uint32_t dstCapacity,
                                                    uint64_t* outSeq) {
  if (!handle || !dstBuffer || dstCapacity == 0) return 0;
  auto* eng = static_cast<NativeVlcFrameEngine*>(handle);
  std::lock_guard<std::mutex> lock(eng->mtx);
  const I420FrameSlot& ready = eng->slots[eng->readyIdx];
  if (ready.seq == 0 || ready.data.empty() || ready.data.size() > dstCapacity) return 0;

  std::memcpy(dstBuffer, ready.data.data(), ready.data.size());
  if (outSeq) *outSeq = ready.seq;
  return static_cast<uint32_t>(ready.data.size());
}

LUMINA_EXPORT int lumina_vlc_engine_inject_test_i420(void* handle,
                                                     uint32_t width,
                                                     uint32_t height,
                                                     uint8_t yVal,
                                                     uint8_t uVal,
                                                     uint8_t vVal) {
  if (!handle) return 0;
  auto* eng = static_cast<NativeVlcFrameEngine*>(handle);
  const uint32_t targetW = std::max<uint32_t>(16, width & ~3u);
  const uint32_t targetH = std::max<uint32_t>(16, height & ~1u);
  if (eng->configuredWidth != targetW || eng->configuredHeight != targetH) {
    eng->allocateForDimensions(targetW, targetH);
  }
  void* planes[3] = {nullptr, nullptr, nullptr};
  void* pic = vlcLockCb(handle, planes);
  if (!pic || !planes[0] || !planes[1] || !planes[2]) return 0;

  const int slotIdx = static_cast<int>(reinterpret_cast<uintptr_t>(pic)) - 1;
  {
    std::lock_guard<std::mutex> lock(eng->mtx);
    I420FrameSlot& slot = eng->slots[slotIdx];
    std::memset(planes[0], yVal, slot.ySize);
    std::memset(planes[1], uVal, slot.uvSize);
    std::memset(planes[2], vVal, slot.uvSize);
  }
  vlcDisplayCb(handle, pic);
  return 1;
}

LUMINA_EXPORT void lumina_vlc_engine_destroy(void* handle) {
  if (!handle) return;
  delete static_cast<NativeVlcFrameEngine*>(handle);
}

/**
 * Native C++17 high-speed recursive directory media scanner.
 * Returns total bytes written (or required size negated if buffer too small).
 */
LUMINA_EXPORT int32_t lumina_scan_media_dir(const char* rootPath,
                                            uint32_t maxFiles,
                                            char* outJsonBuf,
                                            uint32_t outJsonCapacity) {
  if (!rootPath || !outJsonBuf || outJsonCapacity < 4) return -1;

  std::error_code ec;
  fs::path base = fs::u8path(rootPath);
  if (!fs::exists(base, ec) || !fs::is_directory(base, ec)) {
    std::memcpy(outJsonBuf, "[]", 3);
    return 2;
  }

  const uint32_t limit = maxFiles > 0 ? std::min<uint32_t>(maxFiles, 100000) : 25000;
  std::string json;
  json.reserve(16384);
  json.push_back('[');

  uint32_t count = 0;
  auto opts = fs::directory_options::skip_permission_denied;
  fs::recursive_directory_iterator it(base, opts, ec);
  fs::recursive_directory_iterator end;

  while (!ec && it != end && count < limit) {
    std::error_code entryEc;
    if (it->is_regular_file(entryEc) && !entryEc) {
      const fs::path p = it->path();
      const std::string ext = toLowerAscii(p.extension().u8string());
      if (isSupportedMediaExt(ext)) {
        const uint64_t fsize = it->file_size(entryEc);
        const auto ftime = it->last_write_time(entryEc);
        const auto sysTime = std::chrono::duration_cast<std::chrono::milliseconds>(
                               ftime.time_since_epoch())
                               .count();

        if (count > 0) json.push_back(',');
        json += "{\"path\":";
        appendJsonEscaped(json, p.u8string());
        json += ",\"name\":";
        appendJsonEscaped(json, p.filename().u8string());
        json += ",\"ext\":";
        appendJsonEscaped(json, ext);
        json += ",\"size\":";
        json += std::to_string(entryEc ? 0ULL : fsize);
        json += ",\"mtimeMs\":";
        json += std::to_string(sysTime);
        json.push_back('}');
        ++count;
      }
    }
    it.increment(ec);
  }

  json.push_back(']');

  if (json.size() + 1 > outJsonCapacity) {
    return -static_cast<int32_t>(json.size() + 1);
  }
  std::memcpy(outJsonBuf, json.data(), json.size() + 1);
  return static_cast<int32_t>(json.size());
}

/**
 * Native C++ fast binary container magic-byte detector.
 */
LUMINA_EXPORT int lumina_probe_container_fast(const char* filePath,
                                              char* outLabelBuf,
                                              uint32_t outCapacity) {
  if (!filePath || !outLabelBuf || outCapacity < 16) return 0;

  std::ifstream ifs(fs::u8path(filePath), std::ios::binary);
  if (!ifs.is_open()) return 0;

  uint8_t hdr[64] = {0};
  ifs.read(reinterpret_cast<char*>(hdr), sizeof(hdr));
  const std::streamsize n = ifs.gcount();
  if (n < 4) return 0;

  const char* label = "Unknown Media Container";
  if (hdr[0] == 0x1A && hdr[1] == 0x45 && hdr[2] == 0xDF && hdr[3] == 0xA3) {
    // EBML: check for "webm" vs "matroska" in header bytes
    bool isWebm = false;
    for (std::streamsize i = 4; i + 4 <= n; ++i) {
      if (std::memcmp(hdr + i, "webm", 4) == 0) {
        isWebm = true;
        break;
      }
    }
    label = isWebm ? "WebM (EBML)" : "Matroska (MKV)";
  } else if (n >= 12 && std::memcmp(hdr + 4, "ftyp", 4) == 0) {
    if (std::memcmp(hdr + 8, "qt  ", 4) == 0) label = "QuickTime (MOV)";
    else if (std::memcmp(hdr + 8, "M4A ", 4) == 0) label = "MPEG-4 Audio (M4A)";
    else label = "MPEG-4 (MP4)";
  } else if (n >= 12 && std::memcmp(hdr, "RIFF", 4) == 0 && std::memcmp(hdr + 8, "AVI ", 4) == 0) {
    label = "AVI (RIFF)";
  } else if (n >= 12 && std::memcmp(hdr, "RIFF", 4) == 0 && std::memcmp(hdr + 8, "WAVE", 4) == 0) {
    label = "WAV (RIFF PCM)";
  } else if (std::memcmp(hdr, "fLaC", 4) == 0) {
    label = "FLAC Lossless";
  } else if (std::memcmp(hdr, "OggS", 4) == 0) {
    label = "Ogg Container";
  } else if (std::memcmp(hdr, "ID3", 3) == 0 || (hdr[0] == 0xFF && (hdr[1] & 0xE0) == 0xE0)) {
    label = "MP3 (MPEG Audio)";
  } else if (std::memcmp(hdr, "FLV", 3) == 0) {
    label = "Flash Video (FLV)";
  } else if (hdr[0] == 0x47) {
    label = "MPEG-TS";
  }

  const size_t len = std::min<size_t>(std::strlen(label), outCapacity - 1);
  std::memcpy(outLabelBuf, label, len);
  outLabelBuf[len] = '\0';
  return 1;
}
