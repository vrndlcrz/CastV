import React from 'react';
import type { ReceiverStats } from '../webrtc/ReceiverSession.js';

interface Props {
  stats: ReceiverStats;
}

export const StatsPanel: React.FC<Props> = ({ stats }) => {
  const rows: Array<[string, string]> = [
    ['Resolution', stats.resolution],
    ['FPS', `${stats.fps}`],
    ['Bitrate', `${stats.bitrateMbps.toFixed(2)} Mbps`],
    ['RTT', `${stats.rttMs} ms`],
    ['Packet loss', `${stats.packetLossPct.toFixed(2)}%`],
    ['Decoder', stats.decoder],
  ];

  return (
    <aside
      aria-label="Stream statistics"
      style={{
        width: 240,
        background: '#181818',
        borderLeft: '1px solid #2E2E2E',
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        flexShrink: 0,
      }}
    >
      <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.02em', color: '#FFFFFF' }}>
        Stream Stats
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {rows.map(([label, value]) => (
          <div
            key={label}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 13,
              paddingBottom: 8,
              borderBottom: '1px solid #2E2E2E',
            }}
          >
            <span style={{ color: '#B3B3B3' }}>{label}</span>
            <span className="mono" style={{ color: '#FFFFFF', fontWeight: 600 }}>
              {value}
            </span>
          </div>
        ))}
      </div>
    </aside>
  );
};
