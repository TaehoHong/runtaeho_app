import Foundation
import ImageIO

struct WatchAvatar {
  enum Motion {
    case idle, move, completed(Date)

    func frame(at date: Date) -> Int {
      let time = max(0, date.timeIntervalSinceReferenceDate)
      switch self {
      case .move:
        return 12 + Int(time * 15) % 12
      case .completed(let start) where date.timeIntervalSince(start) < 1:
        return 24 + Int(max(0, date.timeIntervalSince(start)) * 12)
      default:
        return Int(time * 10) % 12
      }
    }
  }

  let frames: [CGImage]

  init?(png: Data) {
    guard let source = CGImageSourceCreateWithData(png as CFData, nil),
          CGImageSourceGetType(source) as String? == "public.png",
          let image = CGImageSourceCreateImageAtIndex(source, 0, [kCGImageSourceShouldCacheImmediately: true] as CFDictionary),
          image.width == 512, image.height == 1152 else { return nil }
    var cells: [CGImage] = []
    for index in 0..<36 {
      let rect = CGRect(x: index % 4 * 128, y: index / 4 * 128, width: 128, height: 128)
      guard let cell = image.cropping(to: rect) else { return nil }
      cells.append(cell)
    }
    frames = cells
  }
}
