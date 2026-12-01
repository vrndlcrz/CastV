import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  Maximize2,
  Minimize2,
  Power,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ReceiverStats } from '../webrtc/ReceiverSession.js';
import { CastVLogo } from './CastVLogo.js';
import { StatsPanel } from './StatsPanel.js';

interface Props {
  deviceName: string;
  stream: MediaStream | null;
  connectionState: RTCPeerConnectionState;
  muted: boolean;
  fullscreen: boolean;
  showStats: boolean;
  stats: ReceiverStats;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onToggleStats: () => void;
  onDisconnect: () => void;
}

export const PlayerScreen: React.FC<Props> = ({
  deviceName,
  stream,
  connectionState,
  muted,
  fullscreen,
  showStats,
  stats,
  onToggleMute,
  onToggleFullscreen,
  onToggleStats,
  onDisconnect,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [chromeVisible, setChromeVisible] = useState(true);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (stream && el.srcObject !== stream) {
      el.srcObject = stream;
      void el.play().catch(() => {
        // Autoplay fallback handled by muted attribute / user gesture
      });
    }
  }, [stream]);

  useEffect(() => {
    const el = videoRef.current;
    if (el) {
      el.muted = muted;
    }
  }, [muted]);

  useEffect(() => {
    if (!fullscreen) {
      setChromeVisible(true);
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
      return;
    }

    const resetHide = () => {
      setChromeVisible(true);
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
      hideTimerRef.current = window.setTimeout(() => setChromeVisible(false), 2200);
    };

    resetHide();
    window.addEventListener('mousemove', resetHide);
    return () => {
      window.removeEventListener('mousemove', resetHide);
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [fullscreen]);

  const isHealthy = connectionState === 'connected';

  return (
    <div className="screen" style={{ background: '#000000' }}>
      {(!fullscreen || chromeVisible) && (
        <header
          className="topbar"
          style={{
            background: '#0B0B0B',
            height: 56,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <CastVLogo size={24} />
            <span style={{ fontSize: 14, fontWeight: 600, color: '#FFFFFF' }}>{deviceName}</span>
            <span className="status-pill">
              {isHealthy ? (
                <CheckCircle2 size={14} color="#2ECC71" />
              ) : (
                <AlertTriangle size={14} color="#F5A623" />
              )}
              <span>{isHealthy ? 'Connected' : 'Connecting…'}</span>
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button className="btn" onClick={onToggleMute} aria-label={muted ? 'Unmute audio' : 'Mute audio'}>
              {muted ? <VolumeX size={16} color="#FF4D5A" /> : <Volume2 size={16} />}
              <span>{muted ? 'Muted' : 'Audio'}</span>
            </button>

            <button
              className="btn"
              onClick={onToggleStats}
              style={showStats ? { borderColor: '#E11D2E', color: '#FFFFFF' } : undefined}
            >
              <Activity size={16} />
              <span>Stats</span>
            </button>

            <button className="btn" onClick={onToggleFullscreen} aria-label="Toggle fullscreen">
              {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              <span>{fullscreen ? 'Exit' : 'Fullscreen'}</span>
            </button>

            <button className="btn btn-primary" onClick={onDisconnect}>
              <Power size={16} />
              <span>Disconnect</span>
            </button>
          </div>
        </header>
      )}

      <div style={{ flex: 1, display: 'flex', minHeight: 0, background: '#000000' }}>
        <div
          style={{
            flex: 1,
            background: '#000000',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: 0,
            minHeight: 0,
          }}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted={muted}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              background: '#000000',
              display: 'block',
            }}
          />
        </div>

        {showStats && <StatsPanel stats={stats} />}
      </div>
    </div>
  );
};
