import { Platform } from 'react-native';
import {
  RTCPeerConnection,
  RTCSessionDescription,
  RTCIceCandidate,
  mediaDevices,
  type MediaStream,
} from 'react-native-webrtc';
import {
  AUDIO_CONFIG,
  QUALITY_PRESETS,
  type PairingParams,
  type PresetId,
} from '@castv/shared';
import { CastVCapture } from '../native/CastVCapture';
import { AdaptationController, type AdaptationSnapshot } from './AdaptationController';
import { SignalingClient } from './SignalingClient';

export type CastPhase =
  | 'connecting'
  | 'awaiting_approval'
  | 'starting_capture'
  | 'casting'
  | 'reconnecting'
  | 'stopped';

export interface CastSessionCallbacks {
  onPhaseChange: (phase: CastPhase, detail?: string) => void;
  onAdaptationUpdate: (snapshot: AdaptationSnapshot) => void;
  onSilenceWarning: (isSilent: boolean) => void;
  onError: (message: string) => void;
}

export class CastSession {
  private signaling: SignalingClient | null = null;
  private pc: RTCPeerConnection | null = null;
  private screenStream: MediaStream | null = null;
  private audioStream: MediaStream | null = null;
  private adaptation: AdaptationController;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private stopSilenceListener: (() => void) | null = null;
  private audioEnabled: boolean;
  private lastVideoBytes = 0;
  private lastStatsMs = 0;

  constructor(
    private readonly pairing: PairingParams,
    private readonly presetId: PresetId,
    initialAudioEnabled: boolean,
    private readonly callbacks: CastSessionCallbacks
  ) {
    this.audioEnabled = initialAudioEnabled;
    this.adaptation = new AdaptationController(presetId);
  }

  async start(): Promise<void> {
    this.callbacks.onPhaseChange('connecting');
    await CastVCapture.setPlaybackAudioEnabled(this.audioEnabled);

    this.stopSilenceListener = CastVCapture.onSilenceChanged((isSilent) => {
      this.callbacks.onSilenceWarning(isSilent);
    });

    const deviceInfo = await CastVCapture.getDeviceInfo();
    const capabilities = await CastVCapture.getEncoderCapabilities();

    this.signaling = new SignalingClient(this.pairing, {
      onOpen: () => {
        this.callbacks.onPhaseChange('awaiting_approval', 'Waiting for Allow on PC');
        this.signaling?.send('hello', {
          deviceName: deviceInfo.deviceName,
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
          osVersion: deviceInfo.osVersion,
          preset: this.presetId,
          audioEnabled: this.audioEnabled,
          capabilities,
        });
      },
      onMessage: (env) => {
        switch (env.type) {
          case 'approved':
            void this.beginMediaCapture(deviceInfo.screenWidth, deviceInfo.screenHeight);
            break;
          case 'rejected':
            this.callbacks.onError(env.payload.reason || 'Denied by PC user');
            void this.stop();
            break;
          case 'answer':
            void this.handleAnswer(env.payload.sdp);
            break;
          case 'ice':
            void this.handleRemoteIce(env.payload);
            break;
          case 'bye':
            this.callbacks.onPhaseChange('stopped', env.payload.reason);
            void this.stop();
            break;
          case 'error':
            this.callbacks.onError(env.payload.message);
            break;
        }
      },
      onError: (message) => {
        this.callbacks.onError(message);
      },
      onClose: (reason) => {
        this.callbacks.onPhaseChange('stopped', reason);
      },
    });

    this.signaling.connect();
  }

  async setAudioEnabled(enabled: boolean): Promise<void> {
    this.audioEnabled = enabled;
    await CastVCapture.setPlaybackAudioEnabled(enabled);
    const track = this.audioStream?.getAudioTracks()?.[0];
    if (track) {
      track.enabled = enabled;
    }
    if (!enabled) {
      this.callbacks.onSilenceWarning(false);
    }
  }

  async stop(): Promise<void> {
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    this.stopSilenceListener?.();
    this.stopSilenceListener = null;

    this.screenStream?.getTracks().forEach((t) => t.stop());
    this.audioStream?.getTracks().forEach((t) => t.stop());
    this.screenStream = null;
    this.audioStream = null;

    this.pc?.close();
    this.pc = null;

    this.signaling?.close('Stopped by user');
    this.signaling = null;
    this.callbacks.onPhaseChange('stopped');
  }

  private async beginMediaCapture(screenWidth: number, screenHeight: number): Promise<void> {
    try {
      this.callbacks.onPhaseChange('starting_capture');
      const preset = QUALITY_PRESETS[this.presetId];
      const nativeShortSide = Math.max(1, Math.min(screenWidth, screenHeight));
      const resolutionScale = Math.min(1, preset.shortSidePx / nativeShortSide);

      // Single MediaProjection consent per session (Android 14+ requirement)
      this.screenStream = await mediaDevices.getDisplayMedia({
        android: {
          createConfigForDefaultDisplay: true,
          resolutionScale,
          fps: preset.fps,
        },
      } as Parameters<typeof mediaDevices.getDisplayMedia>[0]);

      const videoTrack = this.screenStream.getVideoTracks()[0];
      if (!videoTrack) {
        throw new Error('No screen video track returned');
      }

      // When user revokes MediaProjection from Quick Settings (onStop), end cast cleanly
      videoTrack.addEventListener('ended', () => {
        this.callbacks.onPhaseChange('stopped', 'Screen capture stopped by system');
        void this.stop();
      });

      // Capture game/app audio via patched WebRtcAudioRecord (AudioPlaybackCaptureConfiguration)
      // AEC, NS, and AGC strictly disabled; Opus 48 kHz stereo 128 kbps negotiated in SDP.
      if (Platform.OS === 'android') {
        this.audioStream = await mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            channelCount: AUDIO_CONFIG.channels,
            sampleRate: AUDIO_CONFIG.sampleRateHz,
          } as unknown as boolean,
          video: false,
        });
        const audioTrack = this.audioStream.getAudioTracks()[0];
        if (audioTrack) {
          audioTrack.enabled = this.audioEnabled;
        }
      }

      this.pc = new RTCPeerConnection({
        iceServers: [],
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require',
      });

      this.pc.addEventListener('icecandidate', (event) => {
        if (!event.candidate) return;
        this.signaling?.send('ice', {
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid ?? null,
          sdpMLineIndex: event.candidate.sdpMLineIndex ?? null,
        });
      });

      this.pc.addEventListener('connectionstatechange', () => {
        const state = this.pc?.connectionState;
        if (state === 'connected') {
          this.callbacks.onPhaseChange('casting');
        } else if (state === 'disconnected' || state === 'failed') {
          this.callbacks.onPhaseChange('reconnecting', 'Restarting ICE link…');
          void this.triggerIceRestart();
        }
      });

      this.pc.addTrack(videoTrack, this.screenStream);
      const audioTrack = this.audioStream?.getAudioTracks()[0];
      if (audioTrack && this.audioStream) {
        this.pc.addTrack(audioTrack, this.audioStream);
      }

      const offer = await this.pc.createOffer({ offerToReceiveAudio: false, offerToReceiveVideo: false });
      const tunedSdp = tuneOfferSdp(offer.sdp ?? '', preset.h264ProfileLevelId);
      await this.pc.setLocalDescription(new RTCSessionDescription({ type: 'offer', sdp: tunedSdp }));

      await this.applySenderBitrateAndFps(preset.startBitrateMbps, preset.fps);

      this.signaling?.send('offer', {
        type: 'offer',
        sdp: tunedSdp,
        preset: this.presetId,
      });

      this.startAdaptationLoop();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start screen capture';
      this.callbacks.onError(msg);
      await this.stop();
    }
  }

  private async handleAnswer(sdp: string): Promise<void> {
    if (!this.pc) return;
    await this.pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp }));
    const snap = this.adaptation.getSnapshot();
    await this.applySenderBitrateAndFps(snap.bitrateMbps, snap.fps);
  }

  private async handleRemoteIce(ice: {
    candidate: string;
    sdpMid: string | null;
    sdpMLineIndex: number | null;
  }): Promise<void> {
    if (!this.pc || !ice.candidate) return;
    try {
      await this.pc.addIceCandidate(
        new RTCIceCandidate({
          candidate: ice.candidate,
          sdpMid: ice.sdpMid,
          sdpMLineIndex: ice.sdpMLineIndex,
        })
      );
    } catch {
      // Ignore stale candidate
    }
  }

  private async triggerIceRestart(): Promise<void> {
    if (!this.pc) return;
    try {
      const offer = await this.pc.createOffer({ iceRestart: true });
      const preset = QUALITY_PRESETS[this.presetId];
      const tunedSdp = tuneOfferSdp(offer.sdp ?? '', preset.h264ProfileLevelId);
      await this.pc.setLocalDescription(new RTCSessionDescription({ type: 'offer', sdp: tunedSdp }));
      this.signaling?.send('offer', {
        type: 'offer',
        sdp: tunedSdp,
        preset: this.presetId,
        iceRestart: true,
      });
    } catch {
      // Next reconnect attempt or user stop will handle
    }
  }

  private async applySenderBitrateAndFps(bitrateMbps: number, fps: 30 | 60): Promise<void> {
    if (!this.pc) return;
    for (const sender of this.pc.getSenders()) {
      if (sender.track?.kind !== 'video') continue;
      const params = sender.getParameters();
      if (params.encodings && params.encodings.length > 0) {
        params.encodings[0].maxBitrate = Math.round(bitrateMbps * 1_000_000);
        params.encodings[0].maxFramerate = fps;
      }
      (params as unknown as { degradationPreference?: string }).degradationPreference = 'maintain-framerate';
      try {
        await sender.setParameters(params);
      } catch {
        // Ignore if sender parameters are not yet writable
      }
    }
  }

  private startAdaptationLoop(): void {
    if (this.statsTimer) clearInterval(this.statsTimer);
    this.statsTimer = setInterval(() => {
      void this.sampleAndAdapt();
    }, 1000);
  }

  private async sampleAndAdapt(): Promise<void> {
    if (!this.pc) return;
    const [stats, thermal] = await Promise.all([
      this.pc.getStats(),
      CastVCapture.getThermalStatus(),
    ]);

    let rttMs = 0;
    let packetsLost = 0;
    let packetsSent = 0;
    let qualityLimitationReason: string | undefined;
    let bytesSent = 0;
    let nowMs = Date.now();

    stats.forEach((stat: Record<string, unknown>) => {
      if (stat.type === 'outbound-rtp' && stat.kind === 'video') {
        bytesSent = typeof stat.bytesSent === 'number' ? stat.bytesSent : 0;
        packetsSent = typeof stat.packetsSent === 'number' ? stat.packetsSent : 0;
        if (typeof stat.qualityLimitationReason === 'string') {
          qualityLimitationReason = stat.qualityLimitationReason;
        }
        if (typeof stat.timestamp === 'number') {
          nowMs = stat.timestamp;
        }
      } else if (stat.type === 'remote-inbound-rtp' && stat.kind === 'video') {
        if (typeof stat.roundTripTime === 'number') {
          rttMs = Math.round(stat.roundTripTime * 1000);
        }
        if (typeof stat.packetsLost === 'number') {
          packetsLost = stat.packetsLost;
        }
      }
    });

    const lossPct = packetsSent > 0 ? Math.max(0, (packetsLost / (packetsSent + packetsLost)) * 100) : 0;
    const { changed, snapshot } = this.adaptation.tick({
      rttMs,
      packetLossPct: lossPct,
      thermalStatus: thermal.thermalStatus,
      qualityLimitationReason,
    });

    if (changed) {
      await this.applySenderBitrateAndFps(snapshot.bitrateMbps, snapshot.fps);
    }

    if (this.lastStatsMs > 0 && nowMs > this.lastStatsMs) {
      this.lastVideoBytes = bytesSent;
    }
    this.lastStatsMs = nowMs;
    this.callbacks.onAdaptationUpdate(snapshot);
  }
}

/**
 * Ensures Opus negotiates 48 kHz stereo 128 kbps and H.264 advertises the preset level (e.g. 4.2 for 1080p60).
 */
export function tuneOfferSdp(sdp: string, h264ProfileLevelId: string): string {
  const lines = sdp.split(/\r?\n/);
  const opusPayloads = new Set<string>();

  for (const line of lines) {
    const m = /^a=rtpmap:(\d+)\s+opus\/48000\/2/i.exec(line);
    if (m) opusPayloads.add(m[1]);
  }

  return lines
    .map((line) => {
      for (const pt of opusPayloads) {
        if (line.startsWith(`a=fmtp:${pt} `)) {
          return `a=fmtp:${pt} ${AUDIO_CONFIG.fmtp}`;
        }
      }
      if (/^a=fmtp:\d+\s+.*profile-level-id=[0-9a-fA-F]{6}/.test(line)) {
        return line.replace(/profile-level-id=[0-9a-fA-F]{6}/, `profile-level-id=${h264ProfileLevelId}`);
      }
      return line;
    })
    .join('\r\n');
}
