import React, { useState } from 'react';
import { Copy, Check, HelpCircle, RefreshCw, Radio } from 'lucide-react';
import type { PairingInfo } from '../../electron/types.js';
import { CastVLogo } from './CastVLogo.js';
import { HelpModal } from './HelpModal.js';

interface Props {
  pairing: PairingInfo | null;
  platform: string;
  onSelectIp: (ip: string) => void;
  onRotateKey: () => void;
}

export const WaitingScreen: React.FC<Props> = ({ pairing, platform, onSelectIp, onRotateKey }) => {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  const copyValue = async (label: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedField(label);
    window.setTimeout(() => setCopiedField(null), 1500);
  };

  return (
    <div className="screen">
      <header className="topbar">
        <CastVLogo />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="status-pill">
            <Radio size={14} color="#2ECC71" />
            <span>Listening on port {pairing?.port ?? 47800}</span>
          </span>
          <button className="btn" onClick={() => setShowHelp(true)}>
            <HelpCircle size={16} />
            <span>Firewall &amp; Wi-Fi Help</span>
          </button>
        </div>
      </header>

      <main
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          overflowY: 'auto',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 820,
            display: 'grid',
            gridTemplateColumns: 'minmax(260px, 320px) 1fr',
            gap: 24,
            alignItems: 'stretch',
          }}
        >
          <section
            className="card"
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}
          >
            {pairing?.qrDataUrl ? (
              <img
                src={pairing.qrDataUrl}
                alt="CastV pairing QR code"
                style={{
                  width: 224,
                  height: 224,
                  borderRadius: 8,
                  border: '1px solid #2E2E2E',
                  background: '#181818',
                }}
              />
            ) : (
              <div
                style={{
                  width: 224,
                  height: 224,
                  borderRadius: 8,
                  background: '#0B0B0B',
                  border: '1px solid #2E2E2E',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#B3B3B3',
                  fontSize: 13,
                }}
              >
                Generating QR…
              </div>
            )}
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Scan with CastV on your phone</div>
              <div style={{ fontSize: 13, color: '#B3B3B3' }}>Same Wi-Fi · No account · No watermark</div>
            </div>
          </section>

          <section className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 20 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <h1 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 700 }}>Ready to pair</h1>
                <p style={{ margin: 0, fontSize: 14, color: '#B3B3B3', lineHeight: 1.5 }}>
                  Point your phone camera at the QR code, or enter these details manually in CastV Mobile. You will be
                  asked to press Allow before any screen video starts.
                </p>
              </div>

              {pairing && pairing.interfaces.length > 1 && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: '#B3B3B3' }}>
                  <span>Network Adapter</span>
                  <select
                    value={pairing.selectedIp}
                    onChange={(e) => onSelectIp(e.target.value)}
                    style={{
                      height: 40,
                      padding: '0 12px',
                      borderRadius: 8,
                      border: '1px solid #2E2E2E',
                      background: '#0B0B0B',
                      color: '#FFFFFF',
                      fontSize: 14,
                    }}
                  >
                    {pairing.interfaces.map((iface) => (
                      <option key={`${iface.name}-${iface.ip}`} value={iface.ip}>
                        {iface.name} — {iface.ip}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 12 }}>
                <FieldBox
                  label="PC IP Address"
                  value={pairing?.selectedIp ?? '—'}
                  copied={copiedField === 'ip'}
                  onCopy={() => pairing && void copyValue('ip', pairing.selectedIp)}
                />
                <FieldBox
                  label="Port"
                  value={String(pairing?.port ?? 47800)}
                  copied={copiedField === 'port'}
                  onCopy={() => pairing && void copyValue('port', String(pairing.port))}
                />
              </div>

              <FieldBox
                label="128-bit Pairing Key"
                value={pairing?.key ?? '—'}
                copied={copiedField === 'key'}
                onCopy={() => pairing && void copyValue('key', pairing.key)}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid #2E2E2E' }}>
              <span style={{ fontSize: 12, color: '#B3B3B3' }}>PC: {pairing?.pcName ?? 'Local PC'}</span>
              <button className="btn" onClick={onRotateKey}>
                <RefreshCw size={15} />
                <span>New Key</span>
              </button>
            </div>
          </section>
        </div>
      </main>

      {showHelp && pairing && (
        <HelpModal
          port={pairing.port}
          selectedIp={pairing.selectedIp}
          platform={platform}
          onClose={() => setShowHelp(false)}
        />
      )}
    </div>
  );
};

interface FieldBoxProps {
  label: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
}

const FieldBox: React.FC<FieldBoxProps> = ({ label, value, copied, onCopy }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    <span style={{ fontSize: 12, color: '#B3B3B3', fontWeight: 500 }}>{label}</span>
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        height: 40,
        padding: '0 8px 0 12px',
        background: '#0B0B0B',
        border: '1px solid #2E2E2E',
        borderRadius: 8,
      }}
    >
      <span className="mono" style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {value}
      </span>
      <button className="btn btn-ghost" style={{ height: 32, padding: '0 8px' }} onClick={onCopy} aria-label={`Copy ${label}`}>
        {copied ? <Check size={14} color="#2ECC71" /> : <Copy size={14} />}
      </button>
    </div>
  </div>
);
