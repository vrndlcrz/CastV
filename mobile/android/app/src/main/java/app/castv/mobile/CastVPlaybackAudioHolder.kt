package app.castv.mobile

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioPlaybackCaptureConfiguration
import android.media.AudioRecord
import android.media.projection.MediaProjection
import android.os.Build
import org.webrtc.audio.JavaAudioDeviceModule
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs

/**
 * Holds the active per-session MediaProjection so the patched WebRtcAudioRecord
 * builds an AudioPlaybackCaptureConfiguration AudioRecord (GAME, MEDIA, UNKNOWN)
 * without opening the device microphone, and tracks silence frames for Phase 2.
 */
object CastVPlaybackAudioHolder {
    @Volatile
    private var activeProjection: MediaProjection? = null

    @Volatile
    var playbackAudioEnabled: Boolean = true

    @Volatile
    private var silenceListener: ((Boolean) -> Unit)? = null

    private var consecutiveSilentFrames = 0
    private var currentlySilent = false

    // ~2 seconds at 10 ms WebRTC audio frame cadence
    private const val SILENT_FRAMES_THRESHOLD = 200

    fun setSilenceListener(listener: ((Boolean) -> Unit)?) {
        silenceListener = listener
    }

    @JvmStatic
    fun setMediaProjection(projection: MediaProjection?) {
        activeProjection = projection
        consecutiveSilentFrames = 0
        updateSilenceState(false)
    }

    @JvmStatic
    fun getMediaProjection(): MediaProjection? = activeProjection

    /**
     * Called by the patched WebRtcAudioRecord.initRecording() hook inside org.jitsi:webrtc.
     * Never falls back to microphone hardware when playback capture is requested.
     */
    @JvmStatic
    fun createPlaybackAudioRecord(
        sampleRate: Int,
        channelConfig: Int,
        audioFormat: Int,
        bufferSizeInBytes: Int
    ): AudioRecord? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            return null
        }
        val projection = activeProjection ?: return null

        val captureConfig = AudioPlaybackCaptureConfiguration.Builder(projection)
            .addMatchingUsage(AudioAttributes.USAGE_GAME)
            .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
            .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
            .build()

        val format = AudioFormat.Builder()
            .setEncoding(audioFormat)
            .setSampleRate(sampleRate)
            .setChannelMask(channelConfig)
            .build()

        return AudioRecord.Builder()
            .setAudioPlaybackCaptureConfig(captureConfig)
            .setAudioFormat(format)
            .setBufferSizeInBytes(bufferSizeInBytes)
            .build()
    }

    val samplesReadyCallback = JavaAudioDeviceModule.SamplesReadyCallback { samples ->
        if (!playbackAudioEnabled) {
            consecutiveSilentFrames = 0
            updateSilenceState(false)
            return@SamplesReadyCallback
        }

        val data = samples.data
        if (data == null || data.size < 2) return@SamplesReadyCallback

        // Zero-out buffer cleanly when muted or inspect peak for silence detection
        val shortBuf = ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
        var peak = 0
        while (shortBuf.hasRemaining()) {
            val s = abs(shortBuf.get().toInt())
            if (s > peak) {
                peak = s
                if (peak > 4) break
            }
        }

        if (peak <= 4) {
            consecutiveSilentFrames++
            if (consecutiveSilentFrames >= SILENT_FRAMES_THRESHOLD) {
                updateSilenceState(true)
            }
        } else {
            consecutiveSilentFrames = 0
            updateSilenceState(false)
        }
    }

    private fun updateSilenceState(silent: Boolean) {
        if (currentlySilent != silent) {
            currentlySilent = silent
            silenceListener?.invoke(silent)
        }
    }
}
