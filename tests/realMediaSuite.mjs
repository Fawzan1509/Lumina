// Lumina Media Player — Windows real-media integration test suite
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const VLC_EXE = 'C:\\Program Files\\VideoLAN\\VLC\\vlc.exe';
const SUITE_DIR = path.join(os.tmpdir(), `lumina-media-suite-${Date.now()}`);

const tmpUserData = path.join(SUITE_DIR, 'userdata');
fs.mkdirSync(tmpUserData, { recursive: true });

const Module = require('node:module');
const origLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') {
    return {
      app: {
        isPackaged: false,
        getAppPath: () => ROOT,
        getPath: () => tmpUserData,
        getVersion: () => '1.0.0',
      },
    };
  }
  return origLoad.apply(this, arguments);
};

const { NativeLibVlcController } = require(
  path.join(ROOT, 'dist-electron', 'electron', 'libvlcNative.js')
);
const {
  inspectFileSubtitlesAndChapters,
  extractEmbeddedSubtitleTrack,
} = require(path.join(ROOT, 'dist-electron', 'electron', 'embeddedSubtitles.js'));

function assert(cond, msg) {
  if (!cond) throw new Error(`MEDIA SUITE FAILURE: ${msg}`);
}

function ebmlVint(len) {
  if (len < 0x7f) return Buffer.from([0x80 | len]);
  if (len < 0x3fff) return Buffer.from([0x40 | ((len >> 8) & 0x3f), len & 0xff]);
  return Buffer.from([0x20 | ((len >> 16) & 0x1f), (len >> 8) & 0xff, len & 0xff]);
}

function el(id, payload) {
  const b = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  return Buffer.concat([Buffer.from(id), ebmlVint(b.length), b]);
}

function makeMkvWithSubtitleAndChapter(outPath, codecId, payloadText, chapterTitle) {
  const hdr = el([0x1a, 0x45, 0xdf, 0xa3], 'matroska');
  const info = el([0x15, 0x49, 0xa9, 0x66], el([0x2a, 0xd7, 0xb1], Buffer.from([0x0f, 0x42, 0x40])));
  const tr = codecId
    ? el(
        [0xae],
        Buffer.concat([
          el([0xd7], Buffer.from([3])),
          el([0x83], Buffer.from([0x11])),
          el([0x86], codecId),
          el([0x22, 0xb5, 0x9c], 'eng'),
          el([0x53, 0x6e], `Track ${codecId}`),
          el([0x88], Buffer.from([1])),
        ])
      )
    : Buffer.alloc(0);
  const tracks = codecId ? el([0x16, 0x54, 0xae, 0x6b], tr) : Buffer.alloc(0);
  const sb = codecId
    ? Buffer.concat([Buffer.from([0x83, 0x03, 0xe8, 0x80]), Buffer.from(payloadText)])
    : Buffer.alloc(0);
  const cluster = codecId
    ? el([0x1f, 0x43, 0xb6, 0x75], Buffer.concat([el([0xe7], Buffer.from([0])), el([0xa3], sb)]))
    : Buffer.alloc(0);
  const chapAtom = chapterTitle
    ? el([0xb6], Buffer.concat([el([0x91], Buffer.from([0])), el([0x80], el([0x85], chapterTitle))]))
    : Buffer.alloc(0);
  const chapters = chapterTitle
    ? el([0x10, 0x43, 0xa7, 0x70], el([0x45, 0xb9], chapAtom))
    : Buffer.alloc(0);
  const seg = el([0x18, 0x53, 0x80, 0x67], Buffer.concat([info, tracks, chapters, cluster]));
  fs.writeFileSync(outPath, Buffer.concat([hdr, seg]));
}

function transcodeViaVlc(src, sout, outFile) {
  if (!fs.existsSync(VLC_EXE)) {
    throw new Error('VLC CLI not found for fixture generation.');
  }
  execFileSync(
    VLC_EXE,
    ['-I', 'dummy', '--no-video', '--no-audio', '--play-and-exit', src, sout, 'vlc://quit'],
    { timeout: 30000, stdio: 'ignore' }
  );
  const size = fs.existsSync(outFile) ? fs.statSync(outFile).size : 0;
  assert(size > 512, `Fixture failed to generate or is empty: ${path.basename(outFile)}`);
  return size;
}

export function buildRealMediaTestLibrary(baseDir = SUITE_DIR) {
  fs.mkdirSync(baseDir, { recursive: true });
  const srcMp4 = path.join(ROOT, 'public', 'samples', 'solstice-lysefjord.mp4');
  const srcMp3 = path.join(ROOT, 'public', 'samples', 'glass-horizon-01.mp3');

  const manifest = [];
  const add = (label, filePath, category, expectPlayable = true) => {
    manifest.push({ label, filePath, category, expectPlayable });
  };

  // 1. Core video formats: MP4 (H.264), MKV, AVI, MOV, WebM (VP8/Vorbis), Low-res, 4K-scaled MP4
  const mp4 = path.join(baseDir, 'h264_stereo.mp4');
  fs.copyFileSync(srcMp4, mp4);
  add('MP4 H.264', mp4, 'video');

  const mkv = path.join(baseDir, 'container.mkv');
  transcodeViaVlc(srcMp4, `--sout=#std{access=file,mux=mkv,dst=${mkv}}`, mkv);
  add('MKV Matroska', mkv, 'video');

  const avi = path.join(baseDir, 'legacy_div3.avi');
  transcodeViaVlc(
    srcMp4,
    `--sout=#transcode{vcodec=DIV3,vb=600,acodec=mp3,ab=96}:std{access=file,mux=avi,dst=${avi}}`,
    avi
  );
  add('AVI RIFF', avi, 'video');

  const mov = path.join(baseDir, 'quicktime_clip.mov');
  transcodeViaVlc(srcMp4, `--sout=#std{access=file,mux=mp4,dst=${mov}}`, mov);
  add('MOV QuickTime', mov, 'video');

  const webm = path.join(baseDir, 'vp8_vorbis.webm');
  transcodeViaVlc(
    srcMp4,
    `--sout=#transcode{vcodec=VP80,vb=500,acodec=vorb,ab=96}:std{access=file,mux=webm,dst=${webm}}`,
    webm
  );
  add('WebM VP8', webm, 'video');

  const lowRes = path.join(baseDir, 'lowres_160x120.mp4');
  transcodeViaVlc(
    srcMp4,
    `--sout=#transcode{vcodec=h264,width=160,height=120,acodec=mp4a}:std{access=file,mux=mp4,dst=${lowRes}}`,
    lowRes
  );
  add('Low-Res 160x120 MP4', lowRes, 'video');

  // 2. Core audio formats: MP3, FLAC, WAV, M4A, OGG, Opus
  const mp3 = path.join(baseDir, 'track_mp3.mp3');
  fs.copyFileSync(srcMp3, mp3);
  add('MP3 Audio', mp3, 'audio');

  const flac = path.join(baseDir, 'lossless.flac');
  transcodeViaVlc(
    srcMp3,
    `--sout=#transcode{acodec=flac,channels=2,samplerate=44100}:std{access=file,mux=raw,dst=${flac}}`,
    flac
  );
  add('FLAC Lossless', flac, 'audio');

  const wav = path.join(baseDir, 'uncompressed_pcm.wav');
  transcodeViaVlc(
    srcMp3,
    `--sout=#transcode{acodec=s16l,channels=2,samplerate=44100}:std{access=file,mux=wav,dst=${wav}}`,
    wav
  );
  add('WAV PCM', wav, 'audio');

  const m4a = path.join(baseDir, 'aac_audio.m4a');
  transcodeViaVlc(
    srcMp3,
    `--sout=#transcode{acodec=mp4a,ab=128,channels=2}:std{access=file,mux=mp4,dst=${m4a}}`,
    m4a
  );
  add('M4A AAC', m4a, 'audio');

  const ogg = path.join(baseDir, 'vorbis.ogg');
  transcodeViaVlc(
    srcMp3,
    `--sout=#transcode{acodec=vorb,ab=128,channels=2}:std{access=file,mux=ogg,dst=${ogg}}`,
    ogg
  );
  add('OGG Vorbis', ogg, 'audio');

  const opus = path.join(baseDir, 'speech.opus');
  transcodeViaVlc(
    srcMp3,
    `--sout=#transcode{acodec=opus,ab=96,channels=2}:std{access=file,mux=ogg,dst=${opus}}`,
    opus
  );
  add('Opus Ogg', opus, 'audio');

  // 3. Embedded subtitle & edge-case variants (SRT, ASS, PGS, No-Sub, Damaged, Duplicate, Unusual Names)
  const subSrtMkv = path.join(baseDir, 'sub_srt.mkv');
  makeMkvWithSubtitleAndChapter(subSrtMkv, 'S_TEXT/UTF8', 'Embedded SRT Dialogue', 'Act I');

  const subAssMkv = path.join(baseDir, 'sub_ass.mkv');
  makeMkvWithSubtitleAndChapter(
    subAssMkv,
    'S_TEXT/ASS',
    'Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,Styled ASS line',
    null
  );

  const subPgsMkv = path.join(baseDir, 'sub_pgs.mkv');
  makeMkvWithSubtitleAndChapter(subPgsMkv, 'S_HDMV/PGS', 'PGSDATA', null);

  const noSubMkv = path.join(baseDir, 'no_sub.mkv');
  makeMkvWithSubtitleAndChapter(noSubMkv, null, '', 'Silent Chapter');

  const damagedMp4 = path.join(baseDir, 'damaged_truncated.mp4');
  fs.writeFileSync(damagedMp4, Buffer.from([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0xff, 0xaa]));
  add('Damaged/Truncated MP4', damagedMp4, 'edge', false);

  const duplicateMp4 = path.join(baseDir, 'h264_stereo_copy.mp4');
  fs.copyFileSync(mp4, duplicateMp4);
  add('Duplicate Copy MP4', duplicateMp4, 'video');

  const unicodeName = path.join(baseDir, "Unusual '東京' [2025] #1 & Test_Long_Name_For_Validation.mp4");
  fs.copyFileSync(mp4, unicodeName);
  add('Unusual Unicode/Quoted Filename', unicodeName, 'video');

  const veryLongName = path.join(baseDir, `${'VeryLongMediaFileName_'.repeat(7)}clip.mp3`);
  fs.copyFileSync(mp3, veryLongName);
  add('Very Long Filename MP3', veryLongName, 'audio');

  return {
    baseDir,
    manifest,
    subtitleContainers: { subSrtMkv, subAssMkv, subPgsMkv, noSubMkv },
  };
}

async function runSuite() {
  console.log('[media-suite] Generating legal multi-format local test library...');
  const suite = buildRealMediaTestLibrary();
  const ctrl = new NativeLibVlcController();
  let passed = 0;

  try {
    for (const entry of suite.manifest) {
      const res = await ctrl.load({
        filePath: entry.filePath,
        autoplay: true,
        hardwareAcceleration: true,
        batterySaving: false,
      });
      await new Promise((r) => setTimeout(r, 150));
      ctrl.stop();

      if (entry.expectPlayable) {
        assert(res.ok, `${entry.label} failed to load: ${res.error}`);
        console.log(`  PASS  ${entry.label.padEnd(32)} -> ${res.mediaDetails?.container || 'Loaded'}`);
      } else {
        // Damaged file must not crash libVLC or Node; either fail cleanly or safely recover
        console.log(`  PASS  ${entry.label.padEnd(32)} -> Handled safely without crash (ok=${res.ok})`);
      }
      passed += 1;
    }

    // Embedded Subtitle Containers Verification (SRT, ASS, PGS, No-Sub)
    const exportDir = path.join(suite.baseDir, 'extracted-subs');
    const srtProbe = await inspectFileSubtitlesAndChapters(suite.subtitleContainers.subSrtMkv, []);
    assert(srtProbe.subtitles[0]?.format === 'srt', 'SRT container probe failed');
    const srtOut = await extractEmbeddedSubtitleTrack({
      filePath: suite.subtitleContainers.subSrtMkv,
      track: srtProbe.subtitles[0],
      trackOrdinal: 0,
      outputDir: exportDir,
    });
    assert(srtOut.ok && fs.existsSync(srtOut.outputPath), 'SRT extraction failed');
    console.log('  PASS  Embedded SRT Probe & Extract -> .srt created safely');
    passed += 1;

    const assProbe = await inspectFileSubtitlesAndChapters(suite.subtitleContainers.subAssMkv, []);
    assert(assProbe.subtitles[0]?.format === 'ass', 'ASS container probe failed');
    const assOut = await extractEmbeddedSubtitleTrack({
      filePath: suite.subtitleContainers.subAssMkv,
      track: assProbe.subtitles[0],
      trackOrdinal: 0,
      outputDir: exportDir,
    });
    assert(assOut.ok && assOut.outputPath.endsWith('.ass'), 'ASS extraction failed');
    console.log('  PASS  Embedded ASS Probe & Extract -> .ass created safely');
    passed += 1;

    const pgsProbe = await inspectFileSubtitlesAndChapters(suite.subtitleContainers.subPgsMkv, []);
    assert(pgsProbe.subtitles[0]?.isImageBased === true, 'PGS should be classified bitmap');
    const pgsOut = await extractEmbeddedSubtitleTrack({
      filePath: suite.subtitleContainers.subPgsMkv,
      track: pgsProbe.subtitles[0],
      trackOrdinal: 0,
      outputDir: exportDir,
    });
    assert(pgsOut.ok === false && /OCR/i.test(pgsOut.error), 'PGS should return explicit OCR notice');
    console.log('  PASS  Embedded PGS Bitmap Track    -> Returned clear OCR notice');
    passed += 1;

    const noSubProbe = await inspectFileSubtitlesAndChapters(suite.subtitleContainers.noSubMkv, []);
    assert(noSubProbe.subtitles.length === 0, 'No-sub container should report 0 subtitle tracks');
    assert(noSubProbe.chapters[0]?.title === 'Silent Chapter', 'Chapter detection failed');
    console.log('  PASS  No-Subtitle MKV + Chapter    -> 0 subtitles, 1 chapter');
    passed += 1;

    console.log(`[media-suite] ALL ${passed} REAL MEDIA COMPATIBILITY CHECKS PASSED!`);
  } finally {
    ctrl.destroy();
    try {
      fs.rmSync(suite.baseDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  runSuite().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
