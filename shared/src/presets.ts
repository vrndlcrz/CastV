export type PresetId = 'battery' | 'smooth' | 'default';

export interface QualityPreset {
  id: PresetId;
  label: string;
  description: string;
  /** Target short-side pixel height (720 or 1080). */
  shortSidePx: number;
  fps: 30 | 60;
  startBitrateMbps: number;
  maxBitrateMbps: number;
  minBitrateMbps: number;
  /** Minimum H.264 profile-level-id hex suffix (4.2 = 2a, 3.2 = 20, 3.1 = 1f). */
  h264ProfileLevelId: string;
  degradationPreference: 'maintain-framerate';
}

export const QUALITY_PRESETS: Record<PresetId, QualityPreset> = {
  battery: {
    id: 'battery',
    label: 'Battery',
    description: '720p · 30 FPS · 4–6 Mbps',
    shortSidePx: 720,
    fps: 30,
    startBitrateMbps: 4,
    maxBitrateMbps: 6,
    minBitrateMbps: 1.5,
    h264ProfileLevelId: '42e01f', // Constrained Baseline Level 3.1
    degradationPreference: 'maintain-framerate',
  },
  smooth: {
    id: 'smooth',
    label: 'Smooth',
    description: '720p · 60 FPS · 6–10 Mbps',
    shortSidePx: 720,
    fps: 60,
    startBitrateMbps: 6,
    maxBitrateMbps: 10,
    minBitrateMbps: 2.5,
    h264ProfileLevelId: '42e020', // Constrained Baseline Level 3.2
    degradationPreference: 'maintain-framerate',
  },
  default: {
    id: 'default',
    label: 'Default',
    description: '1080p · 60 FPS · 12–20 Mbps',
    shortSidePx: 1080,
    fps: 60,
    startBitrateMbps: 12,
    maxBitrateMbps: 20,
    minBitrateMbps: 4,
    h264ProfileLevelId: '42e02a', // Constrained Baseline Level 4.2
    degradationPreference: 'maintain-framerate',
  },
};

export const PRESET_ORDER: readonly PresetId[] = ['battery', 'smooth', 'default'];

export const AUDIO_CONFIG = {
  codec: 'opus',
  sampleRateHz: 48_000,
  channels: 2,
  bitrateBps: 128_000,
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
  fmtp: 'minptime=10;useinbandfec=1;stereo=1;sprop-stereo=1;maxaveragebitrate=128000',
} as const;

export interface Dimensions {
  width: number;
  height: number;
}

/**
 * Scales source screen dimensions so the short side is at most `targetShortSide`
 * while preserving aspect ratio and rounding both dimensions to even integers.
 */
export function computeScaledDimensions(
  sourceWidth: number,
  sourceHeight: number,
  targetShortSide: number
): Dimensions {
  const safeW = Math.max(2, Math.floor(sourceWidth));
  const safeH = Math.max(2, Math.floor(sourceHeight));
  const currentShortSide = Math.min(safeW, safeH);

  if (currentShortSide <= targetShortSide) {
    return {
      width: toEven(safeW),
      height: toEven(safeH),
    };
  }

  const scale = targetShortSide / currentShortSide;
  return {
    width: toEven(Math.round(safeW * scale)),
    height: toEven(Math.round(safeH * scale)),
  };
}

function toEven(value: number): number {
  const clamped = Math.max(2, Math.floor(value));
  return clamped % 2 === 0 ? clamped : clamped - 1;
}
