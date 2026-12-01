import React, { useEffect, useRef, useState } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { QUALITY_PRESETS, type PairingParams, type PresetId } from '@castv/shared';
import type { AdaptationSnapshot } from './services/AdaptationController';
import { CastSession, type CastPhase } from './services/CastSession';
import { HomeScreen } from './screens/HomeScreen';
import { ScannerScreen } from './screens/ScannerScreen';
import { ReadyScreen } from './screens/ReadyScreen';
import { CastingScreen } from './screens/CastingScreen';
import { THEME } from './theme';

type MobileScreen = 'home' | 'scanner' | 'ready' | 'casting';

export default function App() {
  const [screen, setScreen] = useState<MobileScreen>('home');
  const [presetId, setPresetId] = useState<PresetId>('default');
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [pairing, setPairing] = useState<PairingParams | null>(null);
  const [castPhase, setCastPhase] = useState<CastPhase>('connecting');
  const [phaseDetail, setPhaseDetail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [silenceWarning, setSilenceWarning] = useState(false);
  const [adaptation, setAdaptation] = useState<AdaptationSnapshot>(() => ({
    bitrateMbps: QUALITY_PRESETS.default.startBitrateMbps,
    shortSidePx: QUALITY_PRESETS.default.shortSidePx,
    fps: QUALITY_PRESETS.default.fps,
    warningReason: null,
  }));

  const sessionRef = useRef<CastSession | null>(null);

  useEffect(() => {
    return () => {
      void sessionRef.current?.stop();
    };
  }, []);

  const startCast = () => {
    if (!pairing) return;
    setError(null);
    setSilenceWarning(false);
    const p = QUALITY_PRESETS[presetId];
    setAdaptation({
      bitrateMbps: p.startBitrateMbps,
      shortSidePx: p.shortSidePx,
      fps: p.fps,
      warningReason: null,
    });

    const session = new CastSession(pairing, presetId, audioEnabled, {
      onPhaseChange: (nextPhase, detail) => {
        setCastPhase(nextPhase);
        setPhaseDetail(detail ?? null);
        if (nextPhase === 'stopped') {
          sessionRef.current = null;
          setScreen('ready');
        }
      },
      onAdaptationUpdate: (snap) => {
        setAdaptation(snap);
      },
      onSilenceWarning: (isSilent) => {
        setSilenceWarning(isSilent);
      },
      onError: (msg) => {
        setError(msg);
      },
    });

    sessionRef.current = session;
    setScreen('casting');
    void session.start();
  };

  const stopCast = () => {
    void sessionRef.current?.stop();
    sessionRef.current = null;
    setScreen('ready');
  };

  const toggleLiveAudio = (enabled: boolean) => {
    setAudioEnabled(enabled);
    void sessionRef.current?.setAudioEnabled(enabled);
  };

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <SafeAreaView style={{ flex: 1, backgroundColor: THEME.colors.bg }}>
        {screen === 'home' && (
          <HomeScreen
            presetId={presetId}
            audioEnabled={audioEnabled}
            onChangePreset={setPresetId}
            onToggleAudio={setAudioEnabled}
            onOpenScanner={() => setScreen('scanner')}
            onPaired={(params) => {
              setPairing(params);
              setError(null);
              setScreen('ready');
            }}
          />
        )}

        {screen === 'scanner' && (
          <ScannerScreen
            onScanned={(params) => {
              setPairing(params);
              setError(null);
              setScreen('ready');
            }}
            onCancel={() => setScreen('home')}
          />
        )}

        {screen === 'ready' && pairing && (
          <ReadyScreen
            pairing={pairing}
            presetId={presetId}
            audioEnabled={audioEnabled}
            error={error}
            onStartCast={startCast}
            onBack={() => setScreen('home')}
          />
        )}

        {screen === 'casting' && (
          <CastingScreen
            phase={castPhase}
            detail={phaseDetail}
            adaptation={adaptation}
            audioEnabled={audioEnabled}
            silenceWarning={silenceWarning}
            onToggleAudio={toggleLiveAudio}
            onStop={stopCast}
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
