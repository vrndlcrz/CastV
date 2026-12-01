package app.castv.mobile

import android.app.Application
import android.media.projection.MediaProjection
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeHost
import com.facebook.react.ReactPackage
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.load
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.facebook.react.defaults.DefaultReactNativeHost
import com.facebook.soloader.SoLoader
import com.oney.WebRTCModule.WebRTCModuleOptions
import org.webrtc.audio.JavaAudioDeviceModule

class MainApplication : Application(), ReactApplication {

    override val reactNativeHost: ReactNativeHost =
        object : DefaultReactNativeHost(this) {
            override fun getPackages(): List<ReactPackage> =
                PackageList(this).packages.apply {
                    add(CastVCapturePackage())
                }

            override fun getJSMainModuleName(): String = "index"

            override fun getUseDeveloperSupport(): Boolean = BuildConfig.DEBUG

            override val isNewArchEnabled: Boolean = BuildConfig.IS_NEW_ARCHITECTURE_ENABLED
            override val isHermesEnabled: Boolean = BuildConfig.IS_HERMES_ENABLED
        }

    override val reactHost: ReactHost
        get() = getDefaultReactHost(applicationContext, reactNativeHost)

    override fun onCreate() {
        super.onCreate()
        SoLoader.init(this, false)
        if (BuildConfig.IS_NEW_ARCHITECTURE_ENABLED) {
            load()
        }

        // Configure WebRTC before WebRTCModule initializes:
        // 1) Foreground MediaProjection service required on Android 14+
        // 2) Capture 48 kHz stereo PCM with hardware AEC and NS disabled
        // 3) Forward the single active MediaProjection to CastVPlaybackAudioHolder
        val options = WebRTCModuleOptions.getInstance()
        options.enableMediaProjectionService = true
        options.mediaProjectionListener = object : WebRTCModuleOptions.MediaProjectionListener {
            override fun onMediaProjectionStarted(projection: MediaProjection?) {
                CastVPlaybackAudioHolder.setMediaProjection(projection)
            }

            override fun onMediaProjectionStopped() {
                CastVPlaybackAudioHolder.setMediaProjection(null)
            }
        }
        options.audioDeviceModule = JavaAudioDeviceModule.builder(this)
            .setSampleRate(48000)
            .setUseStereoInput(true)
            .setUseHardwareAcousticEchoCanceler(false)
            .setUseHardwareNoiseSuppressor(false)
            .setSamplesReadyCallback(CastVPlaybackAudioHolder.samplesReadyCallback)
            .createAudioDeviceModule()
    }
}
