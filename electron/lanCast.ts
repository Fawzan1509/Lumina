import dgram from 'node:dgram';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { isPrivateLanIp, pickPreferredLanIpv4 } from './lanServer';

export interface CastTvDevice {
  id: string;
  name: string;
  ip: string;
  locationUrl: string;
  protocol: 'dlna-avtransport' | 'dial-cast' | 'other-upnp';
  compatible: boolean;
  controlUrl?: string;
  note: string;
}

function parseSsdpHeaders(raw: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      map[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim();
    }
  }
  return map;
}

async function fetchLanDeviceXml(locationUrl: string): Promise<{
  friendlyName?: string;
  avTransportControlUrl?: string;
}> {
  const parsed = new URL(locationUrl);
  if (!isPrivateLanIp(parsed.hostname)) {
    throw new Error('Blocked non-LAN device description URL');
  }
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 1400);
  try {
    const res = await fetch(locationUrl, { signal: ctrl.signal });
    const xml = await res.text();
    const friendlyMatch = xml.match(/<friendlyName>([^<]+)<\/friendlyName>/i);
    let avControl: string | undefined;
    const svcBlocks = xml.match(/<service>[\s\S]*?<\/service>/gi) || [];
    for (const blk of svcBlocks) {
      if (/urn:schemas-upnp-org:service:AVTransport/i.test(blk)) {
        const cMatch = blk.match(/<controlURL>([^<]+)<\/controlURL>/i);
        if (cMatch?.[1]) {
          avControl = new URL(cMatch[1], `${parsed.protocol}//${parsed.host}`).toString();
          break;
        }
      }
    }
    return { friendlyName: friendlyMatch?.[1]?.trim(), avTransportControlUrl: avControl };
  } finally {
    clearTimeout(t);
  }
}

export async function discoverLocalCastDevices(timeoutMs = 2000): Promise<{
  devices: CastTvDevice[];
  diagnosticNote: string;
}> {
  const discoveredRaw = new Map<string, { ip: string; location: string; st: string; server: string }>();

  await new Promise<void>((resolve) => {
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const targets = [
      'urn:schemas-upnp-org:device:MediaRenderer:1',
      'urn:dial-multiscreen-org:service:dial:1',
    ];

    const finish = () => {
      try {
        socket.close();
      } catch {
        // Ignore
      }
      resolve();
    };

    const timer = setTimeout(finish, timeoutMs);

    socket.on('error', () => {
      clearTimeout(timer);
      finish();
    });

    socket.on('message', (msg, rinfo) => {
      if (!isPrivateLanIp(rinfo.address)) return;
      const headers = parseSsdpHeaders(msg.toString('utf8'));
      const loc = headers['location'];
      if (!loc) return;
      discoveredRaw.set(loc, {
        ip: rinfo.address,
        location: loc,
        st: headers['st'] || '',
        server: headers['server'] || '',
      });
    });

    socket.bind(0, () => {
      for (const st of targets) {
        const packet = Buffer.from(
          `M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 1\r\nST: ${st}\r\n\r\n`,
          'utf8'
        );
        socket.send(packet, 0, packet.length, 1900, '239.255.255.250');
      }
    });
  });

  const devices: CastTvDevice[] = [];
  for (const entry of discoveredRaw.values()) {
    try {
      const info = await fetchLanDeviceXml(entry.location);
      const isDlna = Boolean(info.avTransportControlUrl) || /MediaRenderer/i.test(entry.st);
      const isDial = /dial-multiscreen/i.test(entry.st);
      devices.push({
        id: `${entry.ip}-${Buffer.from(entry.location).toString('base64').slice(0, 10)}`,
        name: info.friendlyName || `LAN TV (${entry.ip})`,
        ip: entry.ip,
        locationUrl: entry.location,
        protocol: isDlna ? 'dlna-avtransport' : isDial ? 'dial-cast' : 'other-upnp',
        compatible: Boolean(info.avTransportControlUrl),
        controlUrl: info.avTransportControlUrl,
        note: info.avTransportControlUrl
          ? 'Compatible UPnP/DLNA MediaRenderer on local Wi-Fi.'
          : isDial
          ? 'DIAL / Chromecast device detected; requires app receiver (direct local DLNA push unsupported on this device).'
          : 'Non-renderer UPnP device.',
      });
    } catch {
      // Ignore unreachable LAN XML endpoint
    }
  }

  const diagnosticNote =
    devices.length === 0
      ? 'No compatible DLNA / Smart TV renderers responded on your local Wi-Fi (SSDP 239.255.255.250:1900). Ensure your TV is on the same Wi-Fi subnet and Windows Firewall permits local multicast.'
      : `Found ${devices.filter((d) => d.compatible).length} compatible DLNA renderer(s) on your local network.`;

  return { devices, diagnosticNote };
}

export class LocalCastController {
  private streamServer: http.Server | null = null;
  private activeControlUrl: string | null = null;
  private activeToken: string | null = null;

  async startCasting(params: {
    device: CastTvDevice;
    filePath: string;
    title: string;
    allowLanStream: boolean;
  }): Promise<{ ok: boolean; error?: string }> {
    if (!params.allowLanStream) {
      return {
        ok: false,
        error: 'Local media privacy lock is ON. Enable "Allow temporary LAN stream to selected TV" first.',
      };
    }
    if (!params.device.compatible || !params.device.controlUrl) {
      return {
        ok: false,
        error: `${params.device.name} does not expose a UPnP AVTransport control endpoint for direct local playback.`,
      };
    }
    if (!params.filePath || !fs.existsSync(params.filePath)) {
      return { ok: false, error: 'Selected local media file could not be read on disk.' };
    }

    this.stopCasting();

    const lanIp = pickPreferredLanIpv4();
    const token = `cast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const absPath = path.resolve(params.filePath);
    const stat = fs.statSync(absPath);

    const port = await new Promise<number>((resolve, reject) => {
      const srv = http.createServer((req, res) => {
        if (!isPrivateLanIp(req.socket.remoteAddress) || req.url !== `/${token}`) {
          res.writeHead(403);
          res.end();
          return;
        }
        const range = req.headers.range;
        if (range) {
          const m = /bytes=(\d+)-(\d*)/.exec(range);
          const start = m ? Number(m[1]) : 0;
          const end = m?.[2] ? Number(m[2]) : stat.size - 1;
          res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            'Content-Type': 'application/octet-stream',
          });
          fs.createReadStream(absPath, { start, end }).pipe(res);
        } else {
          res.writeHead(200, {
            'Content-Length': stat.size,
            'Accept-Ranges': 'bytes',
            'Content-Type': 'application/octet-stream',
          });
          fs.createReadStream(absPath).pipe(res);
        }
      });
      srv.unref();
      srv.once('error', reject);
      srv.listen(0, lanIp, () => {
        const addr = srv.address();
        resolve(typeof addr === 'object' && addr ? addr.port : 0);
      });
      this.streamServer = srv;
    });

    const streamUri = `http://${lanIp}:${port}/${token}`;
    this.activeToken = token;
    this.activeControlUrl = params.device.controlUrl;

    const soapSetUri = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">
  <s:Body><u:SetAVTransportURI xmlns:u="urn:schemas-upnp-org:service:AVTransport:1">
    <InstanceID>0</InstanceID><CurrentURI>${streamUri}</CurrentURI><CurrentURIMetaData></CurrentURIMetaData>
  </u:SetAVTransportURI></s:Body>
</s:Envelope>`;

    try {
      const res1 = await fetch(params.device.controlUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/xml; charset="utf-8"',
          SOAPACTION: '"urn:schemas-upnp-org:service:AVTransport:1#SetAVTransportURI"',
        },
        body: soapSetUri,
      });
      if (!res1.ok) {
        this.stopCasting();
        return { ok: false, error: `TV rejected stream setup (HTTP ${res1.status}).` };
      }

      const soapPlay = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">
  <s:Body><u:Play xmlns:u="urn:schemas-upnp-org:service:AVTransport:1"><InstanceID>0</InstanceID><Speed>1</Speed></u:Play></s:Body>
</s:Envelope>`;
      await fetch(params.device.controlUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/xml; charset="utf-8"',
          SOAPACTION: '"urn:schemas-upnp-org:service:AVTransport:1#Play"',
        },
        body: soapPlay,
      });
      return { ok: true };
    } catch (err) {
      this.stopCasting();
      return {
        ok: false,
        error: err instanceof Error ? `Cast failed: ${err.message}` : 'Unable to reach TV over LAN.',
      };
    }
  }

  stopCasting(): void {
    this.activeToken = null;
    if (this.activeControlUrl) {
      const ctrl = this.activeControlUrl;
      this.activeControlUrl = null;
      const soapStop = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">
  <s:Body><u:Stop xmlns:u="urn:schemas-upnp-org:service:AVTransport:1"><InstanceID>0</InstanceID></u:Stop></s:Body>
</s:Envelope>`;
      void fetch(ctrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/xml; charset="utf-8"',
          SOAPACTION: '"urn:schemas-upnp-org:service:AVTransport:1#Stop"',
        },
        body: soapStop,
      }).catch(() => {});
    }
    if (this.streamServer) {
      try {
        this.streamServer.closeAllConnections?.();
        this.streamServer.close();
      } catch {
        // Ignore
      }
      this.streamServer = null;
    }
  }
}
