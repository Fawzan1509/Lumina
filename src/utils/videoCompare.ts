// Lumina Media Player — side-by-side video comparison policy & drift sync
export interface CompareResourcePolicy {
  allowed: boolean;
  limitedMode: boolean;
  maxPlaybackRate: number;
  reason?: string;
}

export function evaluateCompareResourcePolicy(params: {
  batterySaverActive: boolean;
  hardwareConcurrency?: number;
  deviceMemoryGb?: number;
}): CompareResourcePolicy {
  if (params.batterySaverActive) {
    return {
      allowed: false,
      limitedMode: true,
      maxPlaybackRate: 1,
      reason:
        'Video Compare Mode is paused while Battery-Saving Mode is active to prevent dual-stream battery drain.',
    };
  }

  const cores = params.hardwareConcurrency ?? 4;
  const mem = params.deviceMemoryGb ?? 8;
  if (cores <= 2 || mem <= 2) {
    return {
      allowed: false,
      limitedMode: true,
      maxPlaybackRate: 1,
      reason: `Low-resource hardware detected (${cores} CPU thread${cores === 1 ? '' : 's'}, ${mem} GB RAM). Dual synchronized video decode is disabled to prevent frame drops.`,
    };
  }

  if (cores <= 4 || mem <= 4) {
    return {
      allowed: true,
      limitedMode: true,
      maxPlaybackRate: 1.25,
      reason: 'Moderate hardware budget — speed capped at 1.25× for stable dual-stream frame pacing.',
    };
  }

  return {
    allowed: true,
    limitedMode: false,
    maxPlaybackRate: 2.0,
  };
}

export function computeCompareDriftCorrection(
  masterTimeSec: number,
  slaveTimeSec: number,
  thresholdSec = 0.12
): number | null {
  if (!Number.isFinite(masterTimeSec) || !Number.isFinite(slaveTimeSec)) return null;
  if (Math.abs(masterTimeSec - slaveTimeSec) >= thresholdSec) {
    return Math.max(0, masterTimeSec);
  }
  return null;
}

export const COMPARE_SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
