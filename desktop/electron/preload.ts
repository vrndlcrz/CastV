import { contextBridge, ipcRenderer } from 'electron';
import type { AnswerPayload, IcePayload } from '@castv/shared';
import type { CastVDesktopApi, SignalingToRendererEvent } from './types.js';

const api: CastVDesktopApi = {
  getPairingInfo: () => ipcRenderer.invoke('castv:get-pairing-info'),
  selectIp: (ip: string) => ipcRenderer.invoke('castv:select-ip', ip),
  rotateKey: () => ipcRenderer.invoke('castv:rotate-key'),
  approveSession: (sessionId: string) => ipcRenderer.invoke('castv:approve-session', sessionId),
  rejectSession: (sessionId: string, reason?: string) =>
    ipcRenderer.invoke('castv:reject-session', sessionId, reason),
  sendAnswer: (sessionId: string, answer: AnswerPayload) =>
    ipcRenderer.invoke('castv:send-answer', sessionId, answer),
  sendIce: (sessionId: string, ice: IcePayload) =>
    ipcRenderer.invoke('castv:send-ice', sessionId, ice),
  sendBye: (sessionId: string, reason?: string) =>
    ipcRenderer.invoke('castv:send-bye', sessionId, reason),
  setDisplaySleepPrevented: (prevent: boolean) =>
    ipcRenderer.invoke('castv:set-sleep-prevented', prevent),
  setFullscreen: (fullscreen: boolean) => ipcRenderer.invoke('castv:set-fullscreen', fullscreen),
  isFullscreen: () => ipcRenderer.invoke('castv:is-fullscreen'),
  getPlatform: () => process.platform,
  onSignalingEvent: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: SignalingToRendererEvent) => {
      listener(payload);
    };
    ipcRenderer.on('castv:signaling-event', handler);
    return () => ipcRenderer.removeListener('castv:signaling-event', handler);
  },
  onFullscreenChanged: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, fullscreen: boolean) => {
      listener(fullscreen);
    };
    ipcRenderer.on('castv:fullscreen-changed', handler);
    return () => ipcRenderer.removeListener('castv:fullscreen-changed', handler);
  },
};

contextBridge.exposeInMainWorld('castv', api);
