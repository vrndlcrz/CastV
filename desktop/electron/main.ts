import os from 'node:os';
import path from 'node:path';
import { BrowserWindow, app, ipcMain, powerSaveBlocker, session } from 'electron';
import QRCode from 'qrcode';
import { DEFAULT_PORT, buildPairingUri, type AnswerPayload, type IcePayload } from '@castv/shared';
import { getLanInterfaces } from './networkInfo.js';
import { CastVSignalingServer } from './signalingServer.js';
import type { PairingInfo, SignalingToRendererEvent } from './types.js';
import { loadWindowBounds, saveWindowBounds } from './windowState.js';

const isDev = !app.isPackaged;
const DEV_SERVER_URL = 'http://127.0.0.1:5173';

let mainWindow: BrowserWindow | null = null;
let selectedIp: string | null = null;
let powerSaveId: number | null = null;

const signalingServer = new CastVSignalingServer((event: SignalingToRendererEvent) => {
  mainWindow?.webContents.send('castv:signaling-event', event);
}, DEFAULT_PORT);

async function buildPairingInfo(): Promise<PairingInfo> {
  const interfaces = getLanInterfaces();
  const validIps = new Set(interfaces.map((i) => i.ip));
  if (!selectedIp || !validIps.has(selectedIp)) {
    selectedIp = interfaces[0].ip;
  }

  const port = signalingServer.getPort();
  const key = signalingServer.getPairingKey();
  const uri = buildPairingUri({ ip: selectedIp, port, key });
  const qrDataUrl = await QRCode.toDataURL(uri, {
    width: 240,
    margin: 2,
    color: {
      dark: '#FFFFFF',
      light: '#181818',
    },
  });

  return {
    selectedIp,
    interfaces,
    port,
    key,
    uri,
    qrDataUrl,
    pcName: os.hostname(),
  };
}

function setSleepPrevented(prevent: boolean): void {
  if (prevent && powerSaveId === null) {
    powerSaveId = powerSaveBlocker.start('prevent-display-sleep');
  } else if (!prevent && powerSaveId !== null) {
    if (powerSaveBlocker.isStarted(powerSaveId)) {
      powerSaveBlocker.stop(powerSaveId);
    }
    powerSaveId = null;
  }
}

function setupSecurityPolicy(): void {
  const csp = isDev
    ? "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; media-src 'self' mediastream: blob:; connect-src 'self' ws://127.0.0.1:5173 http://127.0.0.1:5173; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
    : "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; media-src 'self' mediastream: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [csp],
      },
    });
  });

  // Deny external permission prompts by default
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
}

function createWindow(): void {
  const userDataDir = app.getPath('userData');
  const bounds = loadWindowBounds(userDataDir);

  mainWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: 720,
    minHeight: 480,
    backgroundColor: '#0B0B0B',
    title: 'CastV',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  if (bounds.isMaximized) {
    mainWindow.maximize();
  }

  // Block navigation outside local app files
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = isDev ? url.startsWith(DEV_SERVER_URL) : url.startsWith('file://');
    if (!allowed) {
      event.preventDefault();
    }
  });

  const persistBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const isMaximized = mainWindow.isMaximized();
    const normal = mainWindow.getNormalBounds();
    saveWindowBounds(userDataDir, {
      x: normal.x,
      y: normal.y,
      width: normal.width,
      height: normal.height,
      isMaximized,
    });
  };

  mainWindow.on('resized', persistBounds);
  mainWindow.on('moved', persistBounds);
  mainWindow.on('close', persistBounds);

  mainWindow.on('enter-full-screen', () => {
    mainWindow?.webContents.send('castv:fullscreen-changed', true);
  });
  mainWindow.on('leave-full-screen', () => {
    mainWindow?.webContents.send('castv:fullscreen-changed', false);
  });

  if (isDev) {
    void mainWindow.loadURL(DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('castv:get-pairing-info', () => buildPairingInfo());

  ipcMain.handle('castv:select-ip', (_e, ip: string) => {
    if (typeof ip === 'string' && ip.length <= 64) {
      selectedIp = ip;
    }
    return buildPairingInfo();
  });

  ipcMain.handle('castv:rotate-key', () => {
    signalingServer.rotatePairingKey();
    return buildPairingInfo();
  });

  ipcMain.handle('castv:approve-session', (_e, sessionId: string) => {
    if (typeof sessionId === 'string') {
      signalingServer.approveSession(sessionId);
    }
  });

  ipcMain.handle('castv:reject-session', (_e, sessionId: string, reason?: string) => {
    if (typeof sessionId === 'string') {
      signalingServer.rejectSession(sessionId, typeof reason === 'string' ? reason : undefined);
    }
  });

  ipcMain.handle('castv:send-answer', (_e, sessionId: string, answer: AnswerPayload) => {
    if (typeof sessionId === 'string' && answer && typeof answer.sdp === 'string') {
      signalingServer.sendAnswer(sessionId, answer);
    }
  });

  ipcMain.handle('castv:send-ice', (_e, sessionId: string, ice: IcePayload) => {
    if (typeof sessionId === 'string' && ice && typeof ice.candidate === 'string') {
      signalingServer.sendIce(sessionId, ice);
    }
  });

  ipcMain.handle('castv:send-bye', (_e, sessionId: string, reason?: string) => {
    if (typeof sessionId === 'string') {
      signalingServer.sendBye(sessionId, typeof reason === 'string' ? reason : undefined);
    }
  });

  ipcMain.handle('castv:set-sleep-prevented', (_e, prevent: boolean) => {
    setSleepPrevented(Boolean(prevent));
  });

  ipcMain.handle('castv:set-fullscreen', (_e, fullscreen: boolean) => {
    if (!mainWindow) return false;
    mainWindow.setFullScreen(Boolean(fullscreen));
    return mainWindow.isFullScreen();
  });

  ipcMain.handle('castv:is-fullscreen', () => {
    return mainWindow ? mainWindow.isFullScreen() : false;
  });
}

app.whenReady().then(async () => {
  setupSecurityPolicy();
  registerIpcHandlers();
  await signalingServer.start();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  setSleepPrevented(false);
  void signalingServer.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
