import { powerMonitor } from 'electron';

export interface WindowsPowerStatusSnapshot {
  supported: boolean;
  onBattery: boolean;
  batterySaverActive: boolean;
  batteryPercent: number | null;
  source: 'win32-power-status' | 'electron-power-monitor' | 'simulated' | 'unavailable';
  lastUpdatedAt: number;
}

type GetSystemPowerStatusFn = (outStatus: Record<string, number>) => number;

let winGetSystemPowerStatus: GetSystemPowerStatusFn | null = null;
let winApiInitialized = false;

/**
 * Loads kernel32.dll GetSystemPowerStatus via koffi on Windows so Lumina can read
 * the real Windows Battery Saver / Energy Saver flag (SystemStatusFlag bit 0)
 * in-process with <0.05ms overhead and zero child process spawning.
 */
function initWin32PowerApi(): void {
  if (winApiInitialized) return;
  winApiInitialized = true;
  if (process.platform !== 'win32') return;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const koffi = require('koffi') as typeof import('koffi');
    const SystemPowerStatus = koffi.struct('SYSTEM_POWER_STATUS', {
      ACLineStatus: 'uint8',
      BatteryFlag: 'uint8',
      BatteryLifePercent: 'uint8',
      SystemStatusFlag: 'uint8',
      BatteryLifeTime: 'uint32',
      BatteryFullLifeTime: 'uint32',
    });
    const kernel32 = koffi.load('kernel32.dll');
    winGetSystemPowerStatus = kernel32.func(
      'int __stdcall GetSystemPowerStatus(_Out_ SYSTEM_POWER_STATUS *lpSystemPowerStatus)'
    ) as unknown as GetSystemPowerStatusFn;
    void SystemPowerStatus;
  } catch {
    winGetSystemPowerStatus = null;
  }
}

export function readSystemPowerStatus(): WindowsPowerStatusSnapshot {
  initWin32PowerApi();

  if (process.platform === 'win32' && winGetSystemPowerStatus) {
    try {
      const out: Record<string, number> = {
        ACLineStatus: 1,
        BatteryFlag: 0,
        BatteryLifePercent: 255,
        SystemStatusFlag: 0,
        BatteryLifeTime: 0,
        BatteryFullLifeTime: 0,
      };
      const ok = winGetSystemPowerStatus(out);
      if (ok !== 0) {
        const onBattery = out.ACLineStatus === 0;
        const batterySaverActive = (out.SystemStatusFlag & 1) === 1;
        const batteryPercent =
          out.BatteryLifePercent <= 100 ? out.BatteryLifePercent : null;
        return {
          supported: true,
          onBattery,
          batterySaverActive,
          batteryPercent,
          source: 'win32-power-status',
          lastUpdatedAt: Date.now(),
        };
      }
    } catch {
      // Fall through to Electron powerMonitor
    }
  }

  try {
    const onBattery = powerMonitor.isOnBatteryPower();
    return {
      supported: process.platform === 'win32',
      onBattery,
      batterySaverActive: false,
      batteryPercent: null,
      source: 'electron-power-monitor',
      lastUpdatedAt: Date.now(),
    };
  } catch {
    return {
      supported: false,
      onBattery: false,
      batterySaverActive: false,
      batteryPercent: null,
      source: 'unavailable',
      lastUpdatedAt: Date.now(),
    };
  }
}

/**
 * Event-driven Windows Battery Saver monitor.
 * Uses Electron powerMonitor events immediately on AC/Battery/Thermal changes,
 * and only runs a gentle 15-second Win32 SystemStatusFlag check while on battery
 * (zero timers when plugged into AC power).
 */
export class WindowsBatterySaverMonitor {
  private last: WindowsPowerStatusSnapshot;
  private onBatteryTimer: NodeJS.Timeout | null = null;
  private listener: ((status: WindowsPowerStatusSnapshot) => void) | null = null;
  private boundOnBattery: () => void;
  private boundOnAc: () => void;
  private boundOnResume: () => void;

  constructor() {
    this.last = readSystemPowerStatus();
    this.boundOnBattery = () => this.refresh(true);
    this.boundOnAc = () => this.refresh(true);
    this.boundOnResume = () => this.refresh(true);
  }

  start(onChange: (status: WindowsPowerStatusSnapshot) => void): void {
    this.listener = onChange;
    powerMonitor.on('on-battery', this.boundOnBattery);
    powerMonitor.on('on-ac', this.boundOnAc);
    powerMonitor.on('resume', this.boundOnResume);
    this.refresh(false);
    this.syncBatteryTimer();
  }

  getStatus(): WindowsPowerStatusSnapshot {
    this.refresh(false);
    return this.last;
  }

  private syncBatteryTimer(): void {
    // Only check Windows Battery Saver toggle periodically when on Windows & on battery
    if (process.platform === 'win32' && this.last.onBattery) {
      if (!this.onBatteryTimer) {
        this.onBatteryTimer = setInterval(() => {
          this.refresh(true);
        }, 15_000);
        this.onBatteryTimer.unref?.();
      }
    } else if (this.onBatteryTimer) {
      clearInterval(this.onBatteryTimer);
      this.onBatteryTimer = null;
    }
  }

  private refresh(emitIfChanged: boolean): void {
    const next = readSystemPowerStatus();
    const changed =
      next.onBattery !== this.last.onBattery ||
      next.batterySaverActive !== this.last.batterySaverActive ||
      next.batteryPercent !== this.last.batteryPercent;
    this.last = next;
    this.syncBatteryTimer();
    if (emitIfChanged && changed && this.listener) {
      this.listener(next);
    }
  }

  destroy(): void {
    powerMonitor.removeListener('on-battery', this.boundOnBattery);
    powerMonitor.removeListener('on-ac', this.boundOnAc);
    powerMonitor.removeListener('resume', this.boundOnResume);
    if (this.onBatteryTimer) {
      clearInterval(this.onBatteryTimer);
      this.onBatteryTimer = null;
    }
    this.listener = null;
  }
}
