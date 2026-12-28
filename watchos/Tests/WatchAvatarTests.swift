import Foundation
import ImageIO

@main
struct WatchAvatarTests {
  static func main() {
    // Distinct cell colors catch flipped rows, transposed axes and motion offsets.
    let width = 512, height = 1152
    var pixels = [UInt8](repeating: 0, count: width * height)
    for y in 0..<height {
      for x in 0..<width { pixels[y * width + x] = UInt8(y / 128 * 4 + x / 128) }
    }
    let provider = CGDataProvider(data: Data(pixels) as CFData)!
    let image = CGImage(width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 8,
      bytesPerRow: width, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: [], provider: provider,
      decode: nil, shouldInterpolate: false, intent: .defaultIntent)!
    let bytes = NSMutableData()
    let destination = CGImageDestinationCreateWithData(bytes, "public.png" as CFString, 1, nil)!
    CGImageDestinationAddImage(destination, image, nil)
    precondition(CGImageDestinationFinalize(destination))
    let avatar = WatchAvatar(png: bytes as Data)!
    assert(avatar.frames.count == 36)
    for (index, frame) in avatar.frames.enumerated() {
      assert(frame.width == 128 && frame.height == 128)
      assert(CFDataGetBytePtr(frame.dataProvider!.data!)[0] == UInt8(index))
    }
    assert(WatchAvatar(png: Data([1, 2, 3])) == nil)

    let start = Date(timeIntervalSinceReferenceDate: 0)
    assert(WatchAvatar.Motion.idle.frame(at: start.addingTimeInterval(2.55)) == 11)
    for index in 0..<16 {
      let timestamp = start.addingTimeInterval(Double(index) * 0.08 + 0.04)
      let cell = WatchAvatar.Motion.move.frame(at: timestamp) - 12
      assert((0..<12).contains(cell) && cell * 8 / 12 == index % 8)
    }
    let completion = WatchAvatar.Motion.completed(start)
    assert(completion.frame(at: start) == 24)
    assert(completion.frame(at: start.addingTimeInterval(1.27)) == 35)
    assert(completion.frame(at: start.addingTimeInterval(1.281)) < 12)

    // Use a date that also overflows an unwrapped frame number on 64-bit hosts.
    let lateDate = Date(timeIntervalSinceReferenceDate: Double(Int64.max))
    assert((0..<12).contains(WatchAvatar.Motion.idle.frame(at: lateDate)))
    assert((12..<24).contains(WatchAvatar.Motion.move.frame(at: lateDate)))
    print("Watch avatar frame order and playback passed")
  }
}
