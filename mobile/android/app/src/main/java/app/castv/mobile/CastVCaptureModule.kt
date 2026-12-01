package app.castv.mobile

import android.content.Intent
import android.content.IntentFilter
import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.media.MediaFormat
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.util.DisplayMetrics
import android.view.WindowManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule

class CastVCaptureModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "CastVCaptureModule"

    init {
        CastVPlaybackAudioHolder.setSilenceListener { isSilent ->
            if (reactContext.hasActiveReactInstance()) {
                val params = Arguments.createMap().apply {
                    putBoolean("isSilent", isSilent)
                }
                reactContext
                    .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit("CastVAudioSilence", params)
            }
        }
    }

    @ReactMethod
    fun setPlaybackAudioEnabled(enabled: Boolean, promise: Promise) {
        CastVPlaybackAudioHolder.playbackAudioEnabled = enabled
        promise.resolve(enabled)
    }

    @ReactMethod
    fun getDeviceInfo(promise: Promise) {
        val wm = reactContext.getSystemService(android.content.Context.WINDOW_SERVICE) as WindowManager
        val metrics = DisplayMetrics()
        @Suppress("DEPRECATION")
        wm.defaultDisplay?.getRealMetrics(metrics)

        val map = Arguments.createMap().apply {
            putString("deviceName", "${Build.MANUFACTURER} ${Build.MODEL}".trim())
            putString("osVersion", Build.VERSION.RELEASE ?: "Android")
            putInt("sdkInt", Build.VERSION.SDK_INT)
            putInt("screenWidth", metrics.widthPixels)
            putInt("screenHeight", metrics.heightPixels)
        }
        promise.resolve(map)
    }

    @ReactMethod
    fun getEncoderCapabilities(promise: Promise) {
        try {
            val codecList = MediaCodecList(MediaCodecList.REGULAR_CODECS)
            var h264Hardware = false
            var maxWidth = 1280
            var maxHeight = 720
            var maxFps = 30
            var supports1080p60 = false

            for (info in codecList.codecInfos) {
                if (!info.isEncoder) continue
                if (!info.supportedTypes.any { it.equals(MediaFormat.MIMETYPE_VIDEO_AVC, ignoreCase = true) }) {
                    continue
                }
                val isHw = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    !info.isSoftwareOnly
                } else {
                    !info.name.startsWith("OMX.google.", ignoreCase = true) &&
                        !info.name.startsWith("c2.android.", ignoreCase = true)
                }
                if (!isHw) continue

                val caps = info.getCapabilitiesForType(MediaFormat.MIMETYPE_VIDEO_AVC)
                val videoCaps = caps.videoCapabilities ?: continue
                h264Hardware = true
                maxWidth = maxOf(maxWidth, videoCaps.supportedWidths.upper)
                maxHeight = maxOf(maxHeight, videoCaps.supportedHeights.upper)

                val can1080p60 = videoCaps.areSizeAndRateSupported(1920, 1080, 60.0) ||
                    videoCaps.areSizeAndRateSupported(1080, 1920, 60.0)
                if (can1080p60) {
                    supports1080p60 = true
                    maxFps = 60
                } else if (videoCaps.areSizeAndRateSupported(1280, 720, 60.0)) {
                    maxFps = maxOf(maxFps, 60)
                }
            }

            val result = Arguments.createMap().apply {
                putBoolean("h264Hardware", h264Hardware)
                putInt("maxWidth", maxWidth)
                putInt("maxHeight", maxHeight)
                putInt("maxFps", maxFps)
                putBoolean("supports1080p60", supports1080p60)
            }
            promise.resolve(result)
        } catch (e: Exception) {
            promise.reject("CAPABILITY_ERR", e)
        }
    }

    @ReactMethod
    fun getThermalStatus(promise: Promise) {
        var thermalStatus = 0
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val pm = reactContext.getSystemService(android.content.Context.POWER_SERVICE) as? PowerManager
            if (pm != null) {
                thermalStatus = pm.currentThermalStatus
            }
        }

        val intent: Intent? = reactContext.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val tempTenthsC = intent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0
        val batteryTempC = tempTenthsC / 10.0

        val result = Arguments.createMap().apply {
            putInt("thermalStatus", thermalStatus)
            putDouble("batteryTempC", batteryTempC)
        }
        promise.resolve(result)
    }

    @ReactMethod
    fun addListener(_eventName: String) {
        // Required for RN NativeEventEmitter
    }

    @ReactMethod
    fun removeListeners(_count: Int) {
        // Required for RN NativeEventEmitter
    }
}
