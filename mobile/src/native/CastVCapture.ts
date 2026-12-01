import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import type { EncoderCapabilities } from '@castv/shared';

export interface DeviceInfo {
  deviceName: string;
  osVersion: string;
  sdkInt: number;
  screenWidth: number;
  screenHeight: number;
}

export interface ThermalInfo {
  thermalStatus: number; // Android PowerManager 0..6 (3=moderate, 4=severe)
  batteryTempC: number;
}

interface NativeCastVCaptureModule {
  setPlaybackAudioEnabled(enabled: boolean): Promise<boolean>;
  getDeviceInfo(): Promise<DeviceInfo>;
  getEncoderCapabilities(): Promise<EncoderCapabilities>;
  getThermalStatus(): Promise<ThermalInfo>;
}

const NativeMod: NativeCastVCaptureModule | undefined = NativeModules.CastVCaptureModule;
const emitter = NativeMod ? new NativeEventEmitter(NativeModules.CastVCaptureModule) : null;

export const CastVCapture = {
  async setPlaybackAudioEnabled(enabled: boolean): Promise<boolean> {
    if (Platform.OS === 'android' && NativeMod) {
      return NativeMod.setPlaybackAudioEnabled(enabled);
    }
    return enabled;
  },

  async getDeviceInfo(): Promise<DeviceInfo> {
    if (NativeMod) {
      return NativeMod.getDeviceInfo();
    }
    return {
      deviceName: Platform.OS === 'ios' ? 'iPhone' : 'Android Device',
      osVersion: String(Platform.Version),
      sdkInt: typeof Platform.Version === 'number' ? Platform.Version : 0,
      screenWidth: 1080,
      screenHeight: 2400,
    };
  },

  async getEncoderCapabilities(): Promise<EncoderCapabilities> {
    if (Platform.OS === 'android' && NativeMod) {
      return NativeMod.getEncoderCapabilities();
    }
    return {
      h264Hardware: true,
      maxWidth: 1920,
      maxHeight: 1080,
      maxFps: 60,
      supports1080p60: true,
    };
  },

  async getThermalStatus(): Promise<ThermalInfo> {
    if (Platform.OS === 'android' && NativeMod) {
      return NativeMod.getThermalStatus();
    }
    return { thermalStatus: 0, batteryTempC: 30 };
  },

  onSilenceChanged(listener: (isSilent: boolean) => void): () => void {
    if (!emitter) {
      return () => {};
    }
    const sub = emitter.addListener('CastVAudioSilence', (event: { isSilent?: boolean }) => {
      listener(Boolean(event?.isSilent));
    });
    return () => sub.remove();
  },
};
