// Usage: cutout <input image> <output.png>
// Lifts the foreground subject(s) out of a photo with Apple's on-device Vision model,
// crops to the subject and writes a transparent PNG.
import Foundation
import Vision
import CoreImage
import ImageIO
import UniformTypeIdentifiers

let args = CommandLine.arguments
guard args.count == 3 else { FileHandle.standardError.write("usage: cutout in out.png\n".data(using: .utf8)!); exit(2) }
let input = URL(fileURLWithPath: args[1]), output = URL(fileURLWithPath: args[2])

let handler = VNImageRequestHandler(url: input)
let request = VNGenerateForegroundInstanceMaskRequest()
do {
  try handler.perform([request])
  guard let result = request.results?.first else { print("no subject found"); exit(1) }
  let buffer = try result.generateMaskedImage(ofInstances: result.allInstances, from: handler, croppedToInstancesExtent: true)
  let image = CIImage(cvPixelBuffer: buffer)
  let ctx = CIContext()
  guard let cg = ctx.createCGImage(image, from: image.extent),
        let dest = CGImageDestinationCreateWithURL(output as CFURL, UTType.png.identifier as CFString, 1, nil) else { exit(1) }
  CGImageDestinationAddImage(dest, cg, nil)
  CGImageDestinationFinalize(dest)
  print("ok \(cg.width)x\(cg.height) instances=\(result.allInstances.count)")
} catch {
  print("error: \(error)"); exit(1)
}
