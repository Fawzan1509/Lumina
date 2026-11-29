import crypto from 'node:crypto';
import http from 'node:http';
import os from 'node:os';

export interface LanCatalogEntry {
  id: string;
  title: string;
  artist?: string;
  kind: 'video' | 'audio';
  durationSec: number;
}

export interface PartySuggestionItem {
  suggestionId: string;
  itemId: string;
  title: string;
  artist?: string;
  kind: 'video' | 'audio';
  guestName: string;
  requestedAt: number;
}

export interface LanRemoteState {
  currentTitle: string;
  status: string;
  currentTimeSec: number;
  durationSec: number;
  volume: number;
  muted: boolean;
  subtitleTracks: Array<{ id: string; label: string }>;
  audioTracks: Array<{ trackId: number; name: string }>;
  queueTitles: string[];
}

export interface LanRemoteCommand {
  action:
    | 'play-pause'
    | 'seek'
    | 'volume'
    | 'mute'
    | 'next'
    | 'prev'
    | 'select-subtitle'
    | 'select-audio';
  value?: number | string;
}

export interface LanServerStatus {
  partyEnabled: boolean;
  remoteEnabled: boolean;
  bindIp: string;
  port: number | null;
  partyUrl: string | null;
  remoteUrl: string | null;
  pairingCode: string;
  suggestions: PartySuggestionItem[];
}

/**
 * Validates that an IP address belongs strictly to a private RFC-1918 LAN subnet or loopback.
 */
export function isPrivateLanIp(rawAddress: string | undefined): boolean {
  if (!rawAddress) return false;
  const cleaned = rawAddress.replace(/^::ffff:/, '').trim();
  if (cleaned === '127.0.0.1' || cleaned === '::1') return true;
  const parts = cleaned.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

export function pickPreferredLanIpv4(): string {
  const nets = os.networkInterfaces();
  const candidates: string[] = [];
  for (const [ifaceName, infos] of Object.entries(nets)) {
    if (!infos) continue;
    for (const info of infos) {
      if (info.family === 'IPv4' && !info.internal && isPrivateLanIp(info.address)) {
        if (/wi-?fi|wlan|ethernet/i.test(ifaceName)) {
          return info.address;
        }
        candidates.push(info.address);
      }
    }
  }
  return candidates[0] ?? '127.0.0.1';
}

function generatePairingCode(): string {
  return String(crypto.randomInt(100000, 999999));
}

function constantTimePinMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided.trim(), 'utf8');
  const b = Buffer.from(expected.trim(), 'utf8');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPartyHtml(): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lumina Offline Party Queue</title>
<style>
body{font-family:system-ui,sans-serif;background:#111116;color:#f5f5f7;margin:0;padding:16px}
.card{background:#1b1b22;border:1px solid #2b2b36;border-radius:14px;padding:14px;margin-bottom:12px}
input,button{font:inherit;border-radius:10px;border:1px solid #333;padding:10px 12px}
input{background:#121218;color:#fff;width:100%;box-sizing:border-box;margin-bottom:10px}
button{background:#0071e3;color:#fff;border:none;font-weight:600;cursor:pointer}
.row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #262630}
.muted{color:#9a9aa6;font-size:13px}
</style></head><body>
<h2>Lumina Offline Party Queue</h2>
<p class="muted">Suggest songs or videos from the host's local library. No media files are shared or uploaded.</p>
<div class="card">
<input id="guest" placeholder="Your name (e.g. Alex)" maxlength="32">
<input id="q" placeholder="Filter host library...">
<div id="list">Loading library...</div>
</div>
<div class="card"><h3>Suggested Queue</h3><div id="sug">None yet</div></div>
<script>
async function refresh(){
  const res = await fetch('/api/party/state');
  const data = await res.json();
  const q = document.getElementById('q').value.toLowerCase();
  const items = (data.catalog||[]).filter(i => !q || i.title.toLowerCase().includes(q) || (i.artist||'').toLowerCase().includes(q));
  document.getElementById('list').innerHTML = items.slice(0,50).map(i =>
    '<div class="row"><div><b>'+i.title.replace(/</g,'&lt;')+'</b><div class="muted">'+(i.artist||i.kind)+'</div></div>'+
    '<button onclick="suggest(\''+i.id+'\')">Suggest</button></div>'
  ).join('') || '<p class="muted">No matching items</p>';
  document.getElementById('sug').innerHTML = (data.suggestions||[]).map(s =>
    '<div class="row"><span>'+s.title.replace(/</g,'&lt;')+' <span class="muted">('+s.guestName.replace(/</g,'&lt;')+')</span></span></div>'
  ).join('') || '<p class="muted">Waiting for host suggestions...</p>';
}
async function suggest(id){
  const guestName = document.getElementById('guest').value.trim() || 'Guest';
  await fetch('/api/party/suggest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({itemId:id,guestName})});
  refresh();
}
document.getElementById('q').addEventListener('input', refresh);
refresh(); setInterval(refresh, 4000);
</script></body></html>`;
}

function buildRemoteHtml(): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lumina Local Remote Control</title>
<style>
body{font-family:system-ui,sans-serif;background:#111116;color:#f5f5f7;margin:0;padding:16px}
.card{background:#1b1b22;border:1px solid #2b2b36;border-radius:14px;padding:14px;margin-bottom:12px}
input,button,select{font:inherit;border-radius:10px;border:1px solid #333;padding:10px 12px;color:#fff}
input,select{background:#121218;width:100%;box-sizing:border-box;margin-bottom:10px}
button{background:#0071e3;border:none;font-weight:600;cursor:pointer;margin:4px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.muted{color:#9a9aa6;font-size:13px}
</style></head><body>
<h2>Lumina Local Remote</h2>
<div class="card">
<label class="muted">6-Digit Pairing Code (shown on host PC):</label>
<input id="pin" placeholder="Enter pairing PIN" inputmode="numeric" maxlength="6">
<div id="now" style="font-weight:600">Loading...</div>
</div>
<div class="card grid">
<button onclick="cmd('prev')">Prev</button>
<button onclick="cmd('play-pause')">Play / Pause</button>
<button onclick="cmd('next')">Next</button>
<button onclick="cmd('seek',-10)">-10s</button>
<button onclick="cmd('mute')">Mute</button>
<button onclick="cmd('seek',10)">+10s</button>
</div>
<div class="card">
<label class="muted">Volume: <span id="volLbl">100%</span></label>
<input id="vol" type="range" min="0" max="2" step="0.05" value="1" oninput="cmd('volume', Number(this.value))">
<label class="muted">Subtitle Track</label>
<select id="subs" onchange="cmd('select-subtitle', this.value)"></select>
<label class="muted">Audio Track</label>
<select id="aud" onchange="cmd('select-audio', Number(this.value))"></select>
</div>
<script>
async function cmd(action, value){
  const pin = document.getElementById('pin').value.trim();
  const r = await fetch('/api/remote/command',{method:'POST',headers:{'Content-Type':'application/json','X-Lumina-Pin':pin},body:JSON.stringify({action,value})});
  if(r.status===401) alert('Invalid pairing PIN');
  refresh();
}
async function refresh(){
  const r = await fetch('/api/remote/state');
  const s = await r.json();
  document.getElementById('now').textContent = (s.currentTitle||'Nothing playing')+' · '+(s.status||'idle');
  document.getElementById('volLbl').textContent = Math.round((s.volume??1)*100)+'%';
  const subSel = document.getElementById('subs');
  if(subSel.options.length !== (s.subtitleTracks||[]).length + 1){
    subSel.innerHTML = '<option value="">Subtitles...</option>'+(s.subtitleTracks||[]).map(t=>'<option value="'+t.id+'">'+t.label.replace(/</g,'&lt;')+'</option>').join('');
  }
  const audSel = document.getElementById('aud');
  if(audSel.options.length !== (s.audioTracks||[]).length + 1){
    audSel.innerHTML = '<option value="">Audio Track...</option>'+(s.audioTracks||[]).map(a=>'<option value="'+a.trackId+'">'+a.name.replace(/</g,'&lt;')+'</option>').join('');
  }
}
refresh(); setInterval(refresh, 2500);
</script></body></html>`;
}

export class LocalLanServer {
  private server: http.Server | null = null;
  private bindIp = '127.0.0.1';
  private port: number | null = null;
  private partyEnabled = false;
  private remoteEnabled = false;
  private pairingCode = generatePairingCode();
  private catalog: LanCatalogEntry[] = [];
  private suggestions: PartySuggestionItem[] = [];
  private remoteState: LanRemoteState = {
    currentTitle: 'Idle',
    status: 'idle',
    currentTimeSec: 0,
    durationSec: 0,
    volume: 1,
    muted: false,
    subtitleTracks: [],
    audioTracks: [],
    queueTitles: [],
  };
  private onCommand: ((cmd: LanRemoteCommand) => void) | null = null;
  private onStatusChanged: ((status: LanServerStatus) => void) | null = null;

  setCallbacks(callbacks: {
    onCommand: (cmd: LanRemoteCommand) => void;
    onStatusChanged: (status: LanServerStatus) => void;
  }): void {
    this.onCommand = callbacks.onCommand;
    this.onStatusChanged = callbacks.onStatusChanged;
  }

  getStatus(): LanServerStatus {
    const base =
      this.server && this.port ? `http://${this.bindIp}:${this.port}` : null;
    return {
      partyEnabled: this.partyEnabled,
      remoteEnabled: this.remoteEnabled,
      bindIp: this.bindIp,
      port: this.port,
      partyUrl: this.partyEnabled && base ? `${base}/party` : null,
      remoteUrl: this.remoteEnabled && base ? `${base}/remote` : null,
      pairingCode: this.pairingCode,
      suggestions: [...this.suggestions],
    };
  }

  private notify(): void {
    this.onStatusChanged?.(this.getStatus());
  }

  updateCatalog(catalog: LanCatalogEntry[]): void {
    this.catalog = catalog.slice(0, 1000).map((c) => ({
      id: String(c.id),
      title: String(c.title).slice(0, 140),
      artist: c.artist ? String(c.artist).slice(0, 100) : undefined,
      kind: c.kind === 'audio' ? 'audio' : 'video',
      durationSec: Number.isFinite(c.durationSec) ? c.durationSec : 0,
    }));
  }

  updateRemoteState(state: LanRemoteState): void {
    this.remoteState = state;
  }

  regeneratePairingCode(): LanServerStatus {
    this.pairingCode = generatePairingCode();
    this.notify();
    return this.getStatus();
  }

  removeSuggestion(suggestionId: string): LanServerStatus {
    this.suggestions = this.suggestions.filter((s) => s.suggestionId !== suggestionId);
    this.notify();
    return this.getStatus();
  }

  moveSuggestion(suggestionId: string, delta: -1 | 1): LanServerStatus {
    const idx = this.suggestions.findIndex((s) => s.suggestionId === suggestionId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= this.suggestions.length) {
      return this.getStatus();
    }
    const copy = [...this.suggestions];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    this.suggestions = copy;
    this.notify();
    return this.getStatus();
  }

  async configure(opts: { partyEnabled?: boolean; remoteEnabled?: boolean }): Promise<LanServerStatus> {
    if (opts.partyEnabled !== undefined) this.partyEnabled = Boolean(opts.partyEnabled);
    if (opts.remoteEnabled !== undefined) this.remoteEnabled = Boolean(opts.remoteEnabled);

    const anyEnabled = this.partyEnabled || this.remoteEnabled;
    if (!anyEnabled) {
      this.stop();
      this.notify();
      return this.getStatus();
    }

    if (!this.server) {
      await this.start();
    }
    this.notify();
    return this.getStatus();
  }

  private async start(): Promise<void> {
    if (this.server) return;
    this.bindIp = pickPreferredLanIpv4();

    await new Promise<void>((resolve, reject) => {
      const server = http.createServer((req, res) => {
        if (!isPrivateLanIp(req.socket.remoteAddress)) {
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('Forbidden: Local LAN access only.');
          return;
        }

        const urlPath = (req.url || '/').split('?')[0];

        if (req.method === 'GET' && urlPath === '/party') {
          if (!this.partyEnabled) {
            res.writeHead(404);
            res.end('Offline Party Queue is off.');
            return;
          }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(buildPartyHtml());
          return;
        }

        if (req.method === 'GET' && urlPath === '/api/party/state') {
          if (!this.partyEnabled) {
            res.writeHead(404);
            res.end();
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ catalog: this.catalog, suggestions: this.suggestions }));
          return;
        }

        if (req.method === 'POST' && urlPath === '/api/party/suggest') {
          if (!this.partyEnabled) {
            res.writeHead(403);
            res.end('Party Queue disabled.');
            return;
          }
          let body = '';
          req.on('data', (chunk) => {
            body += chunk.toString('utf8');
            if (body.length > 4096) req.destroy();
          });
          req.on('end', () => {
            try {
              const parsed = JSON.parse(body) as { itemId?: string; guestName?: string };
              const item = this.catalog.find((c) => c.id === parsed.itemId);
              if (!item) {
                res.writeHead(404);
                res.end('Catalog item not found.');
                return;
              }
              if (this.suggestions.length < 50) {
                this.suggestions = [
                  ...this.suggestions,
                  {
                    suggestionId: `sug-${Date.now()}-${crypto.randomInt(100, 999)}`,
                    itemId: item.id,
                    title: item.title,
                    artist: item.artist,
                    kind: item.kind,
                    guestName: escapeHtml(String(parsed.guestName || 'Guest').slice(0, 32)),
                    requestedAt: Date.now(),
                  },
                ];
                this.notify();
              }
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: true }));
            } catch {
              res.writeHead(400);
              res.end('Invalid payload.');
            }
          });
          return;
        }

        if (req.method === 'GET' && urlPath === '/remote') {
          if (!this.remoteEnabled) {
            res.writeHead(404);
            res.end('Local Remote Control is off.');
            return;
          }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(buildRemoteHtml());
          return;
        }

        if (req.method === 'GET' && urlPath === '/api/remote/state') {
          if (!this.remoteEnabled) {
            res.writeHead(404);
            res.end();
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(this.remoteState));
          return;
        }

        if (req.method === 'POST' && urlPath === '/api/remote/command') {
          if (!this.remoteEnabled) {
            res.writeHead(403);
            res.end('Local Remote is off.');
            return;
          }
          const pinHeader = String(req.headers['x-lumina-pin'] || '');
          if (!constantTimePinMatch(pinHeader, this.pairingCode)) {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'Invalid pairing code.' }));
            return;
          }
          let body = '';
          req.on('data', (chunk) => {
            body += chunk.toString('utf8');
            if (body.length > 2048) req.destroy();
          });
          req.on('end', () => {
            try {
              const parsed = JSON.parse(body) as LanRemoteCommand;
              const allowed = new Set([
                'play-pause',
                'seek',
                'volume',
                'mute',
                'next',
                'prev',
                'select-subtitle',
                'select-audio',
              ]);
              if (!parsed || !allowed.has(parsed.action)) {
                res.writeHead(400);
                res.end('Invalid command.');
                return;
              }
              this.onCommand?.(parsed);
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: true }));
            } catch {
              res.writeHead(400);
              res.end('Invalid JSON.');
            }
          });
          return;
        }

        res.writeHead(404);
        res.end('Not found');
      });

      server.unref();
      server.once('error', reject);
      server.listen(0, this.bindIp, () => {
        const addr = server.address();
        this.port = typeof addr === 'object' && addr ? addr.port : null;
        this.server = server;
        resolve();
      });
    });
  }

  stop(): void {
    this.partyEnabled = false;
    this.remoteEnabled = false;
    this.port = null;
    if (this.server) {
      try {
        this.server.closeAllConnections?.();
        this.server.close();
      } catch {
        // Ignore teardown errors
      }
      this.server = null;
    }
  }
}
