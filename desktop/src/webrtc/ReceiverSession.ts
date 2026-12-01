import type { AnswerPayload, IcePayload, OfferPayload } from '@castv/shared';

export interface ReceiverStats {
  fps: number;
  bitrateMbps: number;
  rttMs: number;
  packetLossPct: number;
  decoder: string;
  resolution: string;
}

interface ReceiverCallbacks {
  onStream: (stream: MediaStream) => void;
  onIceCandidate: (ice: IcePayload) => void;
  onConnectionStateChange: (state: RTCPeerConnectionState) => void;
  onStats: (stats: ReceiverStats) => void;
}

export class ReceiverSession {
  private readonly pc: RTCPeerConnection;
  private readonly remoteStream = new MediaStream();
  private statsTimer: number | null = null;
  private lastBytesReceived = 0;
  private lastStatsTimestampMs = 0;
  private lastPacketsLost = 0;
  private lastPacketsReceived = 0;

  constructor(private readonly callbacks: ReceiverCallbacks) {
    this.pc = new RTCPeerConnection({
      iceServers: [],
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
    });

    this.pc.ontrack = (event) => {
      const receiver = event.receiver as RTCRtpReceiver & { jitterBufferTarget?: number };
      if ('jitterBufferTarget' in receiver) {
        try {
          receiver.jitterBufferTarget = 0;
        } catch {
          // Ignore if browser rejects target
        }
      }

      this.remoteStream.addTrack(event.track);
      this.callbacks.onStream(this.remoteStream);
    };

    this.pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      this.callbacks.onIceCandidate({
        candidate: event.candidate.candidate,
        sdpMid: event.candidate.sdpMid,
        sdpMLineIndex: event.candidate.sdpMLineIndex,
      });
    };

    this.pc.onconnectionstatechange = () => {
      this.callbacks.onConnectionStateChange(this.pc.connectionState);
    };
  }

  async handleOffer(offer: OfferPayload): Promise<AnswerPayload> {
    await this.pc.setRemoteDescription({
      type: 'offer',
      sdp: offer.sdp,
    });

    this.preferH264Codec();

    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);

    return {
      type: 'answer',
      sdp: this.pc.localDescription?.sdp ?? answer.sdp ?? '',
    };
  }

  async addIceCandidate(ice: IcePayload): Promise<void> {
    if (!ice.candidate) return;
    try {
      await this.pc.addIceCandidate({
        candidate: ice.candidate,
        sdpMid: ice.sdpMid,
        sdpMLineIndex: ice.sdpMLineIndex,
      });
    } catch {
      // Ignore late or duplicate ICE candidate
    }
  }

  startStatsLoop(): void {
    if (this.statsTimer !== null) return;
    this.statsTimer = window.setInterval(() => {
      void this.collectStats();
    }, 1000);
  }

  stopStatsLoop(): void {
    if (this.statsTimer !== null) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
  }

  close(): void {
    this.stopStatsLoop();
    for (const track of this.remoteStream.getTracks()) {
      track.stop();
    }
    this.pc.close();
  }

  private preferH264Codec(): void {
    if (typeof RTCRtpReceiver.getCapabilities !== 'function') return;
    const caps = RTCRtpReceiver.getCapabilities('video');
    if (!caps) return;

    const h264 = caps.codecs.filter((c) => c.mimeType.toLowerCase() === 'video/h264');
    const rest = caps.codecs.filter((c) => c.mimeType.toLowerCase() !== 'video/h264');
    if (h264.length === 0) return;

    for (const transceiver of this.pc.getTransceivers()) {
      if (transceiver.receiver.track?.kind === 'video' && typeof transceiver.setCodecPreferences === 'function') {
        try {
          transceiver.setCodecPreferences([...h264, ...rest]);
        } catch {
          // Codec preference unsupported on current transceiver state
        }
      }
    }
  }

  private async collectStats(): Promise<void> {
    if (this.pc.connectionState === 'closed') return;
    const report = await this.pc.getStats();

    let fps = 0;
    let width = 0;
    let height = 0;
    let decoder = 'unknown';
    let bytesReceived = 0;
    let packetsLost = 0;
    let packetsReceived = 0;
    let rttMs = 0;
    let nowMs = performance.now();

    report.forEach((stat) => {
      if (stat.type === 'inbound-rtp' && stat.kind === 'video') {
        fps = typeof stat.framesPerSecond === 'number' ? Math.round(stat.framesPerSecond) : 0;
        width = typeof stat.frameWidth === 'number' ? stat.frameWidth : 0;
        height = typeof stat.frameHeight === 'number' ? stat.frameHeight : 0;
        decoder = typeof stat.decoderImplementation === 'string' && stat.decoderImplementation
          ? stat.decoderImplementation
          : 'H.264';
        bytesReceived += typeof stat.bytesReceived === 'number' ? stat.bytesReceived : 0;
        packetsLost += typeof stat.packetsLost === 'number' ? stat.packetsLost : 0;
        packetsReceived += typeof stat.packetsReceived === 'number' ? stat.packetsReceived : 0;
        if (typeof stat.timestamp === 'number') {
          nowMs = stat.timestamp;
        }
      } else if (stat.type === 'inbound-rtp' && stat.kind === 'audio') {
        bytesReceived += typeof stat.bytesReceived === 'number' ? stat.bytesReceived : 0;
      } else if (stat.type === 'candidate-pair' && stat.state === 'succeeded') {
        if (typeof stat.currentRoundTripTime === 'number') {
          rttMs = Math.round(stat.currentRoundTripTime * 1000);
        }
      }
    });

    let bitrateMbps = 0;
    if (this.lastStatsTimestampMs > 0 && nowMs > this.lastStatsTimestampMs) {
      const dtSec = (nowMs - this.lastStatsTimestampMs) / 1000;
      const dBytes = Math.max(0, bytesReceived - this.lastBytesReceived);
      bitrateMbps = Number(((dBytes * 8) / dtSec / 1_000_000).toFixed(2));
    }

    const dLost = Math.max(0, packetsLost - this.lastPacketsLost);
    const dRecv = Math.max(0, packetsReceived - this.lastPacketsReceived);
    const total = dLost + dRecv;
    const packetLossPct = total > 0 ? Number(((dLost / total) * 100).toFixed(2)) : 0;

    this.lastBytesReceived = bytesReceived;
    this.lastStatsTimestampMs = nowMs;
    this.lastPacketsLost = packetsLost;
    this.lastPacketsReceived = packetsReceived;

    this.callbacks.onStats({
      fps,
      bitrateMbps,
      rttMs,
      packetLossPct,
      decoder,
      resolution: width > 0 && height > 0 ? `${width}×${height}` : '—',
    });
  }
}
