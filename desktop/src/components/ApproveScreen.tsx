import React from 'react';
import { Check, ShieldCheck, Smartphone, Volume2, VolumeX, X } from 'lucide-react';
import { QUALITY_PRESETS } from '@castv/shared';
import type { PendingApproval } from '../../electron/types.js';
import { CastVLogo } from './CastVLogo.js';

interface Props {
  pending: PendingApproval;
  onApprove: () => void;
  onReject: () => void;
}

export const ApproveScreen: React.FC<Props> = ({ pending, onApprove, onReject }) => {
  const preset = QUALITY_PRESETS[pending.hello.preset] ?? QUALITY_PRESETS.default;

  return (
    <div className="screen">
      <header className="topbar">
        <CastVLogo />
        <span className="status-pill">
          <ShieldCheck size={14} color="#F5A623" />
          <span>Approval required</span>
        </span>
      </header>

      <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div className="card" style={{ width: '100%', maxWidth: 460, display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 8,
                background: '#242424',
                border: '1px solid #2E2E2E',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Smartphone size={24} color="#FF4D5A" />
            </div>
            <div>
              <h1 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 700 }}>{pending.hello.deviceName}</h1>
              <div style={{ fontSize: 13, color: '#B3B3B3' }}>
                {pending.hello.platform === 'android' ? 'Android' : 'iOS'} {pending.hello.osVersion} ·{' '}
                <span className="mono">{pending.remoteIp}</span>
              </div>
            </div>
          </div>

          <div
            style={{
              background: '#0B0B0B',
              border: '1px solid #2E2E2E',
              borderRadius: 8,
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              fontSize: 14,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#B3B3B3' }}>Quality Preset</span>
              <span style={{ fontWeight: 600 }}>
                {preset.label} ({preset.description})
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: '#B3B3B3' }}>Game Audio</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                {pending.hello.audioEnabled ? <Volume2 size={15} color="#2ECC71" /> : <VolumeX size={15} color="#B3B3B3" />}
                {pending.hello.audioEnabled ? 'Enabled (Opus 48 kHz)' : 'Muted on phone'}
              </span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <button className="btn" onClick={onReject}>
              <X size={16} />
              <span>Deny</span>
            </button>
            <button className="btn btn-primary" onClick={onApprove} autoFocus>
              <Check size={16} />
              <span>Allow</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
