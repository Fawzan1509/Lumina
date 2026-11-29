import type { SubtitleCue, SubtitleTrack } from '../types/media';
import { inferLanguageFromLabelOrFile } from './languageLearning';

/**
 * Parses SRT, WebVTT, or ASS/SSA timestamps into seconds.
 * Supports HH:MM:SS,mmm | HH:MM:SS.mmm | MM:SS.mmm | H:MM:SS.cc
 */
export function parseSubtitleTimestamp(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':');
  if (parts.length !== 2 && parts.length !== 3) return null;

  let hours = 0;
  let minutes = 0;
  let seconds = 0;

  if (parts.length === 3) {
    hours = Number(parts[0]);
    minutes = Number(parts[1]);
    seconds = Number(parts[2]);
  } else {
    minutes = Number(parts[0]);
    seconds = Number(parts[1]);
  }

  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    !Number.isFinite(seconds) ||
    hours < 0 ||
    minutes < 0 ||
    seconds < 0
  ) {
    return null;
  }

  return hours * 3600 + minutes * 60 + seconds;
}

/**
 * Strips basic HTML/SSA formatting tags from subtitle text safely so cues render as plain text.
 */
export function sanitizeSubtitleText(rawText: string): string {
  return rawText
    .replace(/\\N/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/\r\n/g, '\n')
    .trim();
}

function parseAssSubtitleContent(content: string, fileName: string): SubtitleTrack {
  const cues: SubtitleCue[] = [];
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line.toLowerCase().startsWith('dialogue:')) continue;
    const payload = line.slice('dialogue:'.length).trim();
    // Standard ASS Dialogue has 9 comma-separated header fields before Text
    const parts = payload.split(',');
    if (parts.length < 10) continue;
    const startSec = parseSubtitleTimestamp(parts[1]);
    const endSec = parseSubtitleTimestamp(parts[2]);
    if (startSec === null || endSec === null || endSec <= startSec) continue;
    const rawText = parts.slice(9).join(',');
    const text = sanitizeSubtitleText(rawText);
    if (!text) continue;
    cues.push({
      id: `ass-${i}-${startSec.toFixed(2)}`,
      startSec,
      endSec,
      text,
    });
  }
  cues.sort((a, b) => a.startSec - b.startSec);
  const label = fileName.replace(/\.(ass|ssa)$/i, '') || 'ASS Subtitles';
  return {
    id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label,
    format: 'ass',
    sourceName: fileName,
    language: inferLanguageFromLabelOrFile(fileName),
    cues,
  };
}

export function parseSubtitleContent(
  content: string,
  fileName: string
): SubtitleTrack {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  const lowerName = fileName.toLowerCase();
  if (lowerName.endsWith('.ass') || lowerName.endsWith('.ssa') || /^\[script info\]/im.test(normalized)) {
    return parseAssSubtitleContent(normalized, fileName);
  }
  const isVtt =
    normalized.startsWith('WEBVTT') || lowerName.endsWith('.vtt');
  const format: 'srt' | 'vtt' = isVtt ? 'vtt' : 'srt';

  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i]
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) continue;
    if (
      lines[0].startsWith('WEBVTT') ||
      lines[0].startsWith('NOTE') ||
      lines[0].startsWith('STYLE')
    ) {
      continue;
    }

    const timingLineIndex = lines.findIndex((l) => l.includes('-->'));
    if (timingLineIndex === -1) continue;

    const timingLine = lines[timingLineIndex];
    const [startRaw, endRest] = timingLine.split('-->');
    if (!startRaw || !endRest) continue;

    const endToken = endRest.trim().split(/\s+/)[0];
    const startSec = parseSubtitleTimestamp(startRaw);
    const endSec = parseSubtitleTimestamp(endToken);

    if (startSec === null || endSec === null || endSec <= startSec) continue;

    const textLines = lines.slice(timingLineIndex + 1);
    const text = sanitizeSubtitleText(textLines.join('\n'));
    if (!text) continue;

    cues.push({
      id: `cue-${i}-${startSec.toFixed(2)}`,
      startSec,
      endSec,
      text,
    });
  }

  cues.sort((a, b) => a.startSec - b.startSec);

  const label = fileName.replace(/\.(srt|vtt|ass|ssa)$/i, '') || 'External Subtitles';
  return {
    id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label,
    format,
    sourceName: fileName,
    language: inferLanguageFromLabelOrFile(fileName),
    cues,
  };
}

/**
 * Returns active cues for a given playback time and subtitle delay offset.
 * Positive delaySec shifts subtitles LATER (matching VLC's H key behavior:
 * at playback time t, we query cues at effectiveTime = t - delaySec).
 */
export function getActiveSubtitleCues(
  cues: SubtitleCue[],
  currentTimeSec: number,
  delaySec: number
): SubtitleCue[] {
  if (!cues.length || !Number.isFinite(currentTimeSec)) return [];
  const effectiveTime = currentTimeSec - delaySec;
  return cues.filter(
    (cue) => effectiveTime >= cue.startSec && effectiveTime <= cue.endSec
  );
}

export function formatSubtitleDelay(delaySec: number): string {
  const rounded = Math.round(delaySec * 10) / 10;
  if (Math.abs(rounded) < 0.05) return '0.0s';
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}s`;
}

export const BUILT_IN_SAMPLE_SUBTITLES: Record<string, { fileName: string; content: string }> = {
  'sub-lysefjord': {
    fileName: 'Solstice Over Lysefjord (English).srt',
    content: `1
00:00:00,400 --> 00:00:03,800
Twilight lingers along the granite walls of Lysefjord.

2
00:00:04,200 --> 00:00:07,900
Every surface shifts gently from amber gold into deep slate blue.

3
00:00:08,300 --> 00:00:11,800
Notice how the ambient light responds subtly to each color frame.`,
  },
  'sub-kyoto': {
    fileName: 'Rain in Gion (English).srt',
    content: `1
00:00:00,300 --> 00:00:03,400
Paper lanterns warm the rain-washed stone along Hanamikoji.

2
00:00:03,900 --> 00:00:06,800
Footsteps fade between cedar shutters and quiet evening mist.

3
00:00:07,200 --> 00:00:09,800
Subtitles stay crisp even when video opacity is lowered.`,
  },
  'sub-atacama': {
    fileName: 'Atacama Meridian (English).srt',
    content: `1
00:00:00,400 --> 00:00:03,500
At five thousand meters, dusk settles over the high desert plateau.

2
00:00:04,000 --> 00:00:07,000
The observatory dome opens toward the violet southern horizon.

3
00:00:07,400 --> 00:00:09,800
Use G and H to fine-tune subtitle timing in 0.1 second steps.`,
  },
};

export const BUILT_IN_SAMPLE_SUBTITLES_SECONDARY: Record<string, { fileName: string; content: string }> = {
  'sub-lysefjord': {
    fileName: 'Solstice Over Lysefjord (Spanish).srt',
    content: `1
00:00:00,400 --> 00:00:03,800
El crepúsculo permanece sobre las paredes de granito del Lysefjord.

2
00:00:04,200 --> 00:00:07,900
Cada superficie cambia suavemente de dorado ámbar a azul pizarra.

3
00:00:08,300 --> 00:00:11,800
Observa cómo la luz ambiental responde suavemente a cada fotograma.`,
  },
  'sub-kyoto': {
    fileName: 'Rain in Gion (Spanish).srt',
    content: `1
00:00:00,300 --> 00:00:03,400
Linternas de papel iluminan la piedra mojada por la lluvia en Hanamikoji.

2
00:00:03,900 --> 00:00:06,800
Los pasos se desvanecen entre persianas de cedro y niebla nocturna.

3
00:00:07,200 --> 00:00:09,800
Los subtítulos se mantienen nítidos incluso al bajar la opacidad del video.`,
  },
  'sub-atacama': {
    fileName: 'Atacama Meridian (Spanish).srt',
    content: `1
00:00:00,400 --> 00:00:03,500
A cinco mil metros, el atardecer cubre la alta meseta del desierto.

2
00:00:04,000 --> 00:00:07,000
La cúpula del observatorio se abre hacia el horizonte austral violeta.

3
00:00:07,400 --> 00:00:09,800
Usa G y H para ajustar el tiempo de los subtítulos en pasos de 0.1 segundos.`,
  },
};
