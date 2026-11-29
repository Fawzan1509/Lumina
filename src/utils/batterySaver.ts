import type {
  BatterySaverControlMode,
  BatterySaverEffectiveState,
  BatterySaverPreferences,
  WindowsPowerStatus,
} from '../types/media';

export const DEFAULT_BATTERY_SAVER_PREFS: BatterySaverPreferences = {
  controlMode: 'follow-windows',
  manualEnabled: false,
  previousManualEnabled: false,
  preferHardwareDecode: true,
  disableAmbientLight: true,
  disableVisualizer: true,
  reduceAnimations: true,
  pauseBackgroundAudit: true,
};

export const DEFAULT_WINDOWS_POWER_STATUS: WindowsPowerStatus = {
  supported: false,
  onBattery: false,
  batterySaverActive: false,
  batteryPercent: null,
  source: 'unavailable',
  lastUpdatedAt: 0,
};

export interface BatterySaverTradeoffItem {
  id: string;
  label: string;
  effect: string;
  active: boolean;
}

export interface BatterySaverPolicy {
  /** Whether battery-saving playback optimizations are currently enforced */
  isActive: boolean;
  /** Short clear indicator: "Off" | "On" | "Following Windows battery saver" */
  statusLabel: 'Off' | 'On' | 'Following Windows battery saver';
  /** Detailed subtitle explaining why it is on/off */
  detailLabel: string;
  /** Effective state enum for badges and diagnostics */
  effectiveState: BatterySaverEffectiveState;
  /** Concrete playback behavior flags */
  suspendAmbientLight: boolean;
  suspendVisualizer: boolean;
  reduceUiAnimations: boolean;
  pauseBackgroundMetadataScan: boolean;
  preferHardwareAcceleration: boolean;
  /** Native frame/status poll interval in ms while actively playing (0 when paused/idle) */
  playbackStatusIntervalMs: number;
  /** Max native video frame presentation rate while battery-saving is active */
  maxCanvasFps: number;
  tradeoffs: BatterySaverTradeoffItem[];
}

/**
 * Resolves the effective battery-saving playback policy from user preferences
 * and the current Windows Battery Saver / Energy Saver state.
 *
 * Rules:
 * - In `manual` mode, the user's explicit `manualEnabled` setting always wins;
 *   Windows battery saver changes never override it.
 * - In `follow-windows` mode, when Windows battery saver is active, Lumina
 *   enables battery-saving behavior automatically; when Windows battery saver
 *   turns off, Lumina restores `manualEnabled` (the user's prior baseline).
 */
export function resolveBatterySaverPolicy(
  prefs: BatterySaverPreferences,
  winPower: WindowsPowerStatus
): BatterySaverPolicy {
  let isActive = false;
  let statusLabel: BatterySaverPolicy['statusLabel'] = 'Off';
  let detailLabel = 'Battery-saving mode is off. Full visual effects are enabled.';
  let effectiveState: BatterySaverEffectiveState = 'off';

  if (prefs.controlMode === 'follow-windows') {
    statusLabel = 'Following Windows battery saver';
    if (winPower.batterySaverActive) {
      isActive = true;
      effectiveState = 'following-windows-active';
      detailLabel =
        'Active automatically because Windows Battery Saver / Energy Saver is turned on.';
    } else {
      isActive = prefs.manualEnabled;
      effectiveState = isActive ? 'on' : 'following-windows-standby';
      if (!winPower.supported) {
        detailLabel = isActive
          ? 'Manual battery saving is on (Windows power status unavailable in browser preview).'
          : 'Waiting for Windows Battery Saver (standby in browser preview).';
      } else if (isActive) {
        detailLabel =
          'Windows Battery Saver is off; your saved baseline preference keeps battery saving on.';
      } else {
        detailLabel = winPower.onBattery
          ? 'On battery power. Lumina will enable battery saving automatically when Windows Battery Saver activates.'
          : 'Plugged in. Lumina will enable battery saving automatically if Windows Battery Saver turns on.';
      }
    }
  } else {
    isActive = prefs.manualEnabled;
    statusLabel = isActive ? 'On' : 'Off';
    effectiveState = isActive ? 'on' : 'off';
    detailLabel = isActive
      ? 'Manually enabled. Nonessential visual effects and background updates are reduced.'
      : 'Manually off. Windows Battery Saver will not override this setting.';
  }

  const suspendAmbientLight = isActive && prefs.disableAmbientLight;
  const suspendVisualizer = isActive && prefs.disableVisualizer;
  const reduceUiAnimations = isActive && prefs.reduceAnimations;
  const pauseBackgroundMetadataScan = isActive && prefs.pauseBackgroundAudit;
  const preferHardwareAcceleration = isActive ? true : prefs.preferHardwareDecode;

  const tradeoffs: BatterySaverTradeoffItem[] = [
    {
      id: 'hw-decode',
      label: 'Hardware-accelerated decoding',
      effect:
        'Prefers GPU hardware video decoding (D3D11VA / DXVA2 in libVLC) to minimize CPU wakeups.',
      active: isActive && preferHardwareAcceleration,
    },
    {
      id: 'ambient-light',
      label: 'Ambient-light surround glow',
      effect:
        'Suspends real-time 16×9 canvas pixel readbacks and backdrop glow blending (~7 FPS canvas draws eliminated).',
      active: suspendAmbientLight,
    },
    {
      id: 'visualizer',
      label: 'Live audio spectrum visualizer',
      effect:
        'Stops the 120ms Web Audio AnalyserNode polling timer while keeping audio playback and EQ active.',
      active: suspendVisualizer,
    },
    {
      id: 'animations',
      label: 'UI transitions & motion',
      effect:
        'Disables nonessential CSS transitions and card hover scale transforms to reduce compositor repaints.',
      active: reduceUiAnimations,
    },
    {
      id: 'status-cadence',
      label: 'Playback status sync cadence',
      effect:
        'Reduces playback status sync from 250ms to 1000ms while playing, and halts timers completely when paused or idle.',
      active: isActive,
    },
    {
      id: 'metadata-worker',
      label: 'Automatic background metadata refresh',
      effect:
        'Defers automatic background artwork/metadata worker re-scans until battery saving turns off (manual scans still work).',
      active: pauseBackgroundMetadataScan,
    },
  ];

  return {
    isActive,
    statusLabel,
    detailLabel,
    effectiveState,
    suspendAmbientLight,
    suspendVisualizer,
    reduceUiAnimations,
    pauseBackgroundMetadataScan,
    preferHardwareAcceleration,
    playbackStatusIntervalMs: isActive ? 1000 : 250,
    maxCanvasFps: isActive ? 30 : 60,
    tradeoffs,
  };
}

/**
 * Handles a quick user toggle of Battery Saving from playback controls.
 * Explicitly sets Manual mode so the user's deliberate click is respected
 * until they switch back to Follow Windows.
 */
export function toggleBatterySaverQuick(
  prefs: BatterySaverPreferences,
  winPower: WindowsPowerStatus
): BatterySaverPreferences {
  const current = resolveBatterySaverPolicy(prefs, winPower);
  const nextEnabled = !current.isActive;
  return {
    ...prefs,
    controlMode: 'manual',
    manualEnabled: nextEnabled,
    previousManualEnabled: nextEnabled,
  };
}

/**
 * Switches between `manual` and `follow-windows` control modes cleanly,
 * preserving the user's baseline setting so turning Windows battery saver
 * off restores what the user had before.
 */
export function setBatterySaverControlMode(
  prefs: BatterySaverPreferences,
  nextMode: BatterySaverControlMode
): BatterySaverPreferences {
  if (nextMode === prefs.controlMode) return prefs;
  if (nextMode === 'follow-windows') {
    return {
      ...prefs,
      controlMode: 'follow-windows',
      previousManualEnabled: prefs.manualEnabled,
    };
  }
  return {
    ...prefs,
    controlMode: 'manual',
    manualEnabled: prefs.previousManualEnabled,
  };
}
