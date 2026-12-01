# CastV

Open-source, local-network mobile screen and game audio casting from Android/iOS to an installed PC app (Windows & macOS).

- **No watermark, no account, no cloud server, no browser receiver.**
- **Authenticated LAN pairing:** QR (`castv://pair?ip=...&port=47800&key=...`) or manual entry, HMAC-SHA256 + nonce replay protection on every message, explicit **Allow / Deny** prompt on PC.
- **Tuned WebRTC media:** Hardware H.264 (Level 4.2 for 1080p60), `degradationPreference: 'maintain-framerate'`, Opus 48 kHz stereo 128 kbps with AEC/NS/AGC disabled, `jitterBufferTarget = 0` where supported.
- **Quality presets:**
  - `Battery`: 720p · 30 FPS · 4–6 Mbps
  - `Smooth`: 720p · 60 FPS · 6–10 Mbps
  - `Default`: 1080p · 60 FPS · 12–20 Mbps

## Repository Layout

- `shared/` — Canonical signaling protocol, HMAC-SHA256 + nonce replay guard, presets, even-dimension scaling, dark theme tokens.
- `desktop/` — Electron + React + TypeScript + Vite receiver, embedded `ws` signaling server on port `47800`, Windows NSIS & macOS DMG `electron-builder` config.
- `mobile/` — React Native + TypeScript app, Kotlin Android capture/capabilities/thermal modules, `react-native-webrtc` patch, iOS ReplayKit Broadcast Upload Extension (`SampleHandler.swift`).

## Build & Run Commands

### 1. Shared Package
```bash
cd shared
npm install
npm test
npm run build
```

### 2. Desktop Receiver (Windows / macOS)
```bash
cd desktop
npm install
npm run typecheck
npm test
npm run build
```
Run in development:
```bash
cd desktop
npm run dev
# In a second terminal once Vite is up on 127.0.0.1:5173:
npm run dev:electron
```
Build Windows NSIS installer or macOS DMG:
```bash
cd desktop
npm run package:win   # Windows
npm run package:mac   # macOS (requires Xcode CLI tools; set APPLE_ID / APPLE_APP_SPECIFIC_PASSWORD / APPLE_TEAM_ID for notarization)
```

### 3. Mobile App (Android / iOS)
```bash
cd mobile
npm install           # Applies patches/react-native-webrtc+155.0.1.patch via patch-package
npm run typecheck
npm test
```
- **Android game audio hook:** See [mobile/android/AUDIO_CAPTURE_PATCH.md](mobile/android/AUDIO_CAPTURE_PATCH.md) for the `WebRtcAudioRecord.initRecording()` hook connecting `AudioPlaybackCaptureConfiguration` (`USAGE_GAME`, `USAGE_MEDIA`, `USAGE_UNKNOWN`) without opening the microphone.
- **Android run:** `cd mobile && npm run android`
- **iOS setup:** See [mobile/ios/XCODE_SETUP.md](mobile/ios/XCODE_SETUP.md).
