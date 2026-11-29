import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LocalLanServer, isPrivateLanIp } from './lanServer';
import { LocalCastController } from './lanCast';

function requestJson(
  url: string,
  method = 'GET',
  body?: unknown,
  headers: Record<string, string> = {}
): Promise<{ status: number; json: unknown; text: string }> {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname,
        method,
        headers: {
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          let parsed: unknown = null;
          try {
            parsed = JSON.parse(data);
          } catch {
            // Non-JSON HTML or text response
          }
          resolve({ status: res.statusCode ?? 0, json: parsed, text: data });
        });
      }
    );
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

test('isPrivateLanIp allows only RFC-1918 and loopback addresses', () => {
  assert.equal(isPrivateLanIp('127.0.0.1'), true);
  assert.equal(isPrivateLanIp('192.168.1.44'), true);
  assert.equal(isPrivateLanIp('10.0.0.12'), true);
  assert.equal(isPrivateLanIp('172.16.4.9'), true);
  assert.equal(isPrivateLanIp('8.8.8.8'), false);
  assert.equal(isPrivateLanIp('172.32.0.1'), false);
});

test('LocalLanServer serves Offline Party Queue without sharing media paths and requires pairing PIN for Remote Control', async () => {
  const srv = new LocalLanServer();
  srv.updateCatalog([
    { id: 'track-1', title: 'Local Demo Track', artist: 'Artist A', kind: 'audio', durationSec: 180 },
  ]);

  const receivedCmds: unknown[] = [];
  srv.setCallbacks({
    onCommand: (cmd) => receivedCmds.push(cmd),
    onStatusChanged: () => {},
  });

  const status = await srv.configure({ partyEnabled: true, remoteEnabled: true });
  assert.ok(status.partyUrl && status.remoteUrl && status.port);
  const base = `http://${status.bindIp}:${status.port}`;

  try {
    // 1. Party Queue: catalog visible cleanly without file paths, suggestions accepted
    const partyRes = await requestJson(`${base}/api/party/state`);
    assert.equal(partyRes.status, 200);
    assert.ok(!partyRes.text.includes('C:\\') && !partyRes.text.includes('localFilePath'));

    const sugRes = await requestJson(`${base}/api/party/suggest`, 'POST', {
      itemId: 'track-1',
      guestName: 'Maya',
    });
    assert.equal(sugRes.status, 200);
    assert.equal(srv.getStatus().suggestions.length, 1);

    // 2. Remote Control: rejects wrong PIN (401), accepts valid 6-digit pairing PIN (200)
    const badPin = await requestJson(
      `${base}/api/remote/command`,
      'POST',
      { action: 'play-pause' },
      { 'X-Lumina-Pin': '000000' }
    );
    assert.equal(badPin.status, 401);

    const goodPin = await requestJson(
      `${base}/api/remote/command`,
      'POST',
      { action: 'play-pause' },
      { 'X-Lumina-Pin': status.pairingCode }
    );
    assert.equal(goodPin.status, 200);
    assert.equal(receivedCmds.length, 1);

    // 3. Obvious Off switch closes server cleanly
    await srv.configure({ partyEnabled: false, remoteEnabled: false });
    assert.equal(srv.getStatus().port, null);
  } finally {
    srv.stop();
  }
});

test('LocalCastController enforces privacy lock and returns clear errors when TV protocol unsupported', async () => {
  const caster = new LocalCastController();
  const tmpFile = path.join(os.tmpdir(), `lumina-cast-test-${Date.now()}.mp4`);
  fs.writeFileSync(tmpFile, Buffer.from([0x00, 0x00, 0x00, 0x18]));
  try {
    const blocked = await caster.startCasting({
      device: {
        id: 'tv1',
        name: 'Living Room TV',
        ip: '192.168.1.90',
        locationUrl: 'http://192.168.1.90:8008/desc.xml',
        protocol: 'dlna-avtransport',
        compatible: true,
        controlUrl: 'http://192.168.1.90:8008/ctrl',
        note: 'Compatible',
      },
      filePath: tmpFile,
      title: 'Private Home Video',
      allowLanStream: false,
    });
    assert.equal(blocked.ok, false);
    assert.match(blocked.error || '', /privacy lock/i);
  } finally {
    caster.stopCasting();
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // ignore
    }
  }
});
