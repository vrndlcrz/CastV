import crypto from 'node:crypto';
import os from 'node:os';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  DEFAULT_PORT,
  MAX_MESSAGE_BYTES,
  NonceReplayGuard,
  parseAndVerifyMessage,
  signMessage,
  type AnswerPayload,
  type IcePayload,
  type MessageType,
  type PayloadByType,
} from '@castv/shared';
import type { SignalingToRendererEvent } from './types.js';

interface ActiveClient {
  sessionId: string;
  ws: WebSocket;
  remoteIp: string;
  approved: boolean;
  helloReceived: boolean;
  replayGuard: NonceReplayGuard;
}

export class CastVSignalingServer {
  private wss: WebSocketServer | null = null;
  private pairingKey: string;
  private boundPort: number;
  private activeClient: ActiveClient | null = null;

  constructor(
    private readonly onEvent: (event: SignalingToRendererEvent) => void,
    private readonly port: number = DEFAULT_PORT
  ) {
    this.pairingKey = crypto.randomBytes(16).toString('hex');
    this.boundPort = port;
  }

  getPort(): number {
    return this.boundPort;
  }

  getPairingKey(): string {
    return this.pairingKey;
  }

  rotatePairingKey(): string {
    this.disconnectActiveClient('Pairing key rotated');
    this.pairingKey = crypto.randomBytes(16).toString('hex');
    return this.pairingKey;
  }

  async start(): Promise<number> {
    if (this.wss) {
      return this.boundPort;
    }

    await new Promise<void>((resolve, reject) => {
      const server = new WebSocketServer({
        host: '0.0.0.0',
        port: this.port,
        maxPayload: MAX_MESSAGE_BYTES,
      });

      server.once('listening', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          this.boundPort = addr.port;
        }
        this.wss = server;
        resolve();
      });

      server.once('error', (err) => {
        reject(err);
      });

      server.on('connection', (ws, req) => {
        this.handleConnection(ws, req.socket.remoteAddress ?? 'unknown');
      });
    });

    return this.boundPort;
  }

  async stop(): Promise<void> {
    this.disconnectActiveClient('Server shutting down');
    if (!this.wss) return;
    const server = this.wss;
    this.wss = null;
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  }

  approveSession(sessionId: string): void {
    const client = this.activeClient;
    if (!client || client.sessionId !== sessionId || !client.helloReceived) {
      return;
    }
    client.approved = true;
    this.sendSigned(client.ws, 'approved', {
      sessionId: client.sessionId,
      pcName: os.hostname(),
    });
  }

  rejectSession(sessionId: string, reason = 'Denied by PC user'): void {
    const client = this.activeClient;
    if (!client || client.sessionId !== sessionId) {
      return;
    }
    this.sendSigned(client.ws, 'rejected', { reason });
    client.ws.close(1000, reason);
    this.activeClient = null;
  }

  sendAnswer(sessionId: string, answer: AnswerPayload): void {
    const client = this.activeClient;
    if (!client || client.sessionId !== sessionId || !client.approved) return;
    this.sendSigned(client.ws, 'answer', answer);
  }

  sendIce(sessionId: string, ice: IcePayload): void {
    const client = this.activeClient;
    if (!client || client.sessionId !== sessionId || !client.approved) return;
    this.sendSigned(client.ws, 'ice', ice);
  }

  sendBye(sessionId: string, reason = 'Ended by PC user'): void {
    const client = this.activeClient;
    if (!client || client.sessionId !== sessionId) return;
    this.sendSigned(client.ws, 'bye', { reason });
    client.ws.close(1000, reason);
    this.activeClient = null;
  }

  private disconnectActiveClient(reason: string): void {
    if (!this.activeClient) return;
    try {
      if (this.activeClient.ws.readyState === this.activeClient.ws.OPEN) {
        this.sendSigned(this.activeClient.ws, 'bye', { reason });
      }
      this.activeClient.ws.close(1000, reason);
    } catch {
      // Ignore socket close error
    }
    this.activeClient = null;
  }

  private handleConnection(ws: WebSocket, remoteIp: string): void {
    if (this.activeClient && this.activeClient.ws.readyState === this.activeClient.ws.OPEN) {
      this.sendSigned(ws, 'error', {
        code: 'BUSY',
        message: 'Another device is currently connected or pending approval.',
      });
      ws.close(1008, 'Busy');
      return;
    }

    const client: ActiveClient = {
      sessionId: crypto.randomUUID(),
      ws,
      remoteIp: remoteIp.replace(/^::ffff:/, ''),
      approved: false,
      helloReceived: false,
      replayGuard: new NonceReplayGuard(),
    };
    this.activeClient = client;

    ws.on('message', (data, isBinary) => {
      if (isBinary) {
        this.rejectBadMessage(client, 'Binary signaling frames are not allowed');
        return;
      }

      const rawText = typeof data === 'string' ? data : data.toString('utf8');
      const result = parseAndVerifyMessage(rawText, this.pairingKey, client.replayGuard);
      if (!result.ok) {
        this.rejectBadMessage(client, result.reason);
        return;
      }

      const env = result.envelope;
      switch (env.type) {
        case 'hello': {
          if (client.helloReceived) {
            this.rejectBadMessage(client, 'Duplicate hello');
            return;
          }
          client.helloReceived = true;
          this.onEvent({
            kind: 'approval_requested',
            data: {
              sessionId: client.sessionId,
              hello: env.payload,
              remoteIp: client.remoteIp,
            },
          });
          break;
        }
        case 'offer': {
          if (!client.approved) {
            this.sendSigned(ws, 'error', {
              code: 'NOT_APPROVED',
              message: 'PC user has not approved casting yet.',
            });
            ws.close(1008, 'Not approved');
            return;
          }
          this.onEvent({ kind: 'offer', sessionId: client.sessionId, data: env.payload });
          break;
        }
        case 'ice': {
          if (!client.approved) return;
          this.onEvent({ kind: 'ice', sessionId: client.sessionId, data: env.payload });
          break;
        }
        case 'bye': {
          this.onEvent({ kind: 'bye', sessionId: client.sessionId, data: env.payload });
          ws.close(1000, 'bye');
          if (this.activeClient?.sessionId === client.sessionId) {
            this.activeClient = null;
          }
          break;
        }
        case 'error': {
          this.onEvent({ kind: 'error', sessionId: client.sessionId, data: env.payload });
          break;
        }
        default: {
          this.rejectBadMessage(client, `Unexpected message type from phone: ${env.type}`);
        }
      }
    });

    ws.on('close', (_code, reasonBuf) => {
      if (this.activeClient?.sessionId === client.sessionId) {
        this.activeClient = null;
        this.onEvent({
          kind: 'peer_disconnected',
          sessionId: client.sessionId,
          reason: reasonBuf.toString('utf8') || 'Connection closed',
        });
      }
    });

    ws.on('error', () => {
      if (this.activeClient?.sessionId === client.sessionId) {
        this.activeClient = null;
        this.onEvent({
          kind: 'peer_disconnected',
          sessionId: client.sessionId,
          reason: 'Socket error',
        });
      }
    });
  }

  private rejectBadMessage(client: ActiveClient, reason: string): void {
    this.sendSigned(client.ws, 'error', {
      code: 'AUTH_FAILED',
      message: reason,
    });
    client.ws.close(1008, reason);
    if (this.activeClient?.sessionId === client.sessionId) {
      this.activeClient = null;
    }
  }

  private sendSigned<T extends MessageType>(ws: WebSocket, type: T, payload: PayloadByType[T]): void {
    if (ws.readyState !== ws.OPEN) return;
    const envelope = signMessage(type, payload, this.pairingKey);
    ws.send(JSON.stringify(envelope));
  }
}
