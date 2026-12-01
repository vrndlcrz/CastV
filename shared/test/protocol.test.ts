import { describe, expect, it } from 'vitest';
import {
  MAX_MESSAGE_BYTES,
  NonceReplayGuard,
  QUALITY_PRESETS,
  buildPairingUri,
  computeScaledDimensions,
  hmacSha256Hex,
  parseAndVerifyMessage,
  parsePairingUri,
  signMessage,
} from '../src/index.js';

const TEST_KEY = '0123456789abcdef0123456789abcdef';

describe('Pairing URI', () => {
  it('builds and parses valid castv://pair URI', () => {
    const uri = buildPairingUri({ ip: '192.168.1.42', port: 47800, key: TEST_KEY });
    expect(uri).toBe('castv://pair?ip=192.168.1.42&port=47800&key=0123456789abcdef0123456789abcdef');
    expect(parsePairingUri(uri)).toEqual({
      ip: '192.168.1.42',
      port: 47800,
      key: TEST_KEY,
    });
  });

  it('rejects malformed URIs and bad keys', () => {
    expect(() => parsePairingUri('https://example.com')).toThrow();
    expect(() => parsePairingUri('castv://pair?ip=192.168.1.1&port=47800&key=short')).toThrow();
    expect(() => parsePairingUri('castv://pair?ip=192.168.1.1&port=99999&key=' + TEST_KEY)).toThrow();
  });
});

describe('Presets and dimension scaling', () => {
  it('preserves aspect ratio and enforces even dimensions', () => {
    const dims = computeScaledDimensions(2401, 1081, QUALITY_PRESETS.default.shortSidePx);
    expect(dims.width % 2).toBe(0);
    expect(dims.height % 2).toBe(0);
    expect(Math.min(dims.width, dims.height)).toBeLessThanOrEqual(1080);

    const down720 = computeScaledDimensions(2400, 1080, QUALITY_PRESETS.smooth.shortSidePx);
    expect(down720).toEqual({ width: 1600, height: 720 });
  });
});

describe('HMAC signing and replay protection', () => {
  it('signs and verifies hello messages', () => {
    const now = 1_700_000_000_000;
    const envelope = signMessage(
      'hello',
      {
        deviceName: 'Pixel 9 Pro',
        platform: 'android',
        osVersion: '15',
        preset: 'default',
        audioEnabled: true,
      },
      TEST_KEY,
      { ts: now, nonce: 'abcdef0123456789abcdef0123456789' }
    );

    const guard = new NonceReplayGuard();
    const first = parseAndVerifyMessage(JSON.stringify(envelope), TEST_KEY, guard, now);
    expect(first.ok).toBe(true);

    const replay = parseAndVerifyMessage(JSON.stringify(envelope), TEST_KEY, guard, now + 500);
    expect(replay.ok).toBe(false);
  });

  it('rejects tampered payloads and oversized messages', () => {
    const now = 1_700_000_000_000;
    const envelope = signMessage('bye', { reason: 'done' }, TEST_KEY, { ts: now });
    const tampered = { ...envelope, payload: { reason: 'evil' } };

    const guard = new NonceReplayGuard();
    expect(parseAndVerifyMessage(JSON.stringify(tampered), TEST_KEY, guard, now).ok).toBe(false);

    const huge = 'x'.repeat(MAX_MESSAGE_BYTES + 1);
    expect(parseAndVerifyMessage(huge, TEST_KEY, guard, now).ok).toBe(false);
  });

  it('computes standard RFC 4231 HMAC-SHA256 vector', () => {
    const mac = hmacSha256Hex('0b'.repeat(20), 'Hi There');
    expect(mac).toBe('b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7');
  });
});
