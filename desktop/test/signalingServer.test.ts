import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { signMessage, parseAndVerifyMessage, NonceReplayGuard, MAX_MESSAGE_BYTES } from '@castv/shared';
import { CastVSignalingServer } from '../electron/signalingServer.js';
import type { SignalingToRendererEvent } from '../electron/types.js';

describe('CastVSignalingServer', () => {
  let server: CastVSignalingServer | null = null;

  afterEach(async () => {
    if (server) {
      await server.stop();
      server = null;
    }
  });

  it('requires approval before accepting offer and enforces HMAC + replay checks', async () => {
    const events: SignalingToRendererEvent[] = [];
    server = new CastVSignalingServer((e) => events.push(e), 0);
    const port = await server.start();
    const key = server.getPairingKey();

    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    await new Promise<void>((resolve) => ws.once('open', () => resolve()));

    const clientGuard = new NonceReplayGuard();
    const receivedFromServer: string[] = [];
    ws.on('message', (data) => {
      receivedFromServer.push(data.toString('utf8'));
    });

    // 1. Send valid signed hello
    const hello = signMessage(
      'hello',
      {
        deviceName: 'Pixel 9',
        platform: 'android',
        osVersion: '15',
        preset: 'default',
        audioEnabled: true,
      },
      key
    );
    ws.send(JSON.stringify(hello));

    await waitFor(() => events.some((e) => e.kind === 'approval_requested'));
    const approvalEvent = events.find((e) => e.kind === 'approval_requested')!;
    expect(approvalEvent.kind).toBe('approval_requested');

    // 2. Approve session and verify server sends signed 'approved'
    if (approvalEvent.kind === 'approval_requested') {
      server.approveSession(approvalEvent.data.sessionId);
    }
    await waitFor(() => receivedFromServer.length >= 1);
    const approvedCheck = parseAndVerifyMessage(receivedFromServer[0], key, clientGuard);
    expect(approvedCheck.ok).toBe(true);
    if (approvedCheck.ok) {
      expect(approvedCheck.envelope.type).toBe('approved');
    }

    // 3. Send signed offer after approval
    const offer = signMessage(
      'offer',
      { type: 'offer', sdp: 'v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\n', preset: 'default' },
      key
    );
    ws.send(JSON.stringify(offer));
    await waitFor(() => events.some((e) => e.kind === 'offer'));

    // 4. Replaying exact same offer must fail and close connection
    const closed = new Promise<number>((resolve) => ws.once('close', (code) => resolve(code)));
    ws.send(JSON.stringify(offer));
    const closeCode = await closed;
    expect(closeCode).toBe(1008);
  });

  it('rejects unapproved offer and oversized frames', async () => {
    const events: SignalingToRendererEvent[] = [];
    server = new CastVSignalingServer((e) => events.push(e), 0);
    const port = await server.start();
    const key = server.getPairingKey();

    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    await new Promise<void>((resolve) => ws.once('open', () => resolve()));

    const closed = new Promise<number>((resolve) => ws.once('close', (code) => resolve(code)));
    const offer = signMessage(
      'offer',
      { type: 'offer', sdp: 'v=0\r\n', preset: 'default' },
      key
    );
    ws.send(JSON.stringify(offer));
    expect(await closed).toBe(1008);
    expect(events.some((e) => e.kind === 'offer')).toBe(false);

    // Oversized frame rejected by ws maxPayload
    const ws2 = new WebSocket(`ws://127.0.0.1:${port}`);
    await new Promise<void>((resolve) => ws2.once('open', () => resolve()));
    const closed2 = new Promise<void>((resolve) => ws2.once('close', () => resolve()));
    ws2.send('A'.repeat(MAX_MESSAGE_BYTES + 128));
    await closed2;
  });
});

async function waitFor(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error('Timed out waiting for condition');
    }
    await new Promise((r) => setTimeout(r, 15));
  }
}
