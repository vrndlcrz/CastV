import {
  NonceReplayGuard,
  parseAndVerifyMessage,
  signMessage,
  type AnySignedEnvelope,
  type MessageType,
  type PairingParams,
  type PayloadByType,
} from '@castv/shared';

export interface SignalingHandlers {
  onOpen: () => void;
  onMessage: (envelope: AnySignedEnvelope) => void;
  onError: (message: string) => void;
  onClose: (reason: string) => void;
}

export class SignalingClient {
  private ws: WebSocket | null = null;
  private readonly replayGuard = new NonceReplayGuard();

  constructor(
    private readonly pairing: PairingParams,
    private readonly handlers: SignalingHandlers
  ) {}

  connect(): void {
    const url = `ws://${this.pairing.ip}:${this.pairing.port}`;
    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      this.handlers.onOpen();
    };

    socket.onmessage = (event) => {
      if (typeof event.data !== 'string') {
        this.handlers.onError('Unexpected binary signaling frame from PC');
        socket.close();
        return;
      }

      const verified = parseAndVerifyMessage(event.data, this.pairing.key, this.replayGuard);
      if (!verified.ok) {
        this.handlers.onError(verified.reason);
        socket.close();
        return;
      }

      this.handlers.onMessage(verified.envelope);
    };

    socket.onerror = () => {
      this.handlers.onError('Could not connect to PC. Check Wi-Fi and port 47800.');
    };

    socket.onclose = (event) => {
      this.handlers.onClose(event.reason || 'Disconnected');
    };
  }

  send<T extends MessageType>(type: T, payload: PayloadByType[T]): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const signed = signMessage(type, payload, this.pairing.key);
    this.ws.send(JSON.stringify(signed));
  }

  close(reason = 'Client closed'): void {
    if (!this.ws) return;
    try {
      if (this.ws.readyState === WebSocket.OPEN) {
        this.send('bye', { reason });
      }
      this.ws.close(1000, reason);
    } catch {
      // Ignore close error
    }
    this.ws = null;
  }
}
