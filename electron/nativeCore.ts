/**
 * TypeScript FFI bridge to Lumina's compiled C++17 Native Performance Core
 * (`resources/native/lumina_native.dll` on Windows, `liblumina_native.so` on Linux,
 * `liblumina_native.dylib` on macOS).
 *
 * Loaded via koffi with a stable C ABI (zero Electron N-API version lock-in).
 * Automatically falls back gracefully when the native shared library is not built.
 */

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

export interface NativeCoreStatus {
  available: boolean;
  version: string | null;
  libraryPath: string | null;
  features: string[];
}

export interface NativeI420Frame {
  seq: number;
  width: number;
  height: number;
  i420: Uint8Array;
  ambientRgb: [number, number, number, number, number, number, number, number, number, number, number, number];
}

export interface NativeScannedFile {
  path: string;
  name: string;
  ext: string;
  size: number;
  mtimeMs: number;
}

interface NativeCoreBindings {
  lumina_native_version: () => string;
  lumina_vlc_engine_create: (maxW: number, maxH: number) => unknown;
  lumina_vlc_engine_set_bounds: (handle: unknown, maxW: number, maxH: number) => void;
  lumina_vlc_engine_attach_libvlc: (handle: unknown, mp: unknown, libvlcPath: string) => number;
  lumina_vlc_engine_detach_libvlc: (handle: unknown, mp: unknown, libvlcPath: string) => number;
  lumina_vlc_engine_reset: (handle: unknown) => number;
  lumina_vlc_engine_poll_meta: (
    handle: unknown,
    outSeq: BigUint64Array,
    outWidth: Uint32Array,
    outHeight: Uint32Array,
    outByteSize: Uint32Array,
    outAmbientRgb12: Uint8Array
  ) => number;
  lumina_vlc_engine_copy_frame: (
    handle: unknown,
    dstBuffer: Uint8Array,
    dstCapacity: number,
    outSeq: BigUint64Array
  ) => number;
  lumina_vlc_engine_inject_test_i420: (
    handle: unknown,
    width: number,
    height: number,
    yVal: number,
    uVal: number,
    vVal: number
  ) => number;
  lumina_vlc_engine_destroy: (handle: unknown) => void;
  lumina_scan_media_dir: (
    rootPath: string,
    maxFiles: number,
    outJsonBuf: Uint8Array,
    outJsonCapacity: number
  ) => number;
  lumina_probe_container_fast: (
    filePath: string,
    outLabelBuf: Uint8Array,
    outCapacity: number
  ) => number;
}

let cachedBindings: NativeCoreBindings | null | undefined;
let cachedStatus: NativeCoreStatus = {
  available: false,
  version: null,
  libraryPath: null,
  features: [],
};

function getNativeLibFileName(): string {
  if (process.platform === 'win32') return 'lumina_native.dll';
  if (process.platform === 'darwin') return 'liblumina_native.dylib';
  return 'liblumina_native.so';
}

function resolveNativeLibraryPath(): string | null {
  const fileName = getNativeLibFileName();
  const candidates: string[] = [];

  if (process.resourcesPath) {
    candidates.push(path.join(process.resourcesPath, 'native', fileName));
  }
  candidates.push(path.join(process.cwd(), 'resources', 'native', fileName));
  if (typeof __dirname !== 'undefined') {
    candidates.push(
      path.resolve(__dirname, '..', '..', 'resources', 'native', fileName),
      path.resolve(__dirname, '..', 'resources', 'native', fileName)
    );
  }

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    } catch {
      // continue
    }
  }
  return null;
}

function loadNativeBindings(): NativeCoreBindings | null {
  if (cachedBindings !== undefined) return cachedBindings;

  const libPath = resolveNativeLibraryPath();
  if (!libPath) {
    cachedBindings = null;
    cachedStatus = {
      available: false,
      version: null,
      libraryPath: null,
      features: [],
    };
    return null;
  }

  try {
    const req = typeof require === 'function' ? require : createRequire(path.join(process.cwd(), 'package.json'));
    const koffi = req('koffi') as typeof import('koffi');
    const lib = koffi.load(libPath);

    const bindings: NativeCoreBindings = {
      lumina_native_version: lib.func('const char *lumina_native_version()'),
      lumina_vlc_engine_create: lib.func('void *lumina_vlc_engine_create(uint32_t, uint32_t)'),
      lumina_vlc_engine_set_bounds: lib.func('void lumina_vlc_engine_set_bounds(void *, uint32_t, uint32_t)'),
      lumina_vlc_engine_attach_libvlc: lib.func('int lumina_vlc_engine_attach_libvlc(void *, void *, const char *)'),
      lumina_vlc_engine_detach_libvlc: lib.func('int lumina_vlc_engine_detach_libvlc(void *, void *, const char *)'),
      lumina_vlc_engine_reset: lib.func('int lumina_vlc_engine_reset(void *)'),
      lumina_vlc_engine_poll_meta: lib.func(
        'int lumina_vlc_engine_poll_meta(void *, _Out_ uint64_t *, _Out_ uint32_t *, _Out_ uint32_t *, _Out_ uint32_t *, _Out_ uint8_t *)'
      ),
      lumina_vlc_engine_copy_frame: lib.func(
        'uint32_t lumina_vlc_engine_copy_frame(void *, _Out_ uint8_t *, uint32_t, _Out_ uint64_t *)'
      ),
      lumina_vlc_engine_inject_test_i420: lib.func(
        'int lumina_vlc_engine_inject_test_i420(void *, uint32_t, uint32_t, uint8_t, uint8_t, uint8_t)'
      ),
      lumina_vlc_engine_destroy: lib.func('void lumina_vlc_engine_destroy(void *)'),
      lumina_scan_media_dir: lib.func(
        'int32_t lumina_scan_media_dir(const char *, uint32_t, _Out_ uint8_t *, uint32_t)'
      ),
      lumina_probe_container_fast: lib.func(
        'int lumina_probe_container_fast(const char *, _Out_ uint8_t *, uint32_t)'
      ),
    };

    const version = bindings.lumina_native_version();
    cachedBindings = bindings;
    cachedStatus = {
      available: true,
      version,
      libraryPath: libPath,
      features: [
        'cpp-i420-frame-engine',
        'cpp-ambient-sampler',
        'cpp-media-scanner',
        'cpp-header-probe',
      ],
    };
    return bindings;
  } catch {
    cachedBindings = null;
    cachedStatus = {
      available: false,
      version: null,
      libraryPath: null,
      features: [],
    };
    return null;
  }
}

export function getNativeCoreStatus(): NativeCoreStatus {
  loadNativeBindings();
  return cachedStatus;
}

export class NativeCppVlcFrameEngine {
  private bindings: NativeCoreBindings;
  private handle: unknown;
  private metaSeq = new BigUint64Array(1);
  private metaWidth = new Uint32Array(1);
  private metaHeight = new Uint32Array(1);
  private metaSize = new Uint32Array(1);
  private metaAmbient = new Uint8Array(12);
  private copySeq = new BigUint64Array(1);
  private frameBuf: Uint8Array = new Uint8Array(0);
  private destroyed = false;

  constructor(bindings: NativeCoreBindings, maxWidth = 1920, maxHeight = 1080) {
    this.bindings = bindings;
    this.handle = bindings.lumina_vlc_engine_create(maxWidth, maxHeight);
  }

  setBounds(maxWidth: number, maxHeight: number): void {
    if (this.destroyed || !this.handle) return;
    this.bindings.lumina_vlc_engine_set_bounds(this.handle, maxWidth, maxHeight);
  }

  attachToLibvlcPlayer(libvlcMediaPlayer: unknown, libvlcPath: string): boolean {
    if (this.destroyed || !this.handle || !libvlcMediaPlayer) return false;
    return this.bindings.lumina_vlc_engine_attach_libvlc(
      this.handle,
      libvlcMediaPlayer,
      libvlcPath
    ) === 1;
  }

  detachFromLibvlcPlayer(libvlcMediaPlayer: unknown, libvlcPath: string): void {
    if (this.destroyed || !this.handle || !libvlcMediaPlayer) return;
    this.bindings.lumina_vlc_engine_detach_libvlc(
      this.handle,
      libvlcMediaPlayer,
      libvlcPath
    );
  }

  reset(): void {
    if (this.destroyed || !this.handle) return;
    this.bindings.lumina_vlc_engine_reset(this.handle);
  }

  injectTestI420(
    width: number,
    height: number,
    yVal: number,
    uVal: number,
    vVal: number
  ): boolean {
    if (this.destroyed || !this.handle) return false;
    return (
      this.bindings.lumina_vlc_engine_inject_test_i420(
        this.handle,
        width,
        height,
        yVal,
        uVal,
        vVal
      ) === 1
    );
  }

  /**
   * Pulls the latest C++ I420 frame only if its sequence number is newer than `lastSeq`.
   * Returns null in ~0.005ms if no new decoded frame is available yet.
   */
  pullFrame(lastSeq = 0): NativeI420Frame | null {
    if (this.destroyed || !this.handle) return null;

    const ok = this.bindings.lumina_vlc_engine_poll_meta(
      this.handle,
      this.metaSeq,
      this.metaWidth,
      this.metaHeight,
      this.metaSize,
      this.metaAmbient
    );
    if (ok !== 1) return null;

    const seq = Number(this.metaSeq[0]);
    const byteSize = this.metaSize[0];
    if (seq <= lastSeq || byteSize === 0) return null;

    if (this.frameBuf.byteLength < byteSize) {
      this.frameBuf = new Uint8Array(byteSize);
    }

    const copied = this.bindings.lumina_vlc_engine_copy_frame(
      this.handle,
      this.frameBuf,
      byteSize,
      this.copySeq
    );
    if (copied === 0) return null;

    // Slice exact byte view so Electron IPC copies only the active I420 payload
    const i420 = this.frameBuf.slice(0, copied);
    const ambientRgb: NativeI420Frame['ambientRgb'] = [
      this.metaAmbient[0],
      this.metaAmbient[1],
      this.metaAmbient[2],
      this.metaAmbient[3],
      this.metaAmbient[4],
      this.metaAmbient[5],
      this.metaAmbient[6],
      this.metaAmbient[7],
      this.metaAmbient[8],
      this.metaAmbient[9],
      this.metaAmbient[10],
      this.metaAmbient[11],
    ];

    return {
      seq: Number(this.copySeq[0]),
      width: this.metaWidth[0],
      height: this.metaHeight[0],
      i420,
      ambientRgb,
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.handle) {
      this.bindings.lumina_vlc_engine_destroy(this.handle);
      this.handle = null;
    }
    this.frameBuf = new Uint8Array(0);
  }
}

export function createNativeVlcFrameEngine(
  maxWidth = 1920,
  maxHeight = 1080
): NativeCppVlcFrameEngine | null {
  const bindings = loadNativeBindings();
  if (!bindings) return null;
  return new NativeCppVlcFrameEngine(bindings, maxWidth, maxHeight);
}

export function scanMediaDirectoryNative(
  rootPath: string,
  maxFiles = 25000
): NativeScannedFile[] | null {
  const bindings = loadNativeBindings();
  if (!bindings) return null;

  let capacity = 512 * 1024;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const buf = new Uint8Array(capacity);
    const written = bindings.lumina_scan_media_dir(rootPath, maxFiles, buf, capacity);
    if (written >= 0) {
      const text = Buffer.from(buf.buffer, buf.byteOffset, written).toString('utf8');
      try {
        return JSON.parse(text) as NativeScannedFile[];
      } catch {
        return null;
      }
    }
    const needed = -written;
    if (needed > capacity && needed <= 32 * 1024 * 1024) {
      capacity = needed + 4096;
    } else {
      return null;
    }
  }
  return null;
}

export function probeMediaContainerNative(filePath: string): string | null {
  const bindings = loadNativeBindings();
  if (!bindings) return null;

  const buf = new Uint8Array(128);
  const ok = bindings.lumina_probe_container_fast(filePath, buf, buf.byteLength);
  if (ok !== 1) return null;
  const zeroIdx = buf.indexOf(0);
  const len = zeroIdx >= 0 ? zeroIdx : buf.byteLength;
  return Buffer.from(buf.buffer, buf.byteOffset, len).toString('utf8') || null;
}
