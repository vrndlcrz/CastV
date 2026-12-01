# CastV iOS & ReplayKit Broadcast Upload Extension Setup

## 1. Install Pods (macOS only)
```bash
cd mobile
npm install
cd ios
pod install
```

## 2. Xcode Target Setup
1. Open `mobile/ios/CastV.xcworkspace` in Xcode.
2. Select the **CastV** app target:
   - Set **Bundle Identifier** to `app.castv.mobile` (or your team domain).
   - Under **Signing & Capabilities**, add **App Groups** and enable `group.app.castv.mobile`.
   - Verify `Info.plist` contains `RTCAppGroupIdentifier = group.app.castv.mobile`.
3. Add a new target: **File → New → Target → Broadcast Upload Extension**:
   - Product Name: `CastVBroadcastExtension`
   - Bundle Identifier: `app.castv.mobile.BroadcastExtension`
   - Language: **Swift**
   - Uncheck *Include UI Extension*.
4. Replace the generated `SampleHandler.swift`, `Info.plist`, and entitlements with the files in `mobile/ios/CastVBroadcastExtension/`.
5. On `CastVBroadcastExtension` **Signing & Capabilities**:
   - Add **App Groups** and enable the exact same `group.app.castv.mobile`.
   - Ensure both targets use the same Development Team.

## 3. Memory & Audio Notes
- `SampleHandler.swift` enforces a zero-frame-queue policy (drops frames when the socket write is busy) and downscales above 1080p short-side before encoding so the extension stays under Apple's 50 MB process cap.
- `react-native-webrtc@155.0.1`'s `ScreenCapturer.m` reads video frames from `rtc_SSFD` in the App Group container, **not** `.audioApp` PCM buffers. Forwarding iOS `.audioApp` requires either a second App Group PCM socket paired with a custom `RTCAudioDevice` on the main app or running native WebRTC directly inside the extension.
