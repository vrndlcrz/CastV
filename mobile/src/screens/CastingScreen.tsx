import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { ScreenCapturePickerView } from 'react-native-webrtc';
import { Platform } from 'react-native';
import { CastVLogo } from '../components/CastVLogo';
import type { AdaptationSnapshot } from '../services/AdaptationController';
import type { CastPhase } from '../services/CastSession';
import { THEME } from '../theme';

interface Props {
  phase: CastPhase;
  detail: string | null;
  adaptation: AdaptationSnapshot;
  audioEnabled: boolean;
  silenceWarning: boolean;
  onToggleAudio: (enabled: boolean) => void;
  onStop: () => void;
}

export const CastingScreen: React.FC<Props> = ({
  phase,
  detail,
  adaptation,
  audioEnabled,
  silenceWarning,
  onToggleAudio,
  onStop,
}) => {
  const isLive = phase === 'casting';
  const statusColor = isLive ? THEME.colors.success : THEME.colors.warning;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <CastVLogo />
        <View style={styles.statusPill}>
          <View style={[styles.dot, { backgroundColor: statusColor }]} />
          <Text style={styles.statusText}>
            {phase === 'awaiting_approval'
              ? 'Waiting for Allow on PC'
              : phase === 'casting'
                ? 'Casting Live'
                : phase === 'reconnecting'
                  ? 'Reconnecting'
                  : 'Starting…'}
          </Text>
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.card}>
          <Text style={styles.metricTitle}>Current Stream</Text>
          <Text style={styles.metricBig}>
            {adaptation.shortSidePx}p · {adaptation.fps} FPS · {adaptation.bitrateMbps.toFixed(1)} Mbps
          </Text>
          {detail && <Text style={styles.muted}>{detail}</Text>}
          {adaptation.warningReason && <Text style={styles.warnText}>{adaptation.warningReason}</Text>}
        </View>

        <View style={[styles.card, styles.rowBetween]}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={styles.metricTitle}>Game Audio</Text>
            <Text style={styles.muted}>Mute or unmute playback capture anytime</Text>
          </View>
          <Switch
            value={audioEnabled}
            onValueChange={onToggleAudio}
            trackColor={{ false: THEME.colors.border, true: THEME.colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        {silenceWarning && audioEnabled && (
          <View style={styles.silenceBox}>
            <Text style={styles.silenceTitle}>Only silence is being captured</Text>
            <Text style={styles.muted}>
              No game sound is playing, or the foreground app blocks Android AudioPlaybackCapture.
            </Text>
          </View>
        )}

        {Platform.OS === 'ios' && (
          <View style={styles.card}>
            <Text style={styles.metricTitle}>iOS Broadcast Picker</Text>
            <Text style={styles.muted}>Tap below to start or stop the CastV ReplayKit broadcast extension.</Text>
            <View style={{ width: 48, height: 48, marginTop: 8 }}>
              <ScreenCapturePickerView />
            </View>
          </View>
        )}

        <Pressable
          onPress={onStop}
          style={({ pressed }) => [styles.stopBtn, pressed && styles.stopBtnPressed]}
        >
          <Text style={styles.stopBtnText}>Stop Casting</Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.bg, padding: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: THEME.radius,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { color: THEME.colors.text, fontSize: 13, fontWeight: '600' },
  body: { flex: 1, justifyContent: 'center', gap: 16 },
  card: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radius,
    padding: 16,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  metricTitle: { color: THEME.colors.text, fontSize: 15, fontWeight: '700' },
  metricBig: { color: THEME.colors.text, fontSize: 20, fontWeight: '700', marginTop: 4 },
  muted: { color: THEME.colors.textMuted, fontSize: 13, lineHeight: 18 },
  warnText: { color: THEME.colors.warning, fontSize: 13, fontWeight: '600', marginTop: 4 },
  silenceBox: {
    backgroundColor: '#29200E',
    borderWidth: 1,
    borderColor: THEME.colors.warning,
    borderRadius: THEME.radius,
    padding: 14,
    gap: 4,
  },
  silenceTitle: { color: THEME.colors.warning, fontSize: 14, fontWeight: '700' },
  stopBtn: {
    height: 48,
    borderRadius: THEME.radius,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  stopBtnPressed: { backgroundColor: THEME.colors.primaryPressed },
  stopBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
