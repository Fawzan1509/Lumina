import { memo, useEffect, useRef, type CSSProperties } from 'react';

interface NativeWebGLVideoCanvasProps {
  isPlaying: boolean;
  isLoading?: boolean;
  mediaKey?: string;
  className?: string;
  style?: CSSProperties;
  canvasRef?: React.MutableRefObject<HTMLCanvasElement | null>;
  onClick?: () => void;
  onCppAmbientRgb?: (rgb12: number[]) => void;
}

const VERT_SRC = `#version 300 es
in vec2 aPos;
in vec2 aUv;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// BT.709 planar I420 (Y, U, V) -> RGB directly on GPU (zero CPU color conversion!)
const FRAG_SRC = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTexY;
uniform sampler2D uTexU;
uniform sampler2D uTexV;
out vec4 fragColor;
void main() {
  float y = (texture(uTexY, vUv).r - 0.0627451) * 1.16438356;
  float u = texture(uTexU, vUv).r - 0.5;
  float v = texture(uTexV, vUv).r - 0.5;
  float r = y + 1.792741 * v;
  float g = y - 0.213248 * u - 0.532909 * v;
  float b = y + 2.112401 * u;
  fragColor = vec4(clamp(vec3(r, g, b), 0.0, 1.0), 1.0);
}
`;

const VERT_SRC_GL1 = `
attribute vec2 aPos;
attribute vec2 aUv;
varying vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC_GL1 = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTexY;
uniform sampler2D uTexU;
uniform sampler2D uTexV;
void main() {
  float y = (texture2D(uTexY, vUv).r - 0.0627451) * 1.16438356;
  float u = texture2D(uTexU, vUv).r - 0.5;
  float v = texture2D(uTexV, vUv).r - 0.5;
  float r = y + 1.792741 * v;
  float g = y - 0.213248 * u - 0.532909 * v;
  float b = y + 2.112401 * u;
  gl_FragColor = vec4(clamp(vec3(r, g, b), 0.0, 1.0), 1.0);
}
`;

function compileShader(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function createPlaneTexture(gl: WebGLRenderingContext | WebGL2RenderingContext): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/**
 * Hardware-accelerated WebGL2 GPU canvas consuming planar I420 YUV frames directly
 * from Lumina's compiled C++17 native libVLC callback engine (zero MJPEG encoding,
 * zero CPU YUV->RGB conversion, zero HTTP proxy overhead), with automatic WebGL1
 * and Canvas2D fallback if GPU WebGL context initialization fails.
 */
export const NativeWebGLVideoCanvas = memo(function NativeWebGLVideoCanvas({
  isPlaying,
  isLoading = false,
  mediaKey = '',
  className,
  style,
  canvasRef,
  onClick,
  onCppAmbientRgb,
}: NativeWebGLVideoCanvasProps) {
  const localCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastSeqRef = useRef(0);
  const paintedForKeyRef = useRef(false);
  const ambientCbRef = useRef(onCppAmbientRgb);
  ambientCbRef.current = onCppAmbientRgb;

  const glStateRef = useRef<{
    gl: WebGL2RenderingContext | WebGLRenderingContext;
    isWebGL2: boolean;
    texY: WebGLTexture;
    texU: WebGLTexture;
    texV: WebGLTexture;
    texW: number;
    texH: number;
  } | null>(null);

  const ctx2dRef = useRef<{
    ctx: CanvasRenderingContext2D;
    imageData: ImageData | null;
    w: number;
    h: number;
  } | null>(null);

  useEffect(() => {
    const canvas = localCanvasRef.current;
    if (!canvas) return;

    const gl2 = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    const gl =
      gl2 ||
      canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true,
      });

    if (!gl) {
      const ctx2d = canvas.getContext('2d');
      if (ctx2d) {
        ctx2dRef.current = { ctx: ctx2d, imageData: null, w: 0, h: 0 };
      }
      return () => {
        ctx2dRef.current = null;
      };
    }

    const isWebGL2 = Boolean(gl2);
    const vs = compileShader(gl, gl.VERTEX_SHADER, isWebGL2 ? VERT_SRC : VERT_SRC_GL1);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, isWebGL2 ? FRAG_SRC : FRAG_SRC_GL1);
    if (!vs || !fs) {
      const ctx2d = canvas.getContext('2d');
      if (ctx2d) {
        ctx2dRef.current = { ctx: ctx2d, imageData: null, w: 0, h: 0 };
      }
      return;
    }

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    // Fullscreen triangle strip: (x, y, u, v) with top-left UV origin
    const quad = new Float32Array([
      -1, -1, 0, 1,
       1, -1, 1, 1,
      -1,  1, 0, 0,
       1,  1, 1, 0,
    ]);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(program, 'aPos');
    const uvLoc = gl.getAttribLocation(program, 'aUv');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(uvLoc);
    gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 16, 8);

    const texY = createPlaneTexture(gl);
    const texU = createPlaneTexture(gl);
    const texV = createPlaneTexture(gl);
    if (!texY || !texU || !texV) return;

    gl.uniform1i(gl.getUniformLocation(program, 'uTexY'), 0);
    gl.uniform1i(gl.getUniformLocation(program, 'uTexU'), 1);
    gl.uniform1i(gl.getUniformLocation(program, 'uTexV'), 2);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

    glStateRef.current = {
      gl,
      isWebGL2,
      texY,
      texU,
      texV,
      texW: 0,
      texH: 0,
    };

    return () => {
      glStateRef.current = null;
      gl.deleteTexture(texY);
      gl.deleteTexture(texU);
      gl.deleteTexture(texV);
      gl.deleteBuffer(vbo);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  // Reset sequence tracking cleanly whenever switching videos
  useEffect(() => {
    lastSeqRef.current = 0;
    paintedForKeyRef.current = false;
  }, [mediaKey]);

  useEffect(() => {
    const pullFrame = window.luminaDesktop?.libvlcPullFrame;
    if (!pullFrame) return;

    let cancelled = false;
    let rafId = 0;
    let inFlight = false;
    let idlePaintRetries = 0;

    const drawSoftware2d = (width: number, height: number, i420: Uint8Array) => {
      const sw = ctx2dRef.current;
      const canvas = localCanvasRef.current;
      if (!sw || !canvas) return;
      const ySize = width * height;
      const uvW = width >> 1;
      const uvH = height >> 1;
      const uvSize = uvW * uvH;
      if (i420.byteLength < ySize + uvSize * 2) return;

      if (sw.w !== width || sw.h !== height || !sw.imageData) {
        canvas.width = width;
        canvas.height = height;
        sw.imageData = sw.ctx.createImageData(width, height);
        sw.w = width;
        sw.h = height;
      }

      const rgba = sw.imageData.data;
      const uOff = ySize;
      const vOff = ySize + uvSize;
      let dst = 0;
      for (let py = 0; py < height; py += 1) {
        const yRow = py * width;
        const uvRow = (py >> 1) * uvW;
        for (let px = 0; px < width; px += 1) {
          const c = i420[yRow + px] - 16;
          const d = i420[uOff + uvRow + (px >> 1)] - 128;
          const e = i420[vOff + uvRow + (px >> 1)] - 128;
          const yScaled = 298 * (c > 0 ? c : 0);
          rgba[dst++] = clampByte((yScaled + 459 * e + 128) >> 8);
          rgba[dst++] = clampByte((yScaled - 55 * d - 136 * e + 128) >> 8);
          rgba[dst++] = clampByte((yScaled + 541 * d + 128) >> 8);
          rgba[dst++] = 255;
        }
      }
      sw.ctx.putImageData(sw.imageData, 0, 0);
    };

    const uploadAndDraw = (width: number, height: number, i420: Uint8Array) => {
      const st = glStateRef.current;
      const canvas = localCanvasRef.current;
      if (!canvas) return;
      if (!st) {
        drawSoftware2d(width, height, i420);
        return;
      }
      const { gl, isWebGL2, texY, texU, texV } = st;

      const ySize = width * height;
      const uvW = width >> 1;
      const uvH = height >> 1;
      const uvSize = uvW * uvH;
      if (i420.byteLength < ySize + uvSize * 2) return;

      const yPlane = i420.subarray(0, ySize);
      const uPlane = i420.subarray(ySize, ySize + uvSize);
      const vPlane = i420.subarray(ySize + uvSize, ySize + uvSize * 2);

      const internalFmt = isWebGL2 ? (gl as WebGL2RenderingContext).R8 : gl.LUMINANCE;
      const fmt = isWebGL2 ? (gl as WebGL2RenderingContext).RED : gl.LUMINANCE;
      const resized = st.texW !== width || st.texH !== height;

      if (resized) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
        st.texW = width;
        st.texH = height;
      }

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texY);
      if (resized) {
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, width, height, 0, fmt, gl.UNSIGNED_BYTE, yPlane);
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, fmt, gl.UNSIGNED_BYTE, yPlane);
      }

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texU);
      if (resized) {
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, uvW, uvH, 0, fmt, gl.UNSIGNED_BYTE, uPlane);
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, uvW, uvH, fmt, gl.UNSIGNED_BYTE, uPlane);
      }

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, texV);
      if (resized) {
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, uvW, uvH, 0, fmt, gl.UNSIGNED_BYTE, vPlane);
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, uvW, uvH, fmt, gl.UNSIGNED_BYTE, vPlane);
      }

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const tick = () => {
      if (cancelled) return;
      if (!inFlight && !document.hidden) {
        inFlight = true;
        pullFrame(lastSeqRef.current)
          .then((frame) => {
            if (!cancelled && frame && frame.seq > lastSeqRef.current) {
              lastSeqRef.current = frame.seq;
              paintedForKeyRef.current = true;
              const bytes =
                frame.i420 instanceof Uint8Array ? frame.i420 : new Uint8Array(frame.i420);
              uploadAndDraw(frame.width, frame.height, bytes);
              if (frame.ambientRgb?.length === 12 && ambientCbRef.current) {
                ambientCbRef.current(frame.ambientRgb);
              }
            }
          })
          .catch(() => {})
          .finally(() => {
            inFlight = false;
          });
      }

      if (isPlaying || isLoading || (!paintedForKeyRef.current && idlePaintRetries < 60)) {
        if (!isPlaying && !isLoading) idlePaintRetries += 1;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    // Always pull immediately so initial/seeked frames paint without waiting
    tick();

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, isLoading, mediaKey]);

  return (
    <canvas
      ref={(el) => {
        localCanvasRef.current = el;
        if (canvasRef) canvasRef.current = el;
      }}
      onClick={onClick}
      data-testid="cinema-native-vlc-surface"
      data-render-mode="cpp-webgl-i420"
      className={className}
      style={style}
    />
  );
});
