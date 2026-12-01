import { QUALITY_PRESETS, type PresetId, type QualityPreset } from '@castv/shared';

export interface AdaptationSnapshot {
  bitrateMbps: number;
  shortSidePx: number;
  fps: 30 | 60;
  warningReason: string | null;
}

export interface NetworkAndThermalSample {
  rttMs: number;
  packetLossPct: number;
  /** Android PowerManager thermalStatus: 0=none, 1=light, 2=moderate, 3=severe, 4=critical */
  thermalStatus: number;
  qualityLimitationReason?: string;
}

const RECOVERY_STABLE_SECONDS = 30;

/**
 * Phase 3 adaptive controller:
 * Step-down order: 1) bitrate -> 2) resolution -> 3) FPS.
 * Recovers one step back toward the chosen preset after 30 s of stable health.
 */
export class AdaptationController {
  private readonly target: QualityPreset;
  private currentBitrateMbps: number;
  private currentShortSidePx: number;
  private currentFps: 30 | 60;
  private stableSeconds = 0;
  private cooldownSeconds = 0;

  constructor(presetId: PresetId) {
    this.target = QUALITY_PRESETS[presetId];
    this.currentBitrateMbps = this.target.startBitrateMbps;
    this.currentShortSidePx = this.target.shortSidePx;
    this.currentFps = this.target.fps;
  }

  getSnapshot(warningReason: string | null = null): AdaptationSnapshot {
    return {
      bitrateMbps: Number(this.currentBitrateMbps.toFixed(2)),
      shortSidePx: this.currentShortSidePx,
      fps: this.currentFps,
      warningReason,
    };
  }

  /**
   * Called once per second with current RTT, packet loss, and device thermal status.
   */
  tick(sample: NetworkAndThermalSample): { changed: boolean; snapshot: AdaptationSnapshot } {
    if (this.cooldownSeconds > 0) {
      this.cooldownSeconds--;
    }

    const thermalHot = sample.thermalStatus >= 3; // SEVERE or higher
    const networkBad =
      sample.packetLossPct >= 3.0 ||
      sample.rttMs >= 75 ||
      sample.qualityLimitationReason === 'bandwidth' ||
      sample.qualityLimitationReason === 'cpu';

    if (thermalHot || networkBad) {
      this.stableSeconds = 0;
      const reason = thermalHot ? 'Device warm — adapting quality' : 'Weak Wi-Fi — adapting quality';

      if (this.cooldownSeconds > 0) {
        return { changed: false, snapshot: this.getSnapshot(reason) };
      }

      const steppedDown = this.stepDown();
      if (steppedDown) {
        this.cooldownSeconds = 5;
      }
      return { changed: steppedDown, snapshot: this.getSnapshot(reason) };
    }

    // Healthy sample: count toward 30 s stability recovery window
    if (sample.packetLossPct < 1.0 && sample.rttMs < 40 && sample.thermalStatus <= 1) {
      this.stableSeconds++;
      if (this.stableSeconds >= RECOVERY_STABLE_SECONDS) {
        this.stableSeconds = 0;
        const steppedUp = this.stepUp();
        return { changed: steppedUp, snapshot: this.getSnapshot(null) };
      }
    } else {
      this.stableSeconds = 0;
    }

    const stillAdapted =
      this.currentBitrateMbps < this.target.startBitrateMbps ||
      this.currentShortSidePx < this.target.shortSidePx ||
      this.currentFps < this.target.fps;

    return {
      changed: false,
      snapshot: this.getSnapshot(stillAdapted ? 'Stabilizing before quality recovery' : null),
    };
  }

  private stepDown(): boolean {
    // 1. Lower bitrate first
    if (this.currentBitrateMbps > this.target.minBitrateMbps) {
      this.currentBitrateMbps = Math.max(
        this.target.minBitrateMbps,
        Number((this.currentBitrateMbps * 0.75).toFixed(2))
      );
      return true;
    }

    // 2. Lower resolution next
    if (this.currentShortSidePx > 720) {
      this.currentShortSidePx = 720;
      return true;
    }
    if (this.currentShortSidePx > 540) {
      this.currentShortSidePx = 540;
      return true;
    }

    // 3. Lower FPS last
    if (this.currentFps > 30) {
      this.currentFps = 30;
      return true;
    }

    return false;
  }

  private stepUp(): boolean {
    // Reverse ladder: FPS -> resolution -> bitrate
    if (this.currentFps < this.target.fps) {
      this.currentFps = this.target.fps;
      return true;
    }

    if (this.currentShortSidePx < this.target.shortSidePx) {
      this.currentShortSidePx = this.currentShortSidePx < 720 ? 720 : this.target.shortSidePx;
      return true;
    }

    if (this.currentBitrateMbps < this.target.maxBitrateMbps) {
      this.currentBitrateMbps = Math.min(
        this.target.maxBitrateMbps,
        Number((this.currentBitrateMbps * 1.25).toFixed(2))
      );
      return true;
    }

    return false;
  }
}
