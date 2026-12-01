import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { PairingInfo, PendingApproval } from '../electron/types.js';
import { ReceiverSession, type ReceiverStats } from './webrtc/ReceiverSession.js';
import { WaitingScreen } from './components/WaitingScreen.js';
import { ApproveScreen } from './components/ApproveScreen.js';
import { PlayerScreen } from './components/PlayerScreen.js';
import { ReconnectingScreen } from './components/ReconnectingScreen.js';

type ScreenState = 'waiting' | 'approve' | 'player' | 'reconnecting';

const EMPTY_STATS: ReceiverStats = {
  fps: 0,
  bitrateMbps: 0,
  rttMs: 0,
  packetLossPct: 0,
  decoder: 'H.264',
  resolution: '—',
};

export const App: React.FC = () => {
  const [screen, setScreen] = useState<ScreenState>('waiting');
  const [pairing, setPairing] = useState<PairingInfo | null>(null);
  const [pending, setPending] = useState<PendingApproval | null>(null);
  const [activeDeviceName, setActiveDeviceName] = useState('Phone');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [connectionState, setConnectionState] = useState<RTCPeerConnectionState>('new');
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [showStats, setShowStats] = useState(false); // off by default per spec
  const [stats, setStats] = useState<ReceiverStats>(EMPTY_STATS);
  const [reconnectReason, setReconnectReason] = useState('Connection interrupted');

  const sessionIdRef = useRef<string | null>(null);
  const receiverRef = useRef<ReceiverSession | null>(null);

  const cleanupReceiver = useCallback(() => {
    receiverRef.current?.close();
    receiverRef.current = null;
    sessionIdRef.current = null;
    setStream(null);
    setConnectionState('new');
    setStats(EMPTY_STATS);
    void window.castv.setDisplaySleepPrevented(false);
  }, []);

  const ensureReceiver = useCallback((sessionId: string): ReceiverSession => {
    if (receiverRef.current && sessionIdRef.current === sessionId) {
      return receiverRef.current;
    }

    receiverRef.current?.close();
    sessionIdRef.current = sessionId;

    const receiver = new ReceiverSession({
      onStream: (mediaStream) => {
        setStream(mediaStream);
      },
      onIceCandidate: (ice) => {
        void window.castv.sendIce(sessionId, ice);
      },
      onConnectionStateChange: (state) => {
        setConnectionState(state);
        if (state === 'connected') {
          setScreen('player');
          void window.castv.setDisplaySleepPrevented(true);
        } else if (state === 'disconnected') {
          setReconnectReason('ICE connection interrupted — attempting recovery');
          setScreen('reconnecting');
        } else if (state === 'failed') {
          setReconnectReason('WebRTC ICE connection failed');
          setScreen('reconnecting');
        }
      },
      onStats: (nextStats) => {
        setStats(nextStats);
      },
    });

    receiverRef.current = receiver;
    return receiver;
  }, []);

  useEffect(() => {
    void window.castv.getPairingInfo().then(setPairing);
    void window.castv.isFullscreen().then(setFullscreen);

    const offFs = window.castv.onFullscreenChanged((isFs) => {
      setFullscreen(isFs);
    });

    const offSig = window.castv.onSignalingEvent((event) => {
      switch (event.kind) {
        case 'approval_requested': {
          setPending(event.data);
          setActiveDeviceName(event.data.hello.deviceName);
          setScreen('approve');
          break;
        }
        case 'offer': {
          const receiver = ensureReceiver(event.sessionId);
          setScreen('player');
          void window.castv.setDisplaySleepPrevented(true);
          void receiver.handleOffer(event.data).then((answer) => {
            return window.castv.sendAnswer(event.sessionId, answer);
          });
          break;
        }
        case 'ice': {
          if (receiverRef.current && sessionIdRef.current === event.sessionId) {
            void receiverRef.current.addIceCandidate(event.data);
          }
          break;
        }
        case 'bye': {
          cleanupReceiver();
          setPending(null);
          setScreen('waiting');
          break;
        }
        case 'peer_disconnected': {
          if (sessionIdRef.current === event.sessionId) {
            cleanupReceiver();
            setPending(null);
            setScreen('waiting');
          } else if (pending?.sessionId === event.sessionId) {
            setPending(null);
            setScreen('waiting');
          }
          break;
        }
        case 'error': {
          setReconnectReason(event.data.message);
          break;
        }
      }
    });

    return () => {
      offFs();
      offSig();
      cleanupReceiver();
    };
  }, [cleanupReceiver, ensureReceiver, pending?.sessionId]);

  useEffect(() => {
    const receiver = receiverRef.current;
    if (!receiver) return;
    if (showStats && screen === 'player') {
      receiver.startStatsLoop();
    } else {
      receiver.stopStatsLoop();
    }
  }, [showStats, screen]);

  const handleApprove = () => {
    if (!pending) return;
    const id = pending.sessionId;
    ensureReceiver(id);
    setPending(null);
    setScreen('player');
    void window.castv.approveSession(id);
  };

  const handleReject = () => {
    if (!pending) return;
    const id = pending.sessionId;
    setPending(null);
    cleanupReceiver();
    setScreen('waiting');
    void window.castv.rejectSession(id, 'Denied by PC user');
  };

  const handleDisconnect = () => {
    const id = sessionIdRef.current;
    cleanupReceiver();
    setPending(null);
    setScreen('waiting');
    if (fullscreen) {
      void window.castv.setFullscreen(false);
    }
    if (id) {
      void window.castv.sendBye(id, 'Ended by PC user');
    }
  };

  if (screen === 'approve' && pending) {
    return <ApproveScreen pending={pending} onApprove={handleApprove} onReject={handleReject} />;
  }

  if (screen === 'player') {
    return (
      <PlayerScreen
        deviceName={activeDeviceName}
        stream={stream}
        connectionState={connectionState}
        muted={muted}
        fullscreen={fullscreen}
        showStats={showStats}
        stats={stats}
        onToggleMute={() => setMuted((m) => !m)}
        onToggleFullscreen={() => void window.castv.setFullscreen(!fullscreen)}
        onToggleStats={() => setShowStats((s) => !s)}
        onDisconnect={handleDisconnect}
      />
    );
  }

  if (screen === 'reconnecting') {
    return (
      <ReconnectingScreen
        deviceName={activeDeviceName}
        reason={reconnectReason}
        onCancel={handleDisconnect}
      />
    );
  }

  return (
    <WaitingScreen
      pairing={pairing}
      platform={window.castv.getPlatform()}
      onSelectIp={(ip) => void window.castv.selectIp(ip).then(setPairing)}
      onRotateKey={() => void window.castv.rotateKey().then(setPairing)}
    />
  );
};
