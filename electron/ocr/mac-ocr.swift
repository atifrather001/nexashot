// NexaShot text grab helper (macOS): reads text from a PNG with Apple's Vision
// framework, on the device, and prints it as JSON on stdout.
//   snapshot-ocr <image.png>
//   → {"ok":true,"text":"...","lines":[{"text":"...","x":0.1,"y":0.2,"w":0.3,"h":0.04}]}
import Foundation
import Vision
import AppKit

struct Line: Codable { let text: String; let x: Double; let y: Double; let w: Double; let h: Double }
struct Output: Codable { let ok: Bool; let text: String; let lines: [Line]; let error: String? }

func emit(_ o: Output) {
  let data = (try? JSONEncoder().encode(o)) ?? Data("{\"ok\":false,\"text\":\"\",\"lines\":[]}".utf8)
  FileHandle.standardOutput.write(data)
  exit(o.ok ? 0 : 1)
}

guard CommandLine.arguments.count > 1 else { emit(Output(ok: false, text: "", lines: [], error: "usage: snapshot-ocr <image>")) ; exit(1) }
let url = URL(fileURLWithPath: CommandLine.arguments[1])
guard let image = NSImage(contentsOf: url),
      let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
  emit(Output(ok: false, text: "", lines: [], error: "Could not read the image")); exit(1)
}

let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.usesLanguageCorrection = true
if #available(macOS 13.0, *) { request.automaticallyDetectsLanguage = true }

do {
  try VNImageRequestHandler(cgImage: cg, options: [:]).perform([request])
} catch {
  emit(Output(ok: false, text: "", lines: [], error: error.localizedDescription))
}

// Vision returns one observation per line of text; boxes are normalised with
// the origin at the bottom left. Flip to top-left and put them in reading order.
var lines: [Line] = []
for obs in request.results ?? [] {
  guard let best = obs.topCandidates(1).first else { continue }
  let b = obs.boundingBox
  lines.append(Line(text: best.string, x: b.minX, y: 1 - b.maxY, w: b.width, h: b.height))
}
lines.sort { a, b in
  let sameRow = abs((a.y + a.h / 2) - (b.y + b.h / 2)) < min(a.h, b.h) * 0.5
  return sameRow ? a.x < b.x : a.y < b.y
}

// Join pieces that sit on the same row with a gap, rows with new lines.
var rows: [[Line]] = []
for l in lines {
  if let last = rows.last?.last, abs((last.y + last.h / 2) - (l.y + l.h / 2)) < min(last.h, l.h) * 0.5 {
    rows[rows.count - 1].append(l)
  } else {
    rows.append([l])
  }
}
let text = rows.map { $0.map(\.text).joined(separator: "    ") }.joined(separator: "\n")
emit(Output(ok: true, text: text, lines: lines, error: nil))
