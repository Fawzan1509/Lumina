import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSubtitleDelay,
  getActiveSubtitleCues,
  parseSubtitleContent,
  parseSubtitleTimestamp,
} from './subtitles';

test('parseSubtitleTimestamp handles SRT comma and VTT dot formats', () => {
  assert.equal(parseSubtitleTimestamp('00:01:02,500'), 62.5);
  assert.equal(parseSubtitleTimestamp('00:00:04.250'), 4.25);
  assert.equal(parseSubtitleTimestamp('02:15.000'), 135);
  assert.equal(parseSubtitleTimestamp('invalid'), null);
});

test('parseSubtitleContent parses SRT cues and strips markup safely', () => {
  const srt = `1
00:00:01,000 --> 00:00:03,500
<i>Hello</i> world

2
00:00:04,000 --> 00:00:06,000
Second line`;

  const track = parseSubtitleContent(srt, 'movie.srt');
  assert.equal(track.format, 'srt');
  assert.equal(track.label, 'movie');
  assert.equal(track.cues.length, 2);
  assert.equal(track.cues[0].text, 'Hello world');
  assert.equal(track.cues[1].startSec, 4);
});

test('parseSubtitleContent parses WebVTT ignoring header and NOTE blocks', () => {
  const vtt = `WEBVTT

NOTE This is a comment

00:00:00.500 --> 00:00:02.000 align:center
Opening line`;

  const track = parseSubtitleContent(vtt, 'captions.vtt');
  assert.equal(track.format, 'vtt');
  assert.equal(track.cues.length, 1);
  assert.equal(track.cues[0].text, 'Opening line');
});

test('getActiveSubtitleCues applies positive and negative delay offsets accurately', () => {
  const track = parseSubtitleContent(
    `1\n00:00:05,000 --> 00:00:08,000\nCue A`,
    'test.srt'
  );

  // At t=5.5 with 0 delay -> visible
  assert.equal(getActiveSubtitleCues(track.cues, 5.5, 0).length, 1);
  // With +1.0s delay (subtitles appear 1s later: 6s..9s), at t=5.5 -> not yet visible
  assert.equal(getActiveSubtitleCues(track.cues, 5.5, 1.0).length, 0);
  // At t=6.5 with +1.0s delay -> visible
  assert.equal(getActiveSubtitleCues(track.cues, 6.5, 1.0).length, 1);
  // With -1.0s delay (subtitles appear 1s earlier: 4s..7s), at t=4.5 -> visible
  assert.equal(getActiveSubtitleCues(track.cues, 4.5, -1.0).length, 1);
});

test('formatSubtitleDelay formats zero, positive, and negative offsets cleanly', () => {
  assert.equal(formatSubtitleDelay(0), '0.0s');
  assert.equal(formatSubtitleDelay(0.4), '+0.4s');
  assert.equal(formatSubtitleDelay(-1.2), '-1.2s');
});

test('parseSubtitleContent parses ASS/SSA dialogue events and infers language', () => {
  const ass = `[Script Info]
Title: Test

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.25,0:00:04.50,Default,,0,0,0,,{\\i1}Buenos días{\\i0}\\Namigo`;

  const track = parseSubtitleContent(ass, 'demo.es.ass');
  assert.equal(track.format, 'ass');
  assert.equal(track.language, 'Spanish');
  assert.equal(track.cues.length, 1);
  assert.equal(track.cues[0].startSec, 1.25);
  assert.equal(track.cues[0].endSec, 4.5);
  assert.equal(track.cues[0].text, 'Buenos días\namigo');
});
