import Foundation
import ReplayKit
import CoreImage
import VideoToolbox

private let appGroupId = "group.app.castv.mobile"
private let socketFileName = "rtc_SSFD"
private let maxShortSidePx: CGFloat = 1080

/**
 * CastV ReplayKit Broadcast Upload Extension.
 *
 * Memory budget (< 50 MB hard iOS extension limit):
 * - Zero frame queue: drops new frames immediately if the socket write/encode is busy.
 * - Early downscale to <= 1080p short side before JPEG/HTTP framing for react-native-webrtc's ScreenCapturer.m.
 * - Single shared CIContext with intermediate caching disabled + per-frame autoreleasepool.
 *
 * Audio note:
 * react-native-webrtc@155.0.1's ScreenCapturer.m only accepts video frames over `rtc_SSFD`
 * and does not consume `.audioApp` PCM buffers. See mobile/ios/XCODE_SETUP.md for routing app audio.
 */
final class SampleHandler: RPBroadcastSampleHandler {

    private var outputStream: OutputStream?
    private let sendQueue = DispatchQueue(label: "app.castv.broadcast.send", qos: .userInteractive)
    private let busyLock = NSLock()
    private var isProcessingFrame = false

    private lazy var ciContext: CIContext = {
        CIContext(options: [
            .cacheIntermediates: false,
            .useSoftwareRenderer: false,
        ])
    }()

    override func broadcastStarted(withSetupInfo setupInfo: [String: NSObject]?) {
        guard let containerURL = FileManager.default
            .containerURL(forSecurityApplicationGroupIdentifier: appGroupId) else {
            finishBroadcastWithError(NSError(
                domain: "app.castv.broadcast",
                code: 1,
                userInfo: [NSLocalizedDescriptionKey: "Missing App Group container \(appGroupId)"]
            ))
            return
        }

        let socketPath = containerURL.appendingPathComponent(socketFileName).path
        connectUnixSocket(atPath: socketPath)
    }

    override func broadcastPaused() {
        // Keep socket open; ReplayKit pauses sample delivery automatically
    }

    override func broadcastResumed() {
        // Sample delivery resumes automatically
    }

    override func broadcastFinished() {
        sendQueue.sync {
            outputStream?.close()
            outputStream = nil
        }
    }

    override func processSampleBuffer(_ sampleBuffer: CMSampleBuffer, with sampleBufferType: RPSampleBufferType) {
        switch sampleBufferType {
        case .video:
            handleVideoSample(sampleBuffer)
        case .audioApp:
            // Stock react-native-webrtc ScreenCapturer.m does not ingest .audioApp over rtc_SSFD.
            // Intentionally dropped here to avoid unbounded buffering under the 50 MB limit.
            break
        case .audioMic:
            // Never capture microphone audio in CastV.
            break
        @unknown default:
            break
        }
    }

    private func handleVideoSample(_ sampleBuffer: CMSampleBuffer) {
        busyLock.lock()
        if isProcessingFrame {
            busyLock.unlock()
            return // Zero frame queue: drop frame if previous frame is still encoding/sending
        }
        isProcessingFrame = true
        busyLock.unlock()

        guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else {
            releaseBusy()
            return
        }

        var orientationValue = 0
        if let attachment = CMGetAttachment(
            sampleBuffer,
            key: RPVideoSampleOrientationKey as CFString,
            attachmentModeOut: nil
        ) as? NSNumber {
            orientationValue = attachment.intValue
        }

        CFRetain(pixelBuffer)
        sendQueue.async { [weak self] in
            defer {
                CFRelease(pixelBuffer)
                self?.releaseBusy()
            }

            autoreleasepool {
                self?.encodeAndSend(pixelBuffer: pixelBuffer, orientation: orientationValue)
            }
        }
    }

    private func releaseBusy() {
        busyLock.lock()
        isProcessingFrame = false
        busyLock.unlock()
    }

    private func encodeAndSend(pixelBuffer: CVPixelBuffer, orientation: Int) {
        guard let stream = outputStream, stream.hasSpaceAvailable else {
            return
        }

        let srcWidth = CGFloat(CVPixelBufferGetWidth(pixelBuffer))
        let srcHeight = CGFloat(CVPixelBufferGetHeight(pixelBuffer))
        let shortSide = min(srcWidth, srcHeight)
        let scale = shortSide > maxShortSidePx ? (maxShortSidePx / shortSide) : 1.0

        let targetWidth = evenInt(srcWidth * scale)
        let targetHeight = evenInt(srcHeight * scale)

        var ciImage = CIImage(cvPixelBuffer: pixelBuffer)
        if scale < 1.0 {
            ciImage = ciImage.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
        }

        guard let colorSpace = CGColorSpace(name: CGColorSpace.sRGB),
              let jpegData = ciContext.jpegRepresentation(
                  of: ciImage,
                  colorSpace: colorSpace,
                  options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.72]
              ) else {
            return
        }

        let header =
            "HTTP/1.1 200 OK\r\n" +
            "Content-Length: \(jpegData.count)\r\n" +
            "Buffer-Width: \(targetWidth)\r\n" +
            "Buffer-Height: \(targetHeight)\r\n" +
            "Buffer-Orientation: \(orientation)\r\n\r\n"

        guard let headerData = header.data(using: .utf8) else { return }
        writeAll(headerData, to: stream)
        writeAll(jpegData, to: stream)
    }

    private func connectUnixSocket(atPath path: String) {
        let fd = socket(AF_UNIX, SOCK_STREAM, 0)
        guard fd >= 0 else { return }

        var addr = sockaddr_un()
        addr.sun_family = sa_family_t(AF_UNIX)
        let pathBytes = path.utf8CString
        guard pathBytes.count <= MemoryLayout.size(ofValue: addr.sun_path) else {
            close(fd)
            return
        }

        withUnsafeMutablePointer(to: &addr.sun_path) { ptr in
            ptr.withMemoryRebound(to: CChar.self, capacity: pathBytes.count) { dest in
                pathBytes.withUnsafeBufferPointer { src in
                    _ = memcpy(dest, src.baseAddress, pathBytes.count)
                }
            }
        }

        let addrLen = socklen_t(MemoryLayout<sockaddr_un>.size)
        let res = withUnsafePointer(to: &addr) { ptr in
            ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sockPtr in
                Darwin.connect(fd, sockPtr, addrLen)
            }
        }

        guard res == 0 else {
            close(fd)
            return
        }

        var writeStream: Unmanaged<CFWriteStream>?
        CFStreamCreatePairWithSocket(kCFAllocatorDefault, fd, nil, &writeStream)
        guard let cfOut = writeStream?.takeRetainedValue() else {
            close(fd)
            return
        }

        let out = cfOut as OutputStream
        out.setProperty(kCFBooleanTrue, forKey: Stream.PropertyKey(rawValue: kCFStreamPropertyShouldCloseNativeSocket as String))
        out.open()
        outputStream = out
    }

    private func writeAll(_ data: Data, to stream: OutputStream) {
        data.withUnsafeBytes { rawBuffer in
            guard let base = rawBuffer.bindMemory(to: UInt8.self).baseAddress else { return }
            var offset = 0
            while offset < data.count {
                let written = stream.write(base.advanced(by: offset), maxLength: data.count - offset)
                if written <= 0 {
                    break
                }
                offset += written
            }
        }
    }

    private func evenInt(_ value: CGFloat) -> Int {
        let v = max(2, Int(value.rounded()))
        return v % 2 == 0 ? v : v - 1
    }
}
