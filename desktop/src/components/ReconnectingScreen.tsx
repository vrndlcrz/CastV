import React from 'react';
import { RefreshCw, X } from 'lucide-react';
import { CastVLogo } from './CastVLogo.js';

interface Props {
  deviceName: string;
  reason: string;
  onCancel: () => void;
}

export const ReconnectingScreen: React.FC<Props> = ({ deviceName, reason, onCancel }) => {
  return (
    <div className="screen">
      <header className="topbar">
        <CastVLogo />
        <span className="status-pill">
          <RefreshCw size={14} color="#F5A623" />
          <span>Reconnecting</span>
        </span>
      </header>

      <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div className="card" style={{ width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <RefreshCw size={22} color="#F5A623" />
            <div>
              <h1 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 700 }}>Reconnecting to {deviceName}</h1>
              <div style={{ fontSize: 13, color: '#B3B3B3' }}>{reason}</div>
            </div>
          </div>

          <p style={{ margin: 0, fontSize: 13, color: '#B3B3B3', lineHeight: 1.5 }}>
            Waiting for ICE restart or phone signaling recovery. Stay on the same 5 GHz Wi-Fi network.
          </p>

          <button className="btn" onClick={onCancel}>
            <X size={16} />
            <span>Return to Pairing</span>
          </button>
        </div>
      </main>
    </div>
  );
};
