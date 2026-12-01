import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_PORT,
  PRESET_ORDER,
  QUALITY_PRESETS,
  isValidHost,
  isValidPairingKey,
  type EncoderCapabilities,
  type PairingParams,
  type PresetId,
} from '@castv/shared';
import { CastVLogo } from '../components/CastVLogo';
import { CastVCapture } from '../native/CastVCapture';
import { THEME } from '../theme';

const STORAGE_KEY_LAST_HOST = 'castv:last_manual_host';

interface Props {
  presetId: PresetId;
  audioEnabled: boolean;
  onChangePreset: (id: PresetId) => void;
  onToggleAudio: (enabled: boolean) => void;
  onOpenScanner: () => void;
  onPaired: (pairing: PairingParams) => void;
}

export const HomeScreen: React.FC<Props> = ({
  presetId,
  audioEnabled,
  onChangePreset,
  onToggleAudio,
  onOpenScanner,
  onPaired,
}) => {
  const [capabilities, setCapabilities] = useState<EncoderCapabilities | null>(null);
  const [showManual, setShowManual] = useState(false);
  const [ip, setIp] = useState('');
  const [portText, setPortText] = useState(String(DEFAULT_PORT));
  const [keyHex, setKeyHex] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  useEffect(() => {
    void CastVCapture.getEncoderCapabilities().then(setCapabilities).catch(() => {});
    void AsyncStorage.getItem(STORAGE_KEY_LAST_HOST).then((saved) => {
      if (saved) setIp(saved);
    });
  }, []);

  const submitManual = async () => {
    const cleanIp = ip.trim();
    const port = Number(portText.trim());
    const cleanKey = keyHex.trim().toLowerCase();

    if (!isValidHost(cleanIp)) {
      setManualError('Enter a valid PC IP address (e.g. 192.168.1.42).');
      return;
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      setManualError('Port must be between 1 and 65535.');
      return;
    }
    if (!isValidPairingKey(cleanKey)) {
      setManualError('Key must be the 32-character hex key shown on the PC.');
      return;
    }

    setManualError(null);
    await AsyncStorage.setItem(STORAGE_KEY_LAST_HOST, cleanIp);
    onPaired({ ip: cleanIp, port, key: cleanKey });
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <CastVLogo size={30} />
        <Text style={styles.subtitle}>Low-latency local screen &amp; game audio casting</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Quality Preset</Text>
        <View style={styles.presetList}>
          {PRESET_ORDER.map((id) => {
            const p = QUALITY_PRESETS[id];
            const selected = presetId === id;
            const unsupported = id === 'default' && capabilities && !capabilities.supports1080p60;
            return (
              <Pressable
                key={id}
                onPress={() => onChangePreset(id)}
                style={[styles.presetItem, selected && styles.presetItemSelected]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.presetTitle}>{p.label}</Text>
                  <Text style={styles.presetDesc}>{p.description}</Text>
                  {unsupported && (
                    <Text style={styles.warnText}>HW 1080p60 not reported — may step down automatically</Text>
                  )}
                </View>
                <View style={[styles.radio, selected && styles.radioSelected]} />
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.card, styles.rowBetween]}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text style={styles.sectionTitle}>Game Audio</Text>
          <Text style={styles.muted}>Opus 48 kHz stereo · Captures game/media audio, never mic</Text>
        </View>
        <Switch
          value={audioEnabled}
          onValueChange={onToggleAudio}
          trackColor={{ false: THEME.colors.border, true: THEME.colors.primary }}
          thumbColor="#FFFFFF"
        />
      </View>

      <Pressable
        onPress={onOpenScanner}
        style={({ pressed }) => [styles.primaryBtn, pressed && styles.primaryBtnPressed]}
      >
        <Text style={styles.primaryBtnText}>Scan PC QR Code</Text>
      </Pressable>

      <Pressable onPress={() => setShowManual((v) => !v)} style={styles.secondaryBtn}>
        <Text style={styles.secondaryBtnText}>
          {showManual ? 'Hide Manual Pairing' : 'Enter IP, Port & Key Manually'}
        </Text>
      </Pressable>

      {showManual && (
        <View style={styles.card}>
          <Text style={styles.label}>PC IP Address</Text>
          <TextInput
            value={ip}
            onChangeText={setIp}
            placeholder="192.168.1.42"
            placeholderTextColor={THEME.colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="decimal-pad"
            style={styles.input}
          />

          <Text style={styles.label}>Port</Text>
          <TextInput
            value={portText}
            onChangeText={setPortText}
            placeholder="47800"
            placeholderTextColor={THEME.colors.textMuted}
            keyboardType="number-pad"
            style={styles.input}
          />

          <Text style={styles.label}>32-char Hex Key</Text>
          <TextInput
            value={keyHex}
            onChangeText={setKeyHex}
            placeholder="0123456789abcdef0123456789abcdef"
            placeholderTextColor={THEME.colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />

          {manualError && <Text style={styles.errorText}>{manualError}</Text>}

          <Pressable
            onPress={() => void submitManual()}
            style={({ pressed }) => [styles.primaryBtn, { marginTop: 8 }, pressed && styles.primaryBtnPressed]}
          >
            <Text style={styles.primaryBtnText}>Continue</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.bg },
  content: { padding: 20, gap: 16 },
  header: { gap: 6, marginBottom: 4 },
  subtitle: { color: THEME.colors.textMuted, fontSize: 14 },
  card: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radius,
    padding: 16,
    gap: 12,
  },
  sectionTitle: { color: THEME.colors.text, fontSize: 15, fontWeight: '700' },
  muted: { color: THEME.colors.textMuted, fontSize: 13, marginTop: 2 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  presetList: { gap: 8 },
  presetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: THEME.radius,
    backgroundColor: THEME.colors.bg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  presetItemSelected: {
    borderColor: THEME.colors.primary,
    backgroundColor: THEME.colors.surfaceHover,
  },
  presetTitle: { color: THEME.colors.text, fontSize: 15, fontWeight: '600' },
  presetDesc: { color: THEME.colors.textMuted, fontSize: 13, marginTop: 2 },
  warnText: { color: THEME.colors.warning, fontSize: 12, marginTop: 4 },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: THEME.colors.border,
  },
  radioSelected: {
    borderColor: THEME.colors.primary,
    backgroundColor: THEME.colors.primary,
  },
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
  label: { color: THEME.colors.textMuted, fontSize: 12, fontWeight: '600' },
  input: {
    height: 44,
    borderRadius: THEME.radius,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    backgroundColor: THEME.colors.bg,
    color: THEME.colors.text,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  errorText: { color: THEME.colors.accentText, fontSize: 13 },
});
