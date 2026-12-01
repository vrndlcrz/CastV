import React from 'react';
import { PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View, type Permission } from 'react-native';
import { QUALITY_PRESETS, type PairingParams, type PresetId } from '@castv/shared';
import { CastVLogo } from '../components/CastVLogo';
import { THEME } from '../theme';

interface Props {
  pairing: PairingParams;
  presetId: PresetId;
  audioEnabled: boolean;
  error: string | null;
  onStartCast: () => void;
  onBack: () => void;
}

export const ReadyScreen: React.FC<Props> = ({
  pairing,
  presetId,
  audioEnabled,
  error,
  onStartCast,
  onBack,
}) => {
  const preset = QUALITY_PRESETS[presetId];

  const requestPermissionsAndStart = async () => {
    if (Platform.OS === 'android') {
      // Android OS requires RECORD_AUDIO permission for AudioPlaybackCaptureConfiguration
      // (microphone hardware is never opened; audio comes from MediaProjection playback).
      const grants: Permission[] = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
      if (Number(Platform.Version) >= 33) {
        grants.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      }
      await PermissionsAndroid.requestMultiple(grants);
    }
    onStartCast();
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <CastVLogo />
      </View>

      <View style={styles.body}>
        <View style={styles.card}>
          <Text style={styles.title}>Ready to Cast</Text>
          <Row label="Target PC" value={`${pairing.ip}:${pairing.port}`} />
          <Row label="Preset" value={`${preset.label} (${preset.description})`} />
          <Row label="Game Audio" value={audioEnabled ? 'On (48 kHz Opus)' : 'Off'} />
          <Row label="Security" value="HMAC-SHA256 + PC Allow gate" />
        </View>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <Pressable
          onPress={() => void requestPermissionsAndStart()}
          style={({ pressed }) => [styles.primaryBtn, pressed && styles.primaryBtnPressed]}
        >
          <Text style={styles.primaryBtnText}>Start Casting</Text>
        </Pressable>

        <Pressable onPress={onBack} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>Change Settings</Text>
        </Pressable>
      </View>
    </View>
  );
};

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <View style={styles.row}>
    <Text style={styles.rowLabel}>{label}</Text>
    <Text style={styles.rowValue}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.bg, padding: 20 },
  header: { marginBottom: 24 },
  body: { flex: 1, justifyContent: 'center', gap: 16 },
  card: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radius,
    padding: 16,
    gap: 12,
  },
  title: { color: THEME.colors.text, fontSize: 20, fontWeight: '700', marginBottom: 4 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
  },
  rowLabel: { color: THEME.colors.textMuted, fontSize: 13 },
  rowValue: { color: THEME.colors.text, fontSize: 13, fontWeight: '600' },
  errorBox: {
    backgroundColor: '#2A1215',
    borderWidth: 1,
    borderColor: THEME.colors.primary,
    borderRadius: THEME.radius,
    padding: 12,
  },
  errorText: { color: THEME.colors.accentText, fontSize: 13 },
  primaryBtn: {
    height: 48,
    borderRadius: THEME.radius,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnPressed: { backgroundColor: THEME.colors.primaryPressed },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  secondaryBtn: {
    height: 44,
    borderRadius: THEME.radius,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: THEME.colors.text, fontSize: 14, fontWeight: '600' },
});
