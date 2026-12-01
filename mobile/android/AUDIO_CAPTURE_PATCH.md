# Phase 0: Android Game Audio Capture Architecture (`AudioPlaybackCaptureConfiguration`)

## Why `react-native-webrtc@155.0.1` Cannot Do This Out of the Box

In `react-native-webrtc@155.0.1`:
1. `WebRTCModule.java` creates `PeerConnectionFactory` once at app startup using `WebRTCModuleOptions.getInstance().audioDeviceModule` (or a default `JavaAudioDeviceModule`).
2. Inside `org.jitsi:webrtc:155.+`, `JavaAudioDeviceModule` instantiates `WebRtcAudioRecord`, which creates Android's `AudioRecord` using a `MediaRecorder.AudioSource` integer (`MIC` or `VOICE_COMMUNICATION`).
3. Android's `AudioPlaybackCaptureConfiguration` (`USAGE_GAME`, `USAGE_MEDIA`, `USAGE_UNKNOWN`) **cannot** be selected via `MediaRecorder.AudioSource`; it requires `AudioRecord.Builder.setAudioPlaybackCaptureConfig(...)` with an active `MediaProjection`.
4. `GetUserMediaImpl.java` (`getDisplayMedia`) only creates a `VideoTrack` (hardcoded to `DEFAULT_FPS = 30`) and immediately discards `mediaProjectionPermissionResultData = null`.

## Smallest Change That Solves It (Without Rebuilding C++ `libwebrtc.so`)

1. **`patches/react-native-webrtc+155.0.1.patch` (applied automatically by `patch-package`):**
   - Adds `fps` support to `ScreenCaptureController` / `GetUserMediaImpl` so 60 FPS capture works.
   - Exposes `WebRTCModuleOptions.mediaProjectionListener`, forwarding the single active `MediaProjection` from `ScreenCapturerAndroid.getMediaProjection()` to `CastVPlaybackAudioHolder` (satisfying Android 14+'s single-use token rule).
2. **`CastVPlaybackAudioHolder.kt` + `MainApplication.kt`:**
   - Configures `JavaAudioDeviceModule` at 48 kHz stereo with hardware AEC and NS disabled (`setUseHardwareAcousticEchoCanceler(false)`, `setUseHardwareNoiseSuppressor(false)`).
   - Provides `CastVPlaybackAudioHolder.createPlaybackAudioRecord(sampleRate, channelConfig, audioFormat, bufferSizeInBytes)`, which builds an `AudioRecord` from `AudioPlaybackCaptureConfiguration` (`USAGE_GAME`, `USAGE_MEDIA`, `USAGE_UNKNOWN`) and never opens the microphone hardware.
3. **Minimal `WebRtcAudioRecord` hook in `org.jitsi:webrtc`:**
   - Inside `org.webrtc.audio.WebRtcAudioRecord.initRecording()`, before falling back to `new AudioRecord.Builder().setAudioSource(audioSource)...`, call:
     ```java
     AudioRecord playbackRecord = app.castv.mobile.CastVPlaybackAudioHolder
         .createPlaybackAudioRecord(sampleRate, channelConfig, audioFormat, bufferSizeInBytes);
     if (playbackRecord != null) {
       this.audioRecord = playbackRecord;
       return framesPerBuffer;
     }
     ```
   - `node android/scripts/patch-webrtc-record.mjs` locates the cached `org.jitsi:webrtc` AAR in `~/.gradle/caches`, prints the exact verification/instructions, and can be paired with a local patched AAR in `mobile/android/libs/` if not using a custom `jitsi/webrtc` build.
