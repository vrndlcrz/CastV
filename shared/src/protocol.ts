import { hmacSha256Hex, timingSafeEqualHex } from './crypto-pure.js';
import type { PresetId } from './presets.js';

export const DEFAULT_PORT = 47800;
export const MAX_MESSAGE_BYTES = 65_536;
export const MAX_CLOCK_SKEW_MS = 60_000;
export const PAIRING_KEY_HEX_LENGTH = 32; // 128-bit random key

export type MessageType =
  | 'hello'
  | 'approved'
  | 'rejected'
  | 'offer'
  | 'answer'
  | 'ice'
  | 'bye'
  | 'error';

export const ALLOWED_MESSAGE_TYPES: ReadonlySet<MessageType> = new Set([
  'hello',
  'approved',
  'rejected',
  'offer',
  'answer',
  'ice',
  'bye',
  'error',
]);

export interface EncoderCapabilities {
  h264Hardware: boolean;
  maxWidth: number;
  maxHeight: number;
  maxFps: number;
  supports1080p60: boolean;
}

export interface HelloPayload {
  deviceName: string;
  platform: 'android' | 'ios';
  osVersion: string;
  preset: PresetId;
  audioEnabled: boolean;
  capabilities?: EncoderCapabilities;
}

export interface ApprovedPayload {
  sessionId: string;
  pcName: string;
}

export interface RejectedPayload {
  reason: string;
}

export interface OfferPayload {
  sdp: string;
  type: 'offer';
  preset: PresetId;
  iceRestart?: boolean;
}

export interface AnswerPayload {
  sdp: string;
  type: 'answer';
}

export interface IcePayload {
  candidate: string;
  sdpMid: string | null;
  sdpMLineIndex: number | null;
}

export interface ByePayload {
  reason: string;
}

export interface ErrorPayload {
  code: string;
  message: string;
}

export interface PayloadByType {
  hello: HelloPayload;
  approved: ApprovedPayload;
  rejected: RejectedPayload;
  offer: OfferPayload;
  answer: AnswerPayload;
  ice: IcePayload;
  bye: ByePayload;
  error: ErrorPayload;
}

export interface SignedEnvelope<T extends MessageType = MessageType> {
  version: 1;
  type: T;
  id: string;
  ts: number;
  nonce: string;
  hmac: string;
  payload: PayloadByType[T];
}

export type AnySignedEnvelope = { [K in MessageType]: SignedEnvelope<K> }[MessageType];

export interface PairingParams {
  ip: string;
  port: number;
  key: string;
}

export function buildPairingUri(params: PairingParams): string {
  const cleanIp = params.ip.trim();
  const cleanKey = params.key.trim().toLowerCase();
  if (!isValidHost(cleanIp)) {
    throw new Error('Invalid pairing IP/host');
  }
  if (!Number.isInteger(params.port) || params.port < 1 || params.port > 65535) {
    throw new Error('Invalid pairing port');
  }
  if (!isValidPairingKey(cleanKey)) {
    throw new Error('Invalid 128-bit hex pairing key');
  }
  return `castv://pair?ip=${encodeURIComponent(cleanIp)}&port=${params.port}&key=${cleanKey}`;
}

export function parsePairingUri(uri: string): PairingParams {
  const trimmed = uri.trim();
  if (!trimmed.startsWith('castv://pair?')) {
    throw new Error('Not a CastV pairing QR code');
  }

  const query = trimmed.slice('castv://pair?'.length);
  const search = new URLSearchParams(query);
  const ip = (search.get('ip') ?? '').trim();
  const portRaw = (search.get('port') ?? '').trim();
  const key = (search.get('key') ?? '').trim().toLowerCase();
  const port = Number(portRaw);

  if (!isValidHost(ip)) {
    throw new Error('Invalid IP address in pairing code');
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Invalid port in pairing code');
  }
  if (!isValidPairingKey(key)) {
    throw new Error('Invalid key in pairing code');
  }

  return { ip, port, key };
}

export function isValidPairingKey(key: string): boolean {
  return /^[0-9a-f]{32}$/i.test(key.trim());
}

export function isValidHost(host: string): boolean {
  if (!host || host.length > 253) {
    return false;
  }
  // Reject control chars, spaces, or URL delimiters
  return /^[a-zA-Z0-9.-]+$/.test(host);
}

/**
 * Deterministic canonical string used as HMAC-SHA256 input on both phone and PC.
 */
export function canonicalSignableString<T extends MessageType>(
  envelope: Omit<SignedEnvelope<T>, 'hmac'>
): string {
  const canonicalPayload = canonicalizeJson(envelope.payload);
  return `${envelope.version}|${envelope.type}|${envelope.id}|${envelope.ts}|${envelope.nonce}|${canonicalPayload}`;
}

export function canonicalizeJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeJson(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  const entries = keys.map((k) => `${JSON.stringify(k)}:${canonicalizeJson(obj[k])}`);
  return `{${entries.join(',')}}`;
}

export function createNonce(): string {
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function signMessage<T extends MessageType>(
  type: T,
  payload: PayloadByType[T],
  keyHex: string,
  options?: { id?: string; ts?: number; nonce?: string }
): SignedEnvelope<T> {
  if (!isValidPairingKey(keyHex)) {
    throw new Error('Cannot sign message: invalid pairing key');
  }
  const unsigned: Omit<SignedEnvelope<T>, 'hmac'> = {
    version: 1,
    type,
    id: options?.id ?? createNonce(),
    ts: options?.ts ?? Date.now(),
    nonce: options?.nonce ?? createNonce(),
    payload,
  };
  const hmac = hmacSha256Hex(keyHex, canonicalSignableString(unsigned));
  return { ...unsigned, hmac };
}

export class NonceReplayGuard {
  private readonly seen = new Map<string, number>();

  constructor(private readonly windowMs: number = MAX_CLOCK_SKEW_MS, private readonly maxEntries: number = 2048) {}

  checkAndRecord(nonce: string, ts: number, now: number = Date.now()): { ok: boolean; reason?: string } {
    if (!/^[0-9a-f]{16,64}$/i.test(nonce)) {
      return { ok: false, reason: 'Malformed nonce' };
    }
    if (!Number.isFinite(ts) || Math.abs(now - ts) > this.windowMs) {
      return { ok: false, reason: 'Message timestamp outside allowed clock skew window' };
    }

    this.prune(now);

    const normalized = nonce.toLowerCase();
    if (this.seen.has(normalized)) {
      return { ok: false, reason: 'Replayed nonce rejected' };
    }

    if (this.seen.size >= this.maxEntries) {
      const oldestKey = this.seen.keys().next().value;
      if (oldestKey !== undefined) {
        this.seen.delete(oldestKey);
      }
    }

    this.seen.set(normalized, ts);
    return { ok: true };
  }

  private prune(now: number): void {
    const cutoff = now - this.windowMs;
    for (const [key, seenTs] of this.seen) {
      if (seenTs < cutoff) {
        this.seen.delete(key);
      }
    }
  }
}

export type ValidationResult =
  | { ok: true; envelope: AnySignedEnvelope }
  | { ok: false; reason: string };

export function parseAndVerifyMessage(
  raw: string | Uint8Array,
  keyHex: string,
  replayGuard: NonceReplayGuard,
  now: number = Date.now()
): ValidationResult {
  const byteLength = typeof raw === 'string' ? new TextEncoder().encode(raw).byteLength : raw.byteLength;
  if (byteLength > MAX_MESSAGE_BYTES) {
    return { ok: false, reason: `Message exceeds ${MAX_MESSAGE_BYTES} byte limit` };
  }

  let parsed: unknown;
  try {
    const text = typeof raw === 'string' ? raw : new TextDecoder().decode(raw);
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'Invalid JSON payload' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'Envelope must be a JSON object' };
  }

  const candidate = parsed as Partial<SignedEnvelope>;
  if (candidate.version !== 1) {
    return { ok: false, reason: 'Unsupported protocol version' };
  }
  if (!candidate.type || !ALLOWED_MESSAGE_TYPES.has(candidate.type)) {
    return { ok: false, reason: 'Unknown message type' };
  }
  if (typeof candidate.id !== 'string' || candidate.id.length < 4 || candidate.id.length > 64) {
    return { ok: false, reason: 'Invalid message id' };
  }
  if (typeof candidate.ts !== 'number') {
    return { ok: false, reason: 'Invalid timestamp' };
  }
  if (typeof candidate.nonce !== 'string') {
    return { ok: false, reason: 'Missing nonce' };
  }
  if (typeof candidate.hmac !== 'string' || !/^[0-9a-f]{64}$/i.test(candidate.hmac)) {
    return { ok: false, reason: 'Malformed HMAC signature' };
  }
  if (!candidate.payload || typeof candidate.payload !== 'object' || Array.isArray(candidate.payload)) {
    return { ok: false, reason: 'Invalid payload object' };
  }

  if (!validatePayloadShape(candidate.type, candidate.payload)) {
    return { ok: false, reason: `Invalid payload shape for ${candidate.type}` };
  }

  const replay = replayGuard.checkAndRecord(candidate.nonce, candidate.ts, now);
  if (!replay.ok) {
    return { ok: false, reason: replay.reason ?? 'Replay check failed' };
  }

  const unsigned: Omit<SignedEnvelope, 'hmac'> = {
    version: 1,
    type: candidate.type,
    id: candidate.id,
    ts: candidate.ts,
    nonce: candidate.nonce,
    payload: candidate.payload as PayloadByType[typeof candidate.type],
  };

  const expectedHmac = hmacSha256Hex(keyHex, canonicalSignableString(unsigned));
  if (!timingSafeEqualHex(expectedHmac, candidate.hmac.toLowerCase())) {
    return { ok: false, reason: 'HMAC verification failed' };
  }

  return { ok: true, envelope: candidate as AnySignedEnvelope };
}

function validatePayloadShape(type: MessageType, payload: unknown): boolean {
  const obj = payload as Record<string, unknown>;
  switch (type) {
    case 'hello':
      return (
        typeof obj.deviceName === 'string' &&
        obj.deviceName.length > 0 &&
        obj.deviceName.length <= 128 &&
        (obj.platform === 'android' || obj.platform === 'ios') &&
        typeof obj.osVersion === 'string' &&
        (obj.preset === 'battery' || obj.preset === 'smooth' || obj.preset === 'default') &&
        typeof obj.audioEnabled === 'boolean'
      );
    case 'approved':
      return typeof obj.sessionId === 'string' && typeof obj.pcName === 'string';
    case 'rejected':
    case 'bye':
      return typeof obj.reason === 'string';
    case 'offer':
      return (
        typeof obj.sdp === 'string' &&
        obj.sdp.length > 0 &&
        obj.type === 'offer' &&
        (obj.preset === 'battery' || obj.preset === 'smooth' || obj.preset === 'default')
      );
    case 'answer':
      return typeof obj.sdp === 'string' && obj.sdp.length > 0 && obj.type === 'answer';
    case 'ice':
      return (
        typeof obj.candidate === 'string' &&
        (obj.sdpMid === null || typeof obj.sdpMid === 'string') &&
        (obj.sdpMLineIndex === null || typeof obj.sdpMLineIndex === 'number')
      );
    case 'error':
      return typeof obj.code === 'string' && typeof obj.message === 'string';
  }
}
