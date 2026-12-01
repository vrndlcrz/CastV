import React from 'react';
import { ShieldAlert, Wifi, X } from 'lucide-react';

interface Props {
  port: number;
  selectedIp: string;
  platform: string;
  onClose: () => void;
}

export const HelpModal: React.FC<Props> = ({ port, selectedIp, platform, onClose }) => {
  const fwCommand =
    platform === 'win32'
      ? `netsh advfirewall firewall add rule name="CastV Signaling" dir=in action=allow protocol=TCP localport=${port}`
      : 'System Settings → Privacy & Security → Local Network → Enable CastV';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Connection Help"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.75)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        zIndex: 50,
      }}
    >
      <div className="card" style={{ width: '100%', maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Firewall &amp; Wi-Fi Help</h2>
          <button className="btn btn-ghost" onClick={onClose} aria-label="Close help">
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <Wifi size={20} color="#FF4D5A" style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Same Wi-Fi network (no guest isolation)</div>
            <div style={{ color: '#B3B3B3', fontSize: 13, lineHeight: 1.5 }}>
              Both your phone and PC must be on the same local subnet (prefer 5 GHz Wi-Fi or wired Ethernet on PC). Guest
              Wi-Fi networks often enable AP/Client Isolation, which blocks direct phone-to-PC traffic to{' '}
              <span className="mono">{selectedIp}:{port}</span>.
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <ShieldAlert size={20} color="#F5A623" style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ width: '100%' }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>
              {platform === 'win32' ? 'Windows Defender Firewall' : 'macOS Local Network & Firewall'}
            </div>
            <div style={{ color: '#B3B3B3', fontSize: 13, lineHeight: 1.5, marginBottom: 8 }}>
              {platform === 'win32'
                ? 'Set your Wi-Fi/Ethernet profile to Private (not Public) and allow CastV through Windows Firewall on Private networks. If blocked, run as Administrator:'
                : 'Allow CastV when macOS asks for Local Network access, and permit incoming connections in System Settings → Network → Firewall.'}
            </div>
            <pre
              className="mono"
              style={{
                margin: 0,
                padding: 12,
                background: '#0B0B0B',
                border: '1px solid #2E2E2E',
                borderRadius: 8,
                fontSize: 12,
                color: '#FFFFFF',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-all',
              }}
            >
              {fwCommand}
            </pre>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button className="btn btn-primary" onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
