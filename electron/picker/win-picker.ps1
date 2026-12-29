# NexaShot window picker helper (Windows): says which windows, and which panels
# inside them, are under a point, so the capture overlay can highlight them.
# Uses Windows' own window list and UI Automation; it only reads positions.
# main.cjs keeps one copy running and talks to it one line at a time:
#   snap <id>          -> {"id":1,"windows":[[x,y,w,h],...]}   front to back
#   hit <id> <x> <y>   -> {"id":2,"chain":[[x,y,w,h],...]}     window first, smallest panel last
# Positions are physical screen pixels. It exits when its input closes.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase
Add-Type -ReferencedAssemblies UIAutomationClient, UIAutomationTypes, WindowsBase -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Automation;

public static class NexaPicker {
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  delegate bool EnumProc(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsHungAppWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr v);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int n);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);

  class Win { public IntPtr H; public RECT R; public Node Root; }
  class Node { public AutomationElement El; public RECT R; public List<Node> Kids; }

  static List<Win> wins = new List<Win>();
  static CacheRequest cache;

  static bool Has(RECT r, int x, int y) { return x >= r.L && x < r.R && y >= r.T && y < r.B; }
  static long Area(RECT r) { return (long)(r.R - r.L) * (r.B - r.T); }

  static void Snap() {
    var list = new List<Win>();
    EnumWindows(delegate(IntPtr h, IntPtr p) {
      if (!IsWindowVisible(h) || IsIconic(h)) return true;
      int cloaked;
      if (DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return true;
      if ((GetWindowLong(h, -20) & 0x20) != 0) return true; // click-through overlays
      var s = new StringBuilder(256);
      GetClassName(h, s, 256);
      string cls = s.ToString();
      if (cls == "Progman" || cls == "WorkerW") return true; // the desktop itself
      s.Length = 0; GetWindowText(h, s, 256);
      if (s.ToString() == "Select Region - NexaShot") return true;
      RECT r;
      // The frame without the invisible resize border and shadow.
      if (DwmGetWindowAttribute(h, 9, out r, 16) != 0 && !GetWindowRect(h, out r)) return true;
      if (r.R - r.L < 24 || r.B - r.T < 24) return true;
      list.Add(new Win { H = h, R = r });
      return true;
    }, IntPtr.Zero);
    wins = list;
  }

  static List<Node> Kids(Node n) {
    if (n.Kids != null) return n.Kids;
    var kids = new List<Node>();
    using (cache.Activate()) {
      foreach (AutomationElement e in n.El.FindAll(TreeScope.Children, Condition.TrueCondition)) {
        try {
          if (e.Cached.IsOffscreen) continue;
          var type = e.Cached.ControlType;
          if (type == ControlType.Text || type == ControlType.Separator || type == ControlType.Thumb) continue;
          var b = e.Cached.BoundingRectangle;
          if (b.IsEmpty || double.IsInfinity(b.Width) || b.Width < 1 || b.Height < 1) continue;
          var r = new RECT { L = (int)Math.Round(b.Left), T = (int)Math.Round(b.Top), R = (int)Math.Round(b.Right), B = (int)Math.Round(b.Bottom) };
          kids.Add(new Node { El = e, R = r });
        } catch (Exception) { }
      }
    }
    n.Kids = kids;
    return kids;
  }

  static List<RECT> Hit(int x, int y) {
    var chain = new List<RECT>();
    Win w = wins.Find(delegate(Win c) { return Has(c.R, x, y); });
    if (w == null) return chain;
    chain.Add(w.R);
    if (IsHungAppWindow(w.H)) return chain;
    var clock = Stopwatch.StartNew();
    try {
      if (w.Root == null) w.Root = new Node { El = AutomationElement.FromHandle(w.H), R = w.R };
      Node at = w.Root;
      for (int depth = 0; depth < 60 && clock.ElapsedMilliseconds < 700; depth++) {
        Node next = null;
        foreach (Node k in Kids(at)) if (Has(k.R, x, y) && (next == null || Area(k.R) < Area(next.R))) next = k;
        if (next == null) break;
        chain.Add(next.R);
        at = next;
      }
    } catch (Exception) { } // the window closed or won't answer: keep what we have
    return chain;
  }

  static string Json(IEnumerable<RECT> rects) {
    var s = new StringBuilder("[");
    foreach (RECT r in rects) {
      if (s.Length > 1) s.Append(',');
      s.Append('[').Append(r.L).Append(',').Append(r.T).Append(',').Append(r.R - r.L).Append(',').Append(r.B - r.T).Append(']');
    }
    return s.Append(']').ToString();
  }

  static void Loop() {
    SetThreadDpiAwarenessContext(new IntPtr(-4));
    cache = new CacheRequest();
    cache.TreeFilter = Automation.ControlViewCondition;
    cache.Add(AutomationElement.BoundingRectangleProperty);
    cache.Add(AutomationElement.ControlTypeProperty);
    cache.Add(AutomationElement.IsOffscreenProperty);
    string line;
    while ((line = Console.In.ReadLine()) != null) {
      string[] a = line.Trim().Split(' ');
      string reply = null;
      try {
        if (a[0] == "snap") {
          Snap();
          reply = "\"windows\":" + Json(wins.ConvertAll(delegate(Win w) { return w.R; }));
        } else if (a[0] == "hit") {
          reply = "\"chain\":" + Json(Hit(int.Parse(a[2]), int.Parse(a[3])));
        }
      } catch (Exception) { reply = "\"failed\":true"; }
      if (reply == null) continue;
      Console.Out.WriteLine("{\"id\":" + int.Parse(a[1]) + "," + reply + "}");
      Console.Out.Flush();
    }
  }

  public static void Run() {
    SetProcessDpiAwarenessContext(new IntPtr(-4)); // per-monitor, so positions are real pixels
    var t = new Thread(Loop);
    t.SetApartmentState(ApartmentState.MTA); // UI Automation clients shouldn't run on a UI thread
    t.Start();
    t.Join();
  }
}
'@
[NexaPicker]::Run()
