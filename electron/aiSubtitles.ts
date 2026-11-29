import { app, net } from 'electron';
import { type ChildProcess, execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  SubtitleCue,
  WhisperJobProgress,
  WhisperModelId,
  WhisperPreferences,
  WhisperRuntimeStatus,
} from '../src/types/media';
import {
  WHISPER_MODEL_CATALOG,
  detectSpeechRegions,
  resolveWhisperExecutionPolicy,
  serializeCuesToSrt,
} from '../src/utils/whisperManager';
import { parseSubtitleContent } from '../src/utils/subtitles';

export class OfflineAiSubtitleManager {
  private emitter: ((progress: WhisperJobProgress) => void) | null = null;
  private activeJobId: string | null = null;
  private cancelled = false;
  private paused = false;
  private activeChild: ChildProcess | null = null;

  setProgressEmitter(fn: (progress: WhisperJobProgress) => void): void {
    this.emitter = fn;
  }

  getWhisperDir(): string {
    return path.join(app.getPath('userData'), 'whisper');
  }

  getModelsDir(): string {
    return path.join(this.getWhisperDir(), 'models');
  }

  findWhisperCli(): string | null {
    const candidates = [
      path.join(this.getWhisperDir(), 'whisper-cli.exe'),
      path.join(this.getWhisperDir(), 'main.exe'),
      path.join(process.resourcesPath || '', 'whisper', 'whisper-cli.exe'),
      'C:\\Program Files\\whisper.cpp\\whisper-cli.exe',
    ].filter(Boolean);
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
    return null;
  }

  async detectGpu(): Promise<{ available: boolean; name: string | null }> {
    try {
      const info = (await app.getGPUInfo('basic')) as {
        gpuDevice?: Array<{ vendorId?: number; deviceString?: string; active?: boolean }>;
      };
      const devices = Array.isArray(info?.gpuDevice) ? info.gpuDevice : [];
      const discreteOrModern = devices.find(
        (d) =>
          d.vendorId &&
          d.vendorId !== 0x1414 && // Exclude Microsoft Basic Render Driver
          !String(d.deviceString || '').toLowerCase().includes('basic render')
      );
      if (discreteOrModern) {
        return {
          available: true,
          name: discreteOrModern.deviceString || `GPU Vendor 0x${discreteOrModern.vendorId?.toString(16)}`,
        };
      }
      return { available: false, name: null };
    } catch {
      return { available: false, name: null };
    }
  }

  async getStatus(): Promise<WhisperRuntimeStatus> {
    const modelsDir = this.getModelsDir();
    fs.mkdirSync(modelsDir, { recursive: true });
    let totalBytes = 0;

    const models = WHISPER_MODEL_CATALOG.map((entry) => {
      const target = path.join(modelsDir, entry.fileName);
      const exists = fs.existsSync(target) && fs.statSync(target).size > 1024 * 1024;
      const sizeBytes = exists ? fs.statSync(target).size : 0;
      totalBytes += sizeBytes;
      return {
        id: entry.id,
        label: entry.label,
        badge: entry.badge,
        description: entry.description,
        sizeMb: exists ? Math.round((sizeBytes / (1024 * 1024)) * 10) / 10 : entry.sizeMb,
        downloaded: exists,
        fileName: entry.fileName,
        filePath: exists ? target : undefined,
        highResourceWarning: entry.highResourceWarning,
      };
    });

    const gpu = await this.detectGpu();
    return {
      cliAvailable: Boolean(this.findWhisperCli()),
      cliPath: this.findWhisperCli(),
      gpuAvailable: gpu.available,
      gpuName: gpu.name,
      modelsDir,
      totalStorageMb: Math.round((totalBytes / (1024 * 1024)) * 10) / 10,
      models,
    };
  }

  async downloadModel(modelId: WhisperModelId): Promise<{ ok: boolean; error?: string; status?: WhisperRuntimeStatus }> {
    const entry = WHISPER_MODEL_CATALOG.find((m) => m.id === modelId);
    if (!entry) return { ok: false, error: 'Unknown model ID.' };

    const modelsDir = this.getModelsDir();
    fs.mkdirSync(modelsDir, { recursive: true });
    const targetPath = path.join(modelsDir, entry.fileName);
    const tmpPath = `${targetPath}.download`;

    try {
      const response = await net.fetch(entry.url, {
        method: 'GET',
        signal: AbortSignal.timeout(300000),
      });
      if (!response.ok || !response.body) {
        return { ok: false, error: `Download failed with HTTP ${response.status}.` };
      }

      const fileStream = fs.createWriteStream(tmpPath);
      const reader = response.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) fileStream.write(Buffer.from(value));
      }
      await new Promise<void>((resolve, reject) => {
        fileStream.end(() => resolve());
        fileStream.on('error', reject);
      });

      const finalSize = fs.existsSync(tmpPath) ? fs.statSync(tmpPath).size : 0;
      if (finalSize < 1024 * 1024) {
        fs.rmSync(tmpPath, { force: true });
        return { ok: false, error: 'Downloaded model file was incomplete.' };
      }
      fs.renameSync(tmpPath, targetPath);
      return { ok: true, status: await this.getStatus() };
    } catch (err) {
      fs.rmSync(tmpPath, { force: true });
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to download model offline/network error.',
      };
    }
  }

  async deleteModel(modelId: WhisperModelId): Promise<{ ok: boolean; status: WhisperRuntimeStatus }> {
    const entry = WHISPER_MODEL_CATALOG.find((m) => m.id === modelId);
    if (entry) {
      const p = path.join(this.getModelsDir(), entry.fileName);
      if (fs.existsSync(p)) {
        await fs.promises.rm(p, { force: true });
      }
    }
    return { ok: true, status: await this.getStatus() };
  }

  pauseActiveJob(): void {
    this.paused = true;
  }

  resumeActiveJob(): void {
    this.paused = false;
  }

  cancelActiveJob(): void {
    this.cancelled = true;
    this.paused = false;
    if (this.activeChild && !this.activeChild.killed) {
      try {
        this.activeChild.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
  }

  private emit(progress: WhisperJobProgress): void {
    if (this.emitter) this.emitter(progress);
  }

  private async waitWhilePaused(snapshot: WhisperJobProgress): Promise<boolean> {
    if (!this.paused) return !this.cancelled;
    this.emit({ ...snapshot, stage: 'paused', message: 'Transcription paused.' });
    while (this.paused && !this.cancelled) {
      await new Promise((r) => setTimeout(r, 250));
    }
    return !this.cancelled;
  }

  /**
   * Isolated local WAV export via system ffmpeg or VideoLAN VLC CLI (never uses active playback pipeline).
   */
  private extractMono16kWav(inputPath: string, outWavPath: string): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      const vlcPath = 'C:\\Program Files\\VideoLAN\\VLC\\vlc.exe';
      const tryVlc = () => {
        if (!fs.existsSync(vlcPath)) {
          resolve({
            ok: false,
            error: 'Could not extract audio to 16 kHz WAV (install VLC 64-bit or ffmpeg on PATH).',
          });
          return;
        }
        execFile(
          vlcPath,
          [
            '-I',
            'dummy',
            '--no-video',
            '--play-and-exit',
            inputPath,
            `--sout=#transcode{acodec=s16l,channels=1,samplerate=16000}:std{access=file,mux=wav,dst=${outWavPath}}`,
            'vlc://quit',
          ],
          { timeout: 120000 },
          (err) => {
            if (err || !fs.existsSync(outWavPath)) {
              resolve({ ok: false, error: err?.message || 'VLC audio extraction failed.' });
            } else {
              resolve({ ok: true });
            }
          }
        );
      };

      execFile(
        'ffmpeg',
        ['-y', '-v', 'error', '-i', inputPath, '-vn', '-ac', '1', '-ar', '16000', '-f', 'wav', outWavPath],
        { timeout: 120000 },
        (err) => {
          if (!err && fs.existsSync(outWavPath)) {
            resolve({ ok: true });
          } else {
            tryVlc();
          }
        }
      );
    });
  }

  private sliceWavSegment(fullPcm: Int16Array, startSec: number, endSec: number, destWavPath: string): void {
    const sampleRate = 16000;
    const sIdx = Math.max(0, Math.floor(startSec * sampleRate));
    const eIdx = Math.min(fullPcm.length, Math.ceil(endSec * sampleRate));
    const slice = fullPcm.subarray(sIdx, eIdx);
    const dataByteLen = slice.length * 2;
    const header = Buffer.alloc(44);
    header.write('RIFF', 0);
    header.writeUInt32LE(36 + dataByteLen, 4);
    header.write('WAVEfmt ', 8);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(1, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(sampleRate * 2, 28);
    header.writeUInt16LE(2, 32);
    header.writeUInt16LE(16, 34);
    header.write('data', 36);
    header.writeUInt32LE(dataByteLen, 40);
    const body = Buffer.from(slice.buffer, slice.byteOffset, dataByteLen);
    fs.writeFileSync(destWavPath, Buffer.concat([header, body]));
  }

  private runWhisperCli(params: {
    cliPath: string;
    modelPath: string;
    wavPath: string;
    outPrefix: string;
    language: string;
    useGpu: boolean;
    lowPriority: boolean;
  }): Promise<{ ok: boolean; srtPath?: string; error?: string }> {
    return new Promise((resolve) => {
      const args = [
        '-m',
        params.modelPath,
        '-f',
        params.wavPath,
        '-osrt',
        '-of',
        params.outPrefix,
        '-l',
        params.language || 'auto',
      ];
      if (!params.useGpu) {
        args.push('-ng');
      }
      const child = spawn(params.cliPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      this.activeChild = child;

      if (params.lowPriority && child.pid) {
        try {
          os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
        } catch {
          // ignore
        }
      }

      let stderr = '';
      child.stderr?.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
      });

      child.on('exit', (code) => {
        this.activeChild = null;
        const expectedSrt = `${params.outPrefix}.srt`;
        if (code === 0 && fs.existsSync(expectedSrt)) {
          resolve({ ok: true, srtPath: expectedSrt });
        } else {
          resolve({ ok: false, error: stderr.trim() || `whisper.cpp exited with code ${code}` });
        }
      });
      child.on('error', (err) => {
        this.activeChild = null;
        resolve({ ok: false, error: err.message });
      });
    });
  }

  async startJob(params: {
    itemId: string;
    itemTitle: string;
    filePath: string;
    prefs: WhisperPreferences;
    batterySaverActive: boolean;
    isMediaPlaying: boolean;
  }): Promise<{ ok: boolean; jobId?: string; error?: string }> {
    const { itemId, itemTitle, filePath, prefs, batterySaverActive, isMediaPlaying } = params;
    if (!filePath || !fs.existsSync(filePath)) {
      return { ok: false, error: 'Media file was not found on disk.' };
    }

    const status = await this.getStatus();
    const policy = resolveWhisperExecutionPolicy({
      prefs,
      models: status.models,
      batterySaverActive,
      isMediaPlaying,
      gpuAvailable: status.gpuAvailable,
    });

    if (!policy.allowedToRun) {
      return { ok: false, error: policy.reason || 'AI generation paused by policy.' };
    }

    const cliPath = this.findWhisperCli();
    const selectedModel = status.models.find((m) => m.id === policy.effectiveModelId);
    if (!cliPath) {
      return {
        ok: false,
        error: `whisper.cpp CLI binary (whisper-cli.exe) not found in ${this.getWhisperDir()}. Place whisper-cli.exe there or open Preferences → AI Subtitles to set up local transcription.`,
      };
    }
    if (!selectedModel?.downloaded || !selectedModel.filePath) {
      return {
        ok: false,
        error: `Whisper model "${policy.effectiveModelId}" is not downloaded yet. Open Preferences → AI Subtitles to download it locally.`,
      };
    }

    const jobId = `ai-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    this.activeJobId = jobId;
    this.cancelled = false;
    this.paused = false;

    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumina-whisper-'));
    const fullWav = path.join(workDir, 'audio.wav');
    const deviceLabel: 'GPU' | 'CPU' = policy.useGpu ? 'GPU' : 'CPU';

    const run = async () => {
      try {
        this.emit({
          jobId,
          itemId,
          itemTitle,
          stage: 'extracting-audio',
          progressPct: 8,
          etaSec: null,
          modelId: policy.effectiveModelId,
          deviceUsed: deviceLabel,
          vadSkippedPct: 0,
          message: 'Extracting local 16 kHz mono audio cleanly...',
        });

        const wavRes = await this.extractMono16kWav(filePath, fullWav);
        if (!wavRes.ok || this.cancelled) {
          this.emit({
            jobId,
            itemId,
            itemTitle,
            stage: this.cancelled ? 'cancelled' : 'error',
            progressPct: 0,
            etaSec: null,
            modelId: policy.effectiveModelId,
            deviceUsed: deviceLabel,
            vadSkippedPct: 0,
            message: this.cancelled ? 'Cancelled.' : wavRes.error || 'Audio extraction failed.',
            error: wavRes.error,
          });
          return;
        }

        const wavBuf = fs.readFileSync(fullWav);
        const pcmBytes = wavBuf.subarray(44);
        const pcm16 = new Int16Array(pcmBytes.buffer, pcmBytes.byteOffset, Math.floor(pcmBytes.byteLength / 2));

        let segments = [{ startSec: 0, endSec: pcm16.length / 16000 }];
        let vadSkippedPct = 0;
        if (prefs.useVad) {
          this.emit({
            jobId,
            itemId,
            itemTitle,
            stage: 'vad',
            progressPct: 18,
            etaSec: null,
            modelId: policy.effectiveModelId,
            deviceUsed: deviceLabel,
            vadSkippedPct: 0,
            message: 'Running Voice Activity Detection to skip silence...',
          });
          const vadRes = detectSpeechRegions(pcm16, 16000);
          if (vadRes.segments.length > 0) {
            segments = vadRes.segments;
            vadSkippedPct = Math.max(0, Math.round((1 - vadRes.speechRatio) * 100));
          }
        }

        const mergedCues: SubtitleCue[] = [];
        const startedAt = Date.now();

        for (let i = 0; i < segments.length; i += 1) {
          const okToContinue = await this.waitWhilePaused({
            jobId,
            itemId,
            itemTitle,
            stage: 'transcribing',
            progressPct: 20 + Math.round((i / segments.length) * 75),
            etaSec: null,
            modelId: policy.effectiveModelId,
            deviceUsed: deviceLabel,
            vadSkippedPct,
            message: `Transcribing speech segment ${i + 1}/${segments.length}...`,
          });
          if (!okToContinue) {
            this.emit({
              jobId,
              itemId,
              itemTitle,
              stage: 'cancelled',
              progressPct: 0,
              etaSec: null,
              modelId: policy.effectiveModelId,
              deviceUsed: deviceLabel,
              vadSkippedPct,
              message: 'Cancelled by user.',
            });
            return;
          }

          const seg = segments[i];
          const segWav = path.join(workDir, `seg-${i}.wav`);
          const outPrefix = path.join(workDir, `seg-${i}`);
          this.sliceWavSegment(pcm16, seg.startSec, seg.endSec, segWav);

          const res = await this.runWhisperCli({
            cliPath,
            modelPath: selectedModel.filePath!,
            wavPath: segWav,
            outPrefix,
            language: prefs.language,
            useGpu: policy.useGpu,
            lowPriority: batterySaverActive,
          });
          if (res.ok && res.srtPath) {
            const rawSrt = fs.readFileSync(res.srtPath, 'utf8');
            const parsed = parseSubtitleContent(rawSrt, path.basename(res.srtPath));
            for (const cue of parsed.cues) {
              mergedCues.push({
                id: `ai-${mergedCues.length + 1}`,
                startSec: Math.round((cue.startSec + seg.startSec) * 100) / 100,
                endSec: Math.round((cue.endSec + seg.startSec) * 100) / 100,
                text: cue.text,
              });
            }
          }

          const elapsedSec = (Date.now() - startedAt) / 1000;
          const perSeg = elapsedSec / (i + 1);
          const etaSec = Math.max(0, Math.round(perSeg * (segments.length - (i + 1))));

          this.emit({
            jobId,
            itemId,
            itemTitle,
            stage: 'transcribing',
            progressPct: 20 + Math.round(((i + 1) / segments.length) * 76),
            etaSec,
            modelId: policy.effectiveModelId,
            deviceUsed: deviceLabel,
            vadSkippedPct,
            message: `Transcribed ${i + 1}/${segments.length} speech segment${segments.length === 1 ? '' : 's'} (${deviceLabel})...`,
          });
        }

        this.emit({
          jobId,
          itemId,
          itemTitle,
          stage: 'completed',
          progressPct: 100,
          etaSec: 0,
          modelId: policy.effectiveModelId,
          deviceUsed: deviceLabel,
          vadSkippedPct,
          message: `Completed (${mergedCues.length} cues, ${vadSkippedPct}% silence skipped).`,
          cues: mergedCues,
        });
      } catch (err) {
        this.emit({
          jobId,
          itemId,
          itemTitle,
          stage: 'error',
          progressPct: 0,
          etaSec: null,
          modelId: policy.effectiveModelId,
          deviceUsed: deviceLabel,
          vadSkippedPct: 0,
          message: err instanceof Error ? err.message : 'Unexpected transcription error.',
          error: err instanceof Error ? err.message : 'Unexpected transcription error.',
        });
      } finally {
        this.activeJobId = null;
        try {
          fs.rmSync(workDir, { recursive: true, force: true });
        } catch {
          // ignore
        }
      }
    };

    void run();
    return { ok: true, jobId };
  }

  async saveReviewedSrtNextToMedia(params: {
    mediaFilePath: string;
    cues: SubtitleCue[];
    languageLabel?: string;
  }): Promise<{ ok: boolean; outputPath?: string; error?: string }> {
    const dir = path.dirname(params.mediaFilePath);
    const base = path.parse(params.mediaFilePath).name;
    const langSuffix = params.languageLabel && params.languageLabel !== 'auto' ? `.${params.languageLabel}` : '.ai';
    const outPath = path.join(dir, `${base}${langSuffix}.srt`);
    try {
      await fs.promises.access(dir, fs.constants.W_OK);
      const srtText = serializeCuesToSrt(params.cues);
      await fs.promises.writeFile(outPath, srtText, 'utf8');
      return { ok: true, outputPath: outPath };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to write .srt file beside media.',
      };
    }
  }
}
