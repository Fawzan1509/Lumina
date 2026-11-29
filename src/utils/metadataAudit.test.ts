import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { LocalCoverCandidate, MediaItem } from '../types/media';
import {
  auditLibraryItems,
  detectMissingFields,
  findBestLocalCover,
  isImageFileName,
  isSafeArtworkUrl,
  parseMetadataSidecar,
  scoreCoverCandidate,
} from './metadataAudit';

const baseMusicItem: MediaItem = {
  id: 'track-1',
  kind: 'audio',
  title: 'Evening Sketch',
  artist: 'Unknown Artist',
  album: 'Single',
  durationSec: 185,
  fileName: '01-evening-sketch.mp3',
  folderPath: 'Music/FieldRecordings',
  addedAt: 1000,
  resumePositionSec: 0,
};

const baseMovieItem: MediaItem = {
  id: 'movie-1',
  kind: 'video',
  title: 'Northern Light',
  durationSec: 5400,
  fileName: 'Northern.Light.2024.mkv',
  folderPath: 'Movies/NorthernLight',
  addedAt: 2000,
  resumePositionSec: 0,
};

describe('metadataAudit utilities', () => {
  it('recognizes supported cover image extensions', () => {
    assert.equal(isImageFileName('cover.jpg'), true);
    assert.equal(isImageFileName('POSTER.PNG'), true);
    assert.equal(isImageFileName('album.webp'), true);
    assert.equal(isImageFileName('track.mp3'), false);
    assert.equal(isImageFileName('notes.nfo'), false);
  });

  it('prioritizes exact basename match and standard cover filenames in the same folder', () => {
    const sameFolderCover: LocalCoverCandidate = {
      fileName: 'cover.jpg',
      folderPath: 'Music/FieldRecordings',
      url: 'blob:cover-same',
    };
    const exactMatch: LocalCoverCandidate = {
      fileName: '01-evening-sketch.png',
      folderPath: 'Music/FieldRecordings',
      url: 'blob:exact',
    };
    const parentCover: LocalCoverCandidate = {
      fileName: 'folder.jpg',
      folderPath: 'Music',
      url: 'blob:parent',
    };
    const unrelatedCover: LocalCoverCandidate = {
      fileName: 'cover.jpg',
      folderPath: 'Movies/Other',
      url: 'blob:other',
    };

    assert.ok(
      scoreCoverCandidate(baseMusicItem, exactMatch) >
        scoreCoverCandidate(baseMusicItem, sameFolderCover)
    );
    assert.ok(
      scoreCoverCandidate(baseMusicItem, sameFolderCover) >
        scoreCoverCandidate(baseMusicItem, parentCover)
    );
    assert.equal(scoreCoverCandidate(baseMusicItem, unrelatedCover), 0);

    const best = findBestLocalCover(baseMusicItem, [
      unrelatedCover,
      parentCover,
      sameFolderCover,
      exactMatch,
    ]);
    assert.equal(best?.url, 'blob:exact');
  });

  it('detects missing artwork and metadata fields accurately for music and movies', () => {
    const musicMissing = detectMissingFields(baseMusicItem);
    assert.deepEqual(musicMissing, ['artwork', 'artist', 'album', 'year', 'genre']);

    const movieMissing = detectMissingFields(baseMovieItem);
    assert.deepEqual(movieMissing, ['artwork', 'director', 'year', 'genre']);

    const completeMovie: MediaItem = {
      ...baseMovieItem,
      artworkUrl: '/src/assets/images/poster.jpg',
      director: 'A. Lin',
      year: 2024,
      genre: 'Documentary',
    };
    assert.deepEqual(detectMissingFields(completeMovie), []);
  });

  it('auto-matches local cover art during library audit and removes artwork from missing fields', () => {
    const candidates: LocalCoverCandidate[] = [
      {
        fileName: 'poster.jpg',
        folderPath: 'Movies/NorthernLight',
        url: 'blob:northern-poster',
      },
    ];
    const result = auditLibraryItems([baseMovieItem], candidates);
    assert.equal(result.autoMatchedArtwork['movie-1']?.url, 'blob:northern-poster');
    assert.equal(result.issues.length, 1);
    assert.equal(result.issues[0].missingFields.includes('artwork'), false);
    assert.equal(result.issues[0].suggestedCoverFileName, 'poster.jpg');
  });

  it('validates safe artwork URLs and rejects unsafe schemes', () => {
    assert.equal(isSafeArtworkUrl('https://example.com/poster.jpg'), true);
    assert.equal(isSafeArtworkUrl('/src/assets/images/cover.jpg'), true);
    assert.equal(isSafeArtworkUrl('blob:http://localhost:3000/abc'), true);
    assert.equal(isSafeArtworkUrl('data:image/png;base64,AAAA'), true);
    assert.equal(isSafeArtworkUrl('javascript:alert(1)'), false);
    assert.equal(isSafeArtworkUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeArtworkUrl('http://insecure.example.com/a.jpg'), false);
  });

  it('parses Kodi/Jellyfin XML .nfo and .json metadata sidecars', () => {
    const xml = `
      <movie>
        <title>Fjord &amp; Mist</title>
        <director>Soren Lind</director>
        <year>2023</year>
        <genre>Nature</genre>
        <thumb>https://images.example.com/fjord.jpg</thumb>
      </movie>
    `;
    const parsedXml = parseMetadataSidecar(xml, 'movie.nfo');
    assert.ok(parsedXml);
    assert.equal(parsedXml.title, 'Fjord & Mist');
    assert.equal(parsedXml.director, 'Soren Lind');
    assert.equal(parsedXml.year, 2023);
    assert.equal(parsedXml.genre, 'Nature');
    assert.equal(parsedXml.artworkUrl, 'https://images.example.com/fjord.jpg');

    const json = JSON.stringify({
      title: 'Evening Field Recording',
      artist: 'Nordic Soundscapes',
      album: 'Dusk Sessions',
      year: 2025,
      genre: 'Field Recording',
      artworkUrl: 'javascript:evil()',
    });
    const parsedJson = parseMetadataSidecar(json, 'metadata.json');
    assert.ok(parsedJson);
    assert.equal(parsedJson.artist, 'Nordic Soundscapes');
    assert.equal(parsedJson.album, 'Dusk Sessions');
    assert.equal(parsedJson.year, 2025);
    assert.equal(parsedJson.artworkUrl, undefined);
  });
});
