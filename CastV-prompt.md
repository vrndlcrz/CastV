# CastV: Build Prompts

**How to use:** give your coding assistant the Master Prompt first, then one phase prompt at a time. Move on only after the phase passes its test on a real device. In a new session, paste the Master Prompt again and share the current code.

---

## Master Prompt

```
You are a senior developer on React Native, Android (Kotlin), iOS (Swift), Electron and WebRTC.

PROJECT: CastV
An Android/iOS app that casts the phone screen and game audio to an installed PC app
over the same local network. No browser receiver, no watermark, no account, no cloud server.

STACK
- mobile/: React Native + TypeScript (development build, not Expo Go), react-native-webrtc
  or a maintained fork, native Kotlin and Swift modules for capture
- desktop/: Electron + React + TypeScript + Vite, electron-builder, `ws` server in main process
- shared/: message types, presets, theme tokens

PAIRING
- PC listens on port 47800 and shows QR:
  castv://pair?ip=<ip>&port=<port>&key=<random 128-bit>
- Messages: hello, approved, rejected, offer, answer, ice, bye, error
- Every phone/PC message carries a nonce and HMAC-SHA256 using the QR key;
  reject bad or replayed messages
- PC user must press Allow before media starts
- Manual entry of IP, port and key as a fallback

PRESETS (resolution, fps, start/max Mbps)
- Battery 720p30 4/6
- Smooth 720p60 6/10
- Default 1080p60 12/20
Keep aspect ratio, even dimensions. H.264 hardware encoding, negotiated level high enough
for the preset (4.2 for 1080p60). degradationPreference = maintain-framerate.

THEME (dark only)
bg #0B0B0B, surface #181818, surfaceHover #242424, border #2E2E2E,
primary #E11D2E, primaryPressed #B20F1F, accentText #FF4D5A,
text #FFFFFF, textMuted #B3B3B3, success #2ECC71, warning #F5A623
Font Inter, radius 8, 4px grid. Original logo and icons: white "Cast", red "V".
Video area is #000000 with no overlay or watermark.

SECURITY
Electron: contextIsolation true, nodeIntegration false, sandboxed renderer, strict CSP,
local files only. Validate all incoming messages and limit their size.

RULES
- Deliver complete files with their full paths. No partial patches, no "rest unchanged".
- Include package.json, Gradle, manifest and config files, plus exact run commands.
- Pin dependency versions and check that each library is still maintained.
- If an API or library cannot do something, say so before writing code around it.
- Say what you have and have not tested.
- Original code only. Do not copy any existing product's code or branding.
```

---

## Phase 0: Audio prototype
```
Build the smallest Android + desktop prototype that sends another app's audio
(AudioPlaybackCaptureConfiguration: GAME, MEDIA, UNKNOWN) over WebRTC to the PC.
The microphone must not be used as the source. Opus 48 kHz stereo 128 kbps,
echo cancellation, noise suppression and auto gain off.
First explain how your chosen library accepts custom PCM. If it cannot, propose
the smallest change that will.
TEST: sound from a game plays on the PC while the room is silent to the mic.
```

## Phase 1: Core link
```
Build the Electron app with its embedded signaling server and the React Native
Android app. Phone connects by manual IP, port and key, PC approves, and the phone
screen appears in the PC window at 1080p60 settings.
Android: foreground service type mediaProjection, new consent every session,
handle rotation and MediaProjection onStop.
TEST: phone screen visible on PC; stop and restart works three times in a row.
```

## Phase 2: Audio integration
```
Merge the Phase 0 audio into the app. Add a mute control on PC and an audio toggle
on the phone. Show a message when only silence is captured.
TEST: audio and video stay in sync for 10 minutes.
```

## Phase 3: Quality
```
Add the three presets, a stats panel on PC (FPS, bitrate, RTT, loss, decoder,
resolution; off by default), encoder capability checks, and thermal and network
adaptation: lower bitrate, then resolution, then FPS; recover after 30 s stable.
Set jitterBufferTarget to 0 where supported.
TEST: 1080p60 holds for 10 minutes on a capable phone; report measured values.
```

## Phase 4: Product polish
```
Apply the CastV theme. Phone screens: Home, Scanner, Ready, Casting.
PC screens: Waiting (QR), Approve, Player, Reconnecting.
Add QR pairing, ICE restart, fullscreen, remember window position,
prevent display sleep, firewall and Wi-Fi help, Windows installer.
TEST: a first-time user pairs and casts without instructions.
```

## Phase 5: iOS
```
Add a ReplayKit Broadcast Upload Extension in Swift with an App Group.
Stay under the 50 MB extension memory limit: hardware H.264, early downscale,
no frame queue. Include app audio if the library supports it; otherwise say so.
Give Xcode setup steps.
TEST: 30 minutes of casting on a real iPhone without the extension being killed.
```

## Phase 6: macOS
```
Package the desktop app for macOS: entitlements, local network permission,
signing, notarization, DMG.
TEST: installs and pairs on a clean Mac.
```

---

## Bug report prompt
```
CastV bug.
Phase: 
Phone model and OS: 
PC OS: 
Network: 
Steps: 
Expected: 
Actual: 
Logs: 
Find the cause first, explain it briefly, then give complete corrected files.
```
