import type {
  AnswerPayload,
  ByePayload,
  ErrorPayload,
  HelloPayload,
  IcePayload,
  OfferPayload,
} from '@castv/shared';

export interface NetworkInterfaceOption {
  name: string;
  ip: string;
}

export interface PairingInfo {
  selectedIp: string;
  interfaces: NetworkInterfaceOption[];
  port: number;
  key: string;
  uri: string;
  qrDataUrl: string;
  pcName: string;
}

export interface PendingApproval {
  sessionId: string;
  hello: HelloPayload;
  remoteIp: string;
}

export type SignalingToRendererEvent =
  | { kind: 'approval_requested'; data: PendingApproval }
  | { kind: 'offer'; sessionId: string; data: OfferPayload }
  | { kind: 'ice'; sessionId: string; data: IcePayload }
  | { kind: 'bye'; sessionId: string; data: ByePayload }
  | { kind: 'error'; sessionId: string; data: ErrorPayload }
  | { kind: 'peer_disconnected'; sessionId: string; reason: string };

export interface CastVDesktopApi {
  getPairingInfo: () => Promise<PairingInfo>;
  selectIp: (ip: string) => Promise<PairingInfo>;
  rotateKey: () => Promise<PairingInfo>;
  approveSession: (sessionId: string) => Promise<void>;
  rejectSession: (sessionId: string, reason?: string) => Promise<void>;
  sendAnswer: (sessionId: string, answer: AnswerPayload) => Promise<void>;
  sendIce: (sessionId: string, ice: IcePayload) => Promise<void>;
  sendBye: (sessionId: string, reason?: string) => Promise<void>;
  setDisplaySleepPrevented: (prevent: boolean) => Promise<void>;
  setFullscreen: (fullscreen: boolean) => Promise<boolean>;
  isFullscreen: () => Promise<boolean>;
  getPlatform: () => string;
  onSignalingEvent: (listener: (event: SignalingToRendererEvent) => void) => () => void;
  onFullscreenChanged: (listener: (fullscreen: boolean) => void) => () => void;
}
