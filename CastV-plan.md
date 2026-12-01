# CastV: Project Plan

Date: 2026-12-01

## 1. Product
An Android and iOS app that casts the phone screen and game audio to an installed PC application over the same network. No watermark, no account, no cloud server, high FPS and quality.

## 2. Scope

| Release | Includes |
|---|---|
| **v1.0** | Android app, Windows app, QR and manual pairing, game audio, up to 1080p60 |
| v1.1 | iOS app |
| v1.2 | macOS app, mDNS discovery, 90/120 FPS, 1440p |
| v2.0 | Split screen with 2+ phones |
| v3.0 | Internet casting (hosted signaling and TURN) |

Not in v1: accounts, payments, recording, overlays, AI features, TV apps.

## 3. Brand and design

A dark, red-and-black streaming look. Use your own logo, icons and fonts, not Netflix's.

| Token | Hex | Use |
|---|---|---|
| `bg` | `#0B0B0B` | App background |
| `surface` | `#181818` | Cards, sheets |
| `surfaceHover` | `#242424` | Hover, pressed cards |
| `border` | `#2E2E2E` | Dividers |
| `primary` | `#E11D2E` | Main buttons (white text) |
| `primaryPressed` | `#B20F1F` | Pressed buttons |
| `accentText` | `#FF4D5A` | Red text and links on dark |
| `text` | `#FFFFFF` | Main text |
| `textMuted` | `#B3B3B3` | Secondary text |
| `success` | `#2ECC71` | Connected |
| `warning` | `#F5A623` | Weak connection |

- Font: Inter (open licence)
- Corners: 8 px buttons and cards; spacing on a 4 px grid
- Logo idea: white "Cast" with a red "V"
- Video area stays pure `#000000` with nothing drawn over it
- Show status with an icon or label as well as colour

## 4. Architecture
- **Mobile:** React Native + TypeScript development build; Kotlin and Swift for capture
- **Desktop:** Electron + React + Vite; signaling server inside the app
- **Media:** WebRTC, H.264 hardware encoding, Opus audio
- **Pairing:** QR with a random key; HMAC on every signaling message; Allow/Deny on PC

```
Phone app ──(WebSocket: SDP, ICE)──> PC app
Phone app ══(WebRTC: video, audio)══> PC app
```

## 5. Phases

| Phase | Tasks | Exit test | Estimate* |
|---|---|---|---|
| 0. Audio prototype | Feed Android playback capture into WebRTC | Game sound plays on PC | 1–2 wk |
| 1. Core link | PC shell, signaling, Android video | Phone screen in PC window | 1–2 wk |
| 2. Audio | Integrate prototype | Synced for 10 min | 1 wk |
| 3. Quality | Presets, stats, adaptation | 1080p60 holds for 10 min | 2 wk |
| 4. Product | CastV theme, QR, approval, reconnect, installer | New user casts without help | 1–2 wk |
| 5. iOS | Broadcast extension | 30 min without crash | 3–4 wk |
| 6. macOS | Build, sign, notarize | DMG installs cleanly | 1 wk |

\*Rough guesses for one developer. v1.0 (phases 0–4): 6–9 weeks.

## 6. Risks

| Risk | Response |
|---|---|
| WebRTC records the mic, not game audio | Phase 0 first. If it fails, evaluate a custom native WebRTC module |
| iOS extension 50 MB memory limit | Hardware encoding, early downscale, no frame queue |
| Heat lowers FPS | Step down bitrate, resolution, then FPS |
| Windows firewall or guest Wi-Fi blocks connection | Clear in-app help |
| Apps block capture | Tell the user why the screen or sound is empty |
| Name conflict | See below |

**Check the name before publishing.** Apps called ["Cast TV"](https://apps.apple.com/us/app/cast-tv-stream-to-tv/id6751226012) already exist, and `castv` is also the name of a Node library for the Chromecast protocol. Search the app stores, domains and trademarks first.

## 7. Targets for v1.0
- Latency under 80 ms on 5 GHz Wi-Fi
- Steady 1080p60 on capable phones
- 30 minutes with no disconnect
- Picture within 3 s of approval
- No watermark

## 8. Ground rules
All code, design and assets are original. No decompiling or reusing anything from GCast. The stores' policies and open-source licences apply.
