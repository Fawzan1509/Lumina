// Lumina Media Player — languageLearning unit tests
import test from 'node:test';
import assert from 'node:assert/strict';
import type { StudyCard, SubtitleCue } from '../types/media';
import {
  exportStudyCardsAnkiTsv,
  exportStudyCardsCsv,
  filterStudyCards,
  findAdjacentSubtitleCue,
  inferLanguageFromLabelOrFile,
  resolveLearningLoopSeekTarget,
  selectDualSubtitleTracks,
  type DualSubtitleCandidate,
} from './languageLearning';

test('inferLanguageFromLabelOrFile normalizes ISO codes and track labels accurately', () => {
  assert.equal(inferLanguageFromLabelOrFile('movie.en.srt'), 'English');
  assert.equal(inferLanguageFromLabelOrFile('episode.es.ass'), 'Spanish');
  assert.equal(inferLanguageFromLabelOrFile('clip [Japanese].vtt'), 'Japanese');
  assert.equal(inferLanguageFromLabelOrFile('track', 'fra'), 'French');
  assert.equal(inferLanguageFromLabelOrFile('subtitles.srt'), 'Unknown');
});

test('selectDualSubtitleTracks prioritizes embedded and local files before offering AI generation', () => {
  const candidates: DualSubtitleCandidate[] = [
    { id: 'ai-en', label: 'AI English', language: 'English', origin: 'ai-generated' },
    { id: 'ext-es', label: 'Movie.es.srt', language: 'Spanish', origin: 'external' },
    { id: 'emb-en', label: 'Embedded English', language: 'English', origin: 'embedded' },
  ];

  const sel = selectDualSubtitleTracks(candidates, 'English', 'Spanish');
  assert.equal(sel.primary?.id, 'emb-en');
  assert.equal(sel.secondary?.id, 'ext-es');
  assert.equal(sel.missingPrimary, false);
  assert.equal(sel.missingSecondary, false);
  assert.equal(sel.recommendAiGeneration, false);

  const missingSec = selectDualSubtitleTracks([candidates[2]], 'English', 'Japanese');
  assert.equal(missingSec.primary?.id, 'emb-en');
  assert.equal(missingSec.secondary, null);
  assert.equal(missingSec.missingSecondary, true);
  assert.equal(missingSec.recommendAiGeneration, true);
});

test('resolveLearningLoopSeekTarget loops single sentence and custom A-B bounds accurately', () => {
  const cue: SubtitleCue = { id: 'c1', startSec: 4.0, endSec: 7.0, text: 'Hola mundo' };

  // Inside cue: no loop seek yet
  assert.equal(
    resolveLearningLoopSeekTarget({
      currentTimeSec: 5.2,
      subtitleDelaySec: 0,
      sentenceLoopCue: cue,
      abLoop: { enabled: false, startSec: null, endSec: null },
    }),
    null
  );

  // Reached end of sentence cue -> seek back to cue start
  assert.equal(
    resolveLearningLoopSeekTarget({
      currentTimeSec: 7.05,
      subtitleDelaySec: 0,
      sentenceLoopCue: cue,
      abLoop: { enabled: false, startSec: null, endSec: null },
    }),
    4.0
  );

  // Respects +0.5s subtitle delay offset on sentence boundaries
  assert.equal(
    resolveLearningLoopSeekTarget({
      currentTimeSec: 7.5,
      subtitleDelaySec: 0.5,
      sentenceLoopCue: cue,
      abLoop: { enabled: false, startSec: null, endSec: null },
    }),
    4.5
  );

  // Custom A-B Loop takes precedence when active
  assert.equal(
    resolveLearningLoopSeekTarget({
      currentTimeSec: 12.1,
      subtitleDelaySec: 0,
      sentenceLoopCue: cue,
      abLoop: { enabled: true, startSec: 9.2, endSec: 12.0 },
    }),
    9.2
  );
});

test('findAdjacentSubtitleCue navigates previous, current, and next subtitle lines', () => {
  const cues: SubtitleCue[] = [
    { id: 'c1', startSec: 1, endSec: 3, text: 'Line 1' },
    { id: 'c2', startSec: 5, endSec: 8, text: 'Line 2' },
    { id: 'c3', startSec: 10, endSec: 12, text: 'Line 3' },
  ];

  assert.equal(findAdjacentSubtitleCue(cues, 6.0, 0, 'current')?.id, 'c2');
  assert.equal(findAdjacentSubtitleCue(cues, 6.0, 0, 'prev')?.id, 'c1');
  assert.equal(findAdjacentSubtitleCue(cues, 6.0, 0, 'next')?.id, 'c3');
});

test('filterStudyCards and exporters filter cleanly and protect CSV formula cells', () => {
  const cards: StudyCard[] = [
    {
      id: 's1',
      mediaItemId: 'm1',
      mediaTitle: 'Rain in Gion',
      timestampSec: 12.5,
      primaryLine: '=IMPORT("bad")',
      secondaryLine: 'Linternas de papel',
      primaryLanguage: 'English',
      secondaryLanguage: 'Spanish',
      note: 'poetic phrase',
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
    },
    {
      id: 's2',
      mediaItemId: 'm2',
      mediaTitle: 'Atacama Meridian',
      timestampSec: 30,
      primaryLine: 'The observatory dome opens',
      secondaryLine: 'La cúpula del observatorio',
      primaryLanguage: 'English',
      secondaryLanguage: 'Spanish',
      createdAt: 1700000001000,
      updatedAt: 1700000001000,
    },
  ];

  assert.equal(filterStudyCards(cards, 'linternas').length, 1);
  assert.equal(filterStudyCards(cards, 'observatory').length, 1);
  assert.equal(filterStudyCards(cards, '', 'm2').length, 1);

  const csv = exportStudyCardsCsv(cards);
  assert.ok(csv.includes('"' + "'=IMPORT("));
  assert.ok(csv.includes('Atacama Meridian'));

  const tsv = exportStudyCardsAnkiTsv(cards);
  assert.ok(tsv.includes('\tLinternas de papel'));
});
