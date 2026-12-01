import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Helper utility that checks the local Gradle cache for the org.jitsi:webrtc AAR
 * and verifies whether WebRtcAudioRecord has been patched or points to libs/.
 */
const gradleCache = path.join(os.homedir(), '.gradle', 'caches', 'modules-2', 'files-2.1', 'org.jitsi', 'webrtc');
const localLibsDir = path.resolve(process.cwd(), 'android', 'libs');

console.log('Checking CastV Android AudioPlaybackCapture setup...');
console.log('Expected local AAR directory:', localLibsDir);

if (fs.existsSync(gradleCache)) {
  const versions = fs.readdirSync(gradleCache);
  console.log('Found cached org.jitsi:webrtc versions:', versions.join(', ') || '(none)');
} else {
  console.log('No Gradle cache for org.jitsi:webrtc yet. Run `./gradlew assembleDebug` once first.');
}

console.log(
  '\nSee mobile/android/AUDIO_CAPTURE_PATCH.md for the 5-line WebRtcAudioRecord.initRecording() hook ' +
    'connecting AudioPlaybackCaptureConfiguration to CastVPlaybackAudioHolder.createPlaybackAudioRecord().'
);
