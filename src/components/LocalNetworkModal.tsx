// Lumina Media Player — local network streaming & cast modal
import {
  ArrowDown,
  ArrowUp,
  Cast,
  Check,
  KeyRound,
  Power,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { CastTvDevice, LanServerStatus } from '../types/desktop';
import type { MediaItem } from '../types/media';
import { buildQrMatrix } from '../utils/qrCode';

interface LocalNetworkModalProps {
  open: boolean;
  isElectronDesktop: boolean;
  lanStatus: LanServerStatus | null;
  currentItem: MediaItem | null;
  onClose: () => void;
  onConfigureLan: (opts: { partyEnabled?: boolean; remoteEnabled?: boolean }) => Promise<void>;
  onRegeneratePin: () => Promise<void>;
  onApproveSuggestion: (suggestionId: string, itemId: string) => Promise<void>;
  onMoveSuggestion: (suggestionId: string, delta: -1 | 1) => Promise<void>;
  onRemoveSuggestion: (suggestionId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

function QrSvg({ text }: { text: string }) {
  const matrix = useMemo(() => buildQrMatrix(text), [text]);
  const size = matrix.length;
  return (
    <svg
      width={128}
      height={128}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`Local QR code for ${text}`}
      className="rounded-lg bg-white p-1.5"
    >
      {matrix.map((row, y) =>
        row.map((dark, x) =>
          dark ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#111114" /> : null
        )
      )}
    </svg>
  );
}

export function LocalNetworkModal({
  open,
  isElectronDesktop,
  lanStatus,
  currentItem,
  onClose,
  onConfigureLan,
  onRegeneratePin,
  onApproveSuggestion,
  onMoveSuggestion,
  onRemoveSuggestion,
  onNotify,
}: LocalNetworkModalProps) {
  const [tab, setTab] = useState<'party' | 'remote' | 'cast'>('party');
  const [castDevices, setCastDevices] = useState<CastTvDevice[]>([]);
  const [castNote, setCastNote] = useState(
    'Scan your local Wi-Fi network for UPnP / DLNA MediaRenderer TVs.'
  );
  const [scanningCast, setScanningCast] = useState(false);
  const [allowLanCastStream, setAllowLanCastStream] = useState(false);
  const [castingToName, setCastingToName] = useState<string | null>(null);

  useEffect(() => {
    if (!open || tab !== 'cast' || !isElectronDesktop) return;
    // Do not auto-scan unless user triggers scan cleanly or opens Cast tab once
  }, [open, tab, isElectronDesktop]);

  if (!open) return null;

  const handleScanCast = async () => {
    if (!window.luminaDesktop?.castDiscoverDevices) {
      setCastNote('TV discovery runs inside the Windows desktop app on your local Wi-Fi.');
      return;
    }
    setScanningCast(true);
    try {
      const res = await window.luminaDesktop.castDiscoverDevices();
      setCastDevices(res.devices);
      setCastNote(res.diagnosticNote);
    } catch {
      setCastNote('Local multicast SSDP discovery failed on this network adapter.');
    } finally {
      setScanningCast(false);
    }
  };

  const handleCastToDevice = async (device: CastTvDevice) => {
    if (!currentItem?.localFilePath || !window.luminaDesktop?.castStart) {
      onNotify('Select an imported local video or audio file first to cast over LAN.');
      return;
    }
    const res = await window.luminaDesktop.castStart({
      device,
      filePath: currentItem.localFilePath,
      title: currentItem.title,
      allowLanStream: allowLanCastStream,
    });
    if (res.ok) {
      setCastingToName(device.name);
      onNotify(`Casting "${currentItem.title}" to ${device.name} on local Wi-Fi.`);
    } else {
      onNotify(res.error || 'Casting failed.');
    }
  };

  const partyOn = Boolean(lanStatus?.partyEnabled);
  const remoteOn = Boolean(lanStatus?.remoteEnabled);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Local Network Features: Party Queue, Remote Control and Cast to TV"
      data-testid="local-network-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-black/[0.09] bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#17171D]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/[0.08] px-6 py-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <Wifi className="h-5 w-5 text-[#0071E3]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-[17px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                Local Wi-Fi Network Tools
              </h2>
              <p className="text-[11.5px] text-neutral-500">
                Strictly local LAN binding (RFC-1918 private subnet only) — never exposed to the public internet.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close local network modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-black/5 dark:text-neutral-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-black/[0.07] bg-[#F5F5F7]/70 px-6 py-2.5 dark:border-white/[0.08] dark:bg-[#141419]">
          <button
            type="button"
            data-testid="lan-tab-party"
            onClick={() => setTab('party')}
            className={`inline-flex h-8.5 items-center gap-1.5 rounded-xl px-3 text-[12px] font-medium ${
              tab === 'party'
                ? 'bg-[#0071E3] text-white'
                : 'bg-black/[0.05] text-neutral-700 dark:bg-white/[0.07] dark:text-neutral-300'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Offline Party Queue {partyOn ? '(On)' : '(Off)'}</span>
          </button>
          <button
            type="button"
            data-testid="lan-tab-remote"
            onClick={() => setTab('remote')}
            className={`inline-flex h-8.5 items-center gap-1.5 rounded-xl px-3 text-[12px] font-medium ${
              tab === 'remote'
                ? 'bg-[#0071E3] text-white'
                : 'bg-black/[0.05] text-neutral-700 dark:bg-white/[0.07] dark:text-neutral-300'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>Local Remote {remoteOn ? '(On)' : '(Off)'}</span>
          </button>
          <button
            type="button"
            data-testid="lan-tab-cast"
            onClick={() => setTab('cast')}
            className={`inline-flex h-8.5 items-center gap-1.5 rounded-xl px-3 text-[12px] font-medium ${
              tab === 'cast'
                ? 'bg-[#0071E3] text-white'
                : 'bg-black/[0.05] text-neutral-700 dark:bg-white/[0.07] dark:text-neutral-300'
            }`}
          >
            <Cast className="h-3.5 w-3.5" />
            <span>Cast to TV</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-[12.5px]">
          {/* Offline Party Queue */}
          {tab === 'party' && (
            <div data-testid="lan-party-panel" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/[0.08] bg-neutral-50/70 p-4 dark:border-white/[0.08] dark:bg-white/[0.03]">
                <div>
                  <p className="font-semibold text-[#1D1D1F] dark:text-white">
                    Offline Party Queue (Host Controlled)
                  </p>
                  <p className="text-[11.5px] text-neutral-500">
                    Guests browse titles in your local library via QR code and suggest items. Zero media files are ever served or shared.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="lan-party-toggle"
                  onClick={() => void onConfigureLan({ partyEnabled: !partyOn })}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 font-medium text-white ${
                    partyOn ? 'bg-red-600 hover:bg-red-700' : 'bg-[#0071E3] hover:bg-[#0077ED]'
                  }`}
                >
                  <Power className="h-4 w-4" />
                  <span>{partyOn ? 'Turn Party Queue Off' : 'Start Party Queue'}</span>
                </button>
              </div>

              {partyOn && lanStatus?.partyUrl && (
                <div className="flex flex-wrap items-center gap-5 rounded-xl border border-[#0071E3]/25 bg-[#0071E3]/[0.06] p-4">
                  <QrSvg text={lanStatus.partyUrl} />
                  <div className="space-y-1.5">
                    <p className="flex items-center gap-1.5 font-semibold text-[#1D1D1F] dark:text-white">
                      <QrCode className="h-4 w-4 text-[#0071E3]" />
                      Scan on Same Wi-Fi Network
                    </p>
                    <p className="font-mono-tabular text-[12px] text-[#0071E3] dark:text-[#66B2FF]">
                      {lanStatus.partyUrl}
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      Bound to local adapter IP {lanStatus.bindIp}. External/public IPs rejected automatically.
                    </p>
                  </div>
                </div>
              )}

              {/* Guest Suggestions Queue */}
              <div className="space-y-2">
                <h3 className="font-semibold text-[#1D1D1F] dark:text-white">
                  Guest Suggestions Pending Approval ({lanStatus?.suggestions.length ?? 0})
                </h3>
                {!lanStatus?.suggestions.length ? (
                  <p className="rounded-xl border border-dashed border-black/[0.12] px-4 py-6 text-center text-neutral-500">
                    No guest suggestions yet. Turn Party Queue on above and share the QR code.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {lanStatus.suggestions.map((sug) => (
                      <div
                        key={sug.suggestionId}
                        className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.08] bg-white px-3.5 py-2.5 dark:border-white/[0.08] dark:bg-[#121216]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#1D1D1F] dark:text-white">
                            {sug.title}
                          </p>
                          <p className="text-[11px] text-neutral-500">
                            Suggested by {sug.guestName} · {sug.kind.toUpperCase()}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void onApproveSuggestion(sug.suggestionId, sug.itemId)}
                            className="inline-flex h-7.5 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-medium text-white hover:bg-emerald-700"
                          >
                            <Check className="h-3 w-3" />
                            <span>Approve &amp; Queue</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onMoveSuggestion(sug.suggestionId, -1)}
                            aria-label="Move suggestion up"
                            className="flex h-7.5 w-7.5 items-center justify-center rounded-lg bg-black/[0.06] dark:bg-white/[0.08]"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onMoveSuggestion(sug.suggestionId, 1)}
                            aria-label="Move suggestion down"
                            className="flex h-7.5 w-7.5 items-center justify-center rounded-lg bg-black/[0.06] dark:bg-white/[0.08]"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onRemoveSuggestion(sug.suggestionId)}
                            aria-label="Remove suggestion"
                            className="flex h-7.5 w-7.5 items-center justify-center rounded-lg text-neutral-400 hover:text-red-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Local Remote Control */}
          {tab === 'remote' && (
            <div data-testid="lan-remote-panel" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/[0.08] bg-neutral-50/70 p-4 dark:border-white/[0.08] dark:bg-white/[0.03]">
                <div>
                  <p className="font-semibold text-[#1D1D1F] dark:text-white">
                    Local Phone Web Remote
                  </p>
                  <p className="text-[11.5px] text-neutral-500">
                    Control Play/Pause, Seek, Volume, Subtitles, Audio Tracks &amp; Queue from your phone on the same Wi-Fi. Requires the pairing PIN below.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="lan-remote-toggle"
                  onClick={() => void onConfigureLan({ remoteEnabled: !remoteOn })}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 font-medium text-white ${
                    remoteOn ? 'bg-red-600 hover:bg-red-700' : 'bg-[#0071E3] hover:bg-[#0077ED]'
                  }`}
                >
                  <Power className="h-4 w-4" />
                  <span>{remoteOn ? 'Turn Remote Off' : 'Turn Remote On'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-black/[0.08] bg-white p-4 dark:border-white/[0.08] dark:bg-[#121216]">
                <div className="flex items-center gap-3">
                  <KeyRound className="h-5 w-5 text-[#0071E3]" />
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.06em] text-neutral-500">
                      Local Pairing Code (PIN)
                    </p>
                    <p
                      data-testid="lan-pairing-code"
                      className="font-mono-tabular text-[22px] font-bold tracking-[0.18em] text-[#1D1D1F] dark:text-white"
                    >
                      {lanStatus?.pairingCode ?? '------'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onRegeneratePin()}
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-xl bg-black/[0.06] px-3 text-[12px] font-medium hover:bg-black/[0.1] dark:bg-white/[0.08]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>New Pairing Code</span>
                </button>
              </div>

              {remoteOn && lanStatus?.remoteUrl && (
                <div className="flex flex-wrap items-center gap-5 rounded-xl border border-[#0071E3]/25 bg-[#0071E3]/[0.06] p-4">
                  <QrSvg text={lanStatus.remoteUrl} />
                  <div className="space-y-1">
                    <p className="font-semibold text-[#1D1D1F] dark:text-white">
                      Open on Your Phone
                    </p>
                    <p className="font-mono-tabular text-[12px] text-[#0071E3] dark:text-[#66B2FF]">
                      {lanStatus.remoteUrl}
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      Protected by private-subnet IP filter + timing-safe 6-digit PIN verification.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Cast to TV */}
          {tab === 'cast' && (
            <div data-testid="lan-cast-panel" className="space-y-4">
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.07] p-3.5 text-emerald-800 dark:text-emerald-200 space-y-2">
                <p className="flex items-center gap-2 font-medium">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  Privacy Lock: Original files stay private on disk unless you explicitly enable temporary local LAN streaming to a chosen TV.
                </p>
                <label className="flex items-center gap-2 text-[12px]">
                  <input
                    type="checkbox"
                    checked={allowLanCastStream}
                    onChange={(e) => setAllowLanCastStream(e.target.checked)}
                    data-testid="cast-allow-lan-checkbox"
                    className="h-4 w-4 rounded accent-[#0071E3]"
                  />
                  <span>Allow temporary tokenized LAN stream to selected compatible TV</span>
                </label>
              </div>

              <div className="flex items-center justify-between gap-3">
                <p className="text-[12px] text-neutral-500">{castNote}</p>
                <div className="flex items-center gap-2 shrink-0">
                  {castingToName && (
                    <button
                      type="button"
                      onClick={() => {
                        void window.luminaDesktop?.castStop();
                        setCastingToName(null);
                      }}
                      className="h-8.5 rounded-xl bg-red-600 px-3 text-[12px] font-medium text-white"
                    >
                      Stop Cast ({castingToName})
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={scanningCast}
                    data-testid="cast-scan-btn"
                    onClick={() => void handleScanCast()}
                    className="inline-flex h-8.5 items-center gap-1.5 rounded-xl bg-[#0071E3] px-3.5 text-[12px] font-medium text-white disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${scanningCast ? 'animate-spin' : ''}`} />
                    <span>{scanningCast ? 'Scanning Wi-Fi...' : 'Scan Local TVs'}</span>
                  </button>
                </div>
              </div>

              {castDevices.length > 0 && (
                <div className="space-y-2">
                  {castDevices.map((dev) => (
                    <div
                      key={dev.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/[0.08] bg-white p-3.5 dark:border-white/[0.08] dark:bg-[#121216]"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#1D1D1F] dark:text-white">
                          {dev.name}{' '}
                          <span className="font-mono-tabular text-[11px] font-normal text-neutral-500">
                            ({dev.ip})
                          </span>
                        </p>
                        <p className="text-[11.5px] text-neutral-500">{dev.note}</p>
                      </div>
                      <button
                        type="button"
                        disabled={!dev.compatible}
                        onClick={() => void handleCastToDevice(dev)}
                        className="h-8 rounded-lg bg-[#0071E3] px-3 text-[11.5px] font-medium text-white disabled:opacity-45"
                      >
                        {dev.compatible ? 'Cast Current Media' : 'Unsupported Protocol'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
