import React, { useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Camera } from 'react-native-camera-kit';
import { parsePairingUri, type PairingParams } from '@castv/shared';
import { THEME } from '../theme';

interface Props {
  onScanned: (pairing: PairingParams) => void;
  onCancel: () => void;
}

export const ScannerScreen: React.FC<Props> = ({ onScanned, onCancel }) => {
  const [hasPermission, setHasPermission] = useState(Platform.OS === 'ios');
  const [error, setError] = useState<string | null>(null);
  const handledRef = useRef(false);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA).then((status) => {
      setHasPermission(status === PermissionsAndroid.RESULTS.GRANTED);
    });
  }, []);

  const handleCode = (rawValue: string) => {
    if (handledRef.current) return;
    try {
      const pairing = parsePairingUri(rawValue);
      handledRef.current = true;
      onScanned(pairing);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid QR code');
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <Text style={styles.title}>Scan PC QR Code</Text>
        <Pressable onPress={onCancel} style={styles.cancelBtn}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </View>

      <View style={styles.cameraContainer}>
        {hasPermission ? (
          <Camera
            style={StyleSheet.absoluteFill}
            scanBarcode
            showFrame
            frameColor={THEME.colors.primary}
            laserColor={THEME.colors.primary}
            onReadCode={(event: { nativeEvent: { codeStringValue?: string } }) => {
              const val = event?.nativeEvent?.codeStringValue;
              if (val) handleCode(val);
            }}
          />
        ) : (
          <View style={styles.centerBox}>
            <Text style={styles.muted}>Camera permission is required to scan the CastV QR code.</Text>
          </View>
        )}
      </View>

      <View style={styles.footer}>
        {error ? (
          <Text style={styles.errorText}>{error}</Text>
        ) : (
          <Text style={styles.muted}>Align the QR code shown in CastV Desktop inside the frame.</Text>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.bg },
  topBar: {
    height: 56,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
  },
  title: { color: THEME.colors.text, fontSize: 17, fontWeight: '700' },
  cancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: THEME.radius,
    backgroundColor: THEME.colors.surface,
  },
  cancelText: { color: THEME.colors.text, fontSize: 14, fontWeight: '600' },
  cameraContainer: { flex: 1, backgroundColor: '#000000', overflow: 'hidden' },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  footer: {
    padding: 16,
    backgroundColor: THEME.colors.surface,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.border,
  },
  muted: { color: THEME.colors.textMuted, fontSize: 13, textAlign: 'center' },
  errorText: { color: THEME.colors.accentText, fontSize: 13, textAlign: 'center', fontWeight: '600' },
});
