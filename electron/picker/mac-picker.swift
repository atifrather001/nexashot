// NexaShot window picker helper (macOS): says which windows, and which panels
// inside them, are under a point, so the capture overlay can highlight them.
// main.cjs keeps one copy running and talks to it one line at a time:
//   snap <id>          -> {"id":1,"windows":[[x,y,w,h],...]}   front to back
//   hit <id> <x> <y>   -> {"id":2,"chain":[[x,y,w,h],...]}     window first, smallest panel last
// Positions are screen points from the top left. The window list needs no extra
// permission. Panels inside a window need Accessibility access for NexaShot;
// without it only whole windows are reported, and it never prompts.
import Foundation
import CoreGraphics
import ApplicationServices

struct Win { let pid: pid_t; let rect: CGRect }
var wins: [Win] = []

func snap() {
  let info = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
  wins = info.compactMap { w in
    // Ordinary, floating and dialog windows; not the menu bar, Dock or overlays.
    guard let layer = w[kCGWindowLayer as String] as? Int, layer >= 0, layer < 20,
          let pid = w[kCGWindowOwnerPID as String] as? Int,
          let bounds = w[kCGWindowBounds as String] as? NSDictionary,
          let rect = CGRect(dictionaryRepresentation: bounds as CFDictionary),
          rect.width >= 24, rect.height >= 24 else { return nil }
    if let alpha = w[kCGWindowAlpha as String] as? Double, alpha < 0.05 { return nil }
    return Win(pid: pid_t(pid), rect: rect)
  }
}

func attribute(_ el: AXUIElement, _ name: String) -> CFTypeRef? {
  var value: CFTypeRef?
  return AXUIElementCopyAttributeValue(el, name as CFString, &value) == .success ? value : nil
}

func frame(_ el: AXUIElement) -> CGRect? {
  guard let p = attribute(el, kAXPositionAttribute), CFGetTypeID(p) == AXValueGetTypeID(),
        let s = attribute(el, kAXSizeAttribute), CFGetTypeID(s) == AXValueGetTypeID() else { return nil }
  var point = CGPoint.zero
  var size = CGSize.zero
  guard AXValueGetValue(p as! AXValue, .cgPoint, &point), AXValueGetValue(s as! AXValue, .cgSize, &size) else { return nil }
  return CGRect(origin: point, size: size)
}

// Electron apps don't describe their contents until something asks for it. The
// first hover asks; the panels follow a moment later. Other apps ignore this.
var woken: Set<pid_t> = []
func wake(_ app: AXUIElement, _ pid: pid_t) {
  guard woken.insert(pid).inserted else { return }
  AXUIElementSetAttributeValue(app, "AXManualAccessibility" as CFString, kCFBooleanTrue)
}

func hit(_ pt: CGPoint) -> [CGRect] {
  guard let w = wins.first(where: { $0.rect.contains(pt) }) else { return [] }
  var chain = [w.rect]
  guard AXIsProcessTrusted() else { return chain }
  let app = AXUIElementCreateApplication(w.pid)
  AXUIElementSetMessagingTimeout(app, 0.4)
  wake(app, w.pid)
  let axWindows = attribute(app, kAXWindowsAttribute) as? [AXUIElement] ?? []
  guard var at = axWindows.first(where: { el in
    guard let f = frame(el) else { return false }
    return abs(f.minX - w.rect.minX) < 3 && abs(f.minY - w.rect.minY) < 3
      && abs(f.width - w.rect.width) < 3 && abs(f.height - w.rect.height) < 3
  }) else { return chain }
  let deadline = Date().addingTimeInterval(0.7)
  for _ in 0..<60 {
    var next: (el: AXUIElement, rect: CGRect)?
    for child in attribute(at, kAXChildrenAttribute) as? [AXUIElement] ?? [] {
      if Date() > deadline { return chain }
      AXUIElementSetMessagingTimeout(child, 0.4)
      guard let f = frame(child), f.width >= 1, f.height >= 1, f.contains(pt) else { continue }
      if let role = attribute(child, kAXRoleAttribute) as? String, role == kAXStaticTextRole { continue }
      if next == nil || f.width * f.height < next!.rect.width * next!.rect.height { next = (child, f) }
    }
    guard let found = next else { break }
    chain.append(found.rect)
    at = found.el
  }
  return chain
}

func json(_ rects: [CGRect]) -> String {
  "[" + rects.map { "[\($0.minX),\($0.minY),\($0.width),\($0.height)]" }.joined(separator: ",") + "]"
}

setvbuf(stdout, nil, _IOLBF, 0)
while let line = readLine() {
  let a = line.split(separator: " ").map(String.init)
  guard a.count >= 2, let id = Int(a[1]) else { continue }
  if a[0] == "snap" {
    snap()
    print("{\"id\":\(id),\"windows\":\(json(wins.map { $0.rect }))}")
  } else if a[0] == "hit", a.count >= 4, let x = Double(a[2]), let y = Double(a[3]) {
    print("{\"id\":\(id),\"chain\":\(json(hit(CGPoint(x: x, y: y))))}")
  }
}
