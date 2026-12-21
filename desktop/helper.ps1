# Thaleon's small Windows helper. main.js starts it once and talks to it one JSON line at a time:
#   {"id":1,"op":"ctx"}                 -> the window in front and the box that has the cursor
#   {"id":2,"op":"paste","hwnd":123}    -> bring that window back to the front and press Ctrl+V
#   {"id":3,"op":"key","vk":179,"n":1}  -> press a media key (play/pause, next, volume...)
#   {"id":4,"op":"click","x":10,"y":20,"b":"left","n":1} / "scroll" / "type" / "combo"
#                                       -> screen control: Thaleon clicks, scrolls, types and presses shortcuts
#   {"id":5,"op":"win","hwnd":123,"act":"left"} -> move, size, maximise, minimise or close a window ("move it to the left")
#   {"id":6,"op":"list"}                -> the windows that are open (to switch to one: "go to Spotify")
#   {"id":7,"op":"vol","act":"delta","v":10} -> the volume: get, set (0-100), delta, mute, unmute ("10% louder")
# Nothing is logged or sent anywhere: it only answers main.js on this computer.
$ErrorActionPreference = 'SilentlyContinue'
$src = @'
using System;
using System.Text;
using System.Threading;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Automation;

// the sound card's master volume (Windows Core Audio), so "10% louder" and "volume to 40" are exact
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int RegisterControlChangeNotify(IntPtr n); int UnregisterControlChangeNotify(IntPtr n); int GetChannelCount(out int c);
  int SetMasterVolumeLevel(float l, Guid ctx); int SetMasterVolumeLevelScalar(float l, Guid ctx); int GetMasterVolumeLevel(out float l); int GetMasterVolumeLevelScalar(out float l);
  int SetChannelVolumeLevel(uint c, float l, Guid ctx); int SetChannelVolumeLevelScalar(uint c, float l, Guid ctx); int GetChannelVolumeLevel(uint c, out float l); int GetChannelVolumeLevelScalar(uint c, out float l);
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, Guid ctx); int GetMute(out bool m);
  int GetVolumeStepInfo(out uint step, out uint count); int VolumeStepUp(Guid ctx); int VolumeStepDown(Guid ctx); int QueryHardwareSupport(out uint mask); int GetVolumeRange(out float min, out float max, out float inc);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid id, int clsCtx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int EnumAudioEndpoints(int flow, int mask, out IntPtr c); int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice d); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorCom { }

public static class P2W {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vk);
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint flags, int dx, int dy, int data, UIntPtr extra);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] inputs, int size);
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }
  delegate bool EnumProc(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint flags);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO i);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr p);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int size);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int size);
  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] struct INPUTU { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public INPUTU u; }

  // screen coordinates in real pixels, also on screens scaled to 125% or 150%
  public static void Dpi() { try { if (!SetProcessDpiAwarenessContext(new IntPtr(-4))) SetProcessDPIAware(); } catch { try { SetProcessDPIAware(); } catch { } } }

  static string Esc(string s) {
    if (s == null) return "";
    var b = new StringBuilder();
    foreach (char c in s) {
      if (c == '"' || c == '\\') { b.Append('\\'); b.Append(c); }
      else if (c < 32) b.Append(' ');
      else b.Append(c);
    }
    return b.ToString();
  }

  // The window in front, and what kind of box has the cursor (asked through UI Automation, at most 0.8 s).
  public static string Ctx() {
    IntPtr h = GetForegroundWindow();
    var t = new StringBuilder(512); GetWindowText(h, t, 512);
    uint pid; GetWindowThreadProcessId(h, out pid);
    string proc = "";
    try { proc = Process.GetProcessById((int)pid).ProcessName; } catch { }
    string kind = "", name = ""; bool pw = false, ro = false, found = false;
    var th = new Thread(() => {
      try {
        //UIA{
        var f = AutomationElement.FocusedElement;
        if (f == null) return;
        kind = f.Current.ControlType.ProgrammaticName;
        name = f.Current.Name ?? "";
        pw = f.Current.IsPassword;
        object vp;
        if (f.TryGetCurrentPattern(ValuePattern.Pattern, out vp)) ro = ((ValuePattern)vp).Current.IsReadOnly;
        found = true;
        //}UIA
      } catch { }
    });
    th.IsBackground = true; th.Start();
    bool done = th.Join(800);
    string editable = !done || !found ? "null" :
      ((kind == "ControlType.Edit" || kind == "ControlType.Document" || kind == "ControlType.ComboBox") && !ro) ? "true" : "false";
    if (name.Length > 80) name = name.Substring(0, 80);
    return "{\"hwnd\":" + h.ToInt64() + ",\"title\":\"" + Esc(t.ToString()) + "\",\"proc\":\"" + Esc(proc) +
      "\",\"editable\":" + editable + ",\"password\":" + (pw ? "true" : "false") + ",\"field\":\"" + Esc(name) + "\",\"kind\":\"" + Esc(kind) + "\"}";
  }

  // Let go of keys the shortcut may still hold (Alt, Ctrl, Shift, Windows), so Ctrl+V isn't read as Alt+Ctrl+V.
  static void Release() {
    foreach (byte m in new byte[] { 0x10, 0x11, 0x12, 0x5B, 0x5C, 0xA0, 0xA1, 0xA2, 0xA3, 0xA4, 0xA5 })
      if ((GetAsyncKeyState(m) & 0x8000) != 0) keybd_event(m, 0, 2, UIntPtr.Zero);
  }

  public static bool Focus(long hw) {
    IntPtr h = new IntPtr(hw);
    if (hw == 0 || !IsWindow(h)) return false;
    if (IsIconic(h)) ShowWindow(h, 9);
    SetForegroundWindow(h);
    for (int i = 0; i < 15 && GetForegroundWindow() != h; i++) {
      Thread.Sleep(20);
      // Windows only lets the app in front hand over the focus: join its input for a moment, as Alt+Tab does
      uint pid, fg = GetWindowThreadProcessId(GetForegroundWindow(), out pid), me = GetCurrentThreadId();
      bool joined = fg != 0 && fg != me && AttachThreadInput(me, fg, true);
      BringWindowToTop(h); SetForegroundWindow(h);
      if (joined) AttachThreadInput(me, fg, false);
    }
    return GetForegroundWindow() == h;
  }

  public static string Paste(long hw) {
    if (!Focus(hw)) return "nofocus";
    Thread.Sleep(90);
    Release();
    keybd_event(0x11, 0, 0, UIntPtr.Zero);
    keybd_event(0x56, 0, 0, UIntPtr.Zero);
    keybd_event(0x56, 0, 2, UIntPtr.Zero);
    keybd_event(0x11, 0, 2, UIntPtr.Zero);
    return "typed";
  }

  public static void Click(int x, int y, string b, int n) {
    Release();
    SetCursorPos(x, y); Thread.Sleep(40);
    uint down = b == "right" ? 0x0008u : 0x0002u, up = b == "right" ? 0x0010u : 0x0004u;
    for (int i = 0; i < Math.Max(1, Math.Min(n, 3)); i++) { mouse_event(down, 0, 0, 0, UIntPtr.Zero); Thread.Sleep(15); mouse_event(up, 0, 0, 0, UIntPtr.Zero); Thread.Sleep(60); }
  }
  public static void Scroll(int x, int y, int n) { SetCursorPos(x, y); Thread.Sleep(30); mouse_event(0x0800, 0, 0, 120 * Math.Max(-15, Math.Min(15, n)), UIntPtr.Zero); }
  // types like a keyboard would, letter by letter (any language); a new line presses Enter
  public static void Type(string text) {
    Release();
    int size = Marshal.SizeOf(typeof(INPUT));
    foreach (char c in text ?? "") {
      if (c == '\r') continue;
      if (c == '\n') { keybd_event(0x0D, 0, 0, UIntPtr.Zero); keybd_event(0x0D, 0, 2, UIntPtr.Zero); Thread.Sleep(10); continue; }
      var a = new INPUT[2];
      a[0].type = 1; a[0].u.ki.wScan = c; a[0].u.ki.dwFlags = 0x0004;
      a[1].type = 1; a[1].u.ki.wScan = c; a[1].u.ki.dwFlags = 0x0004 | 0x0002;
      SendInput(2, a, size); Thread.Sleep(6);
    }
  }
  public static void Combo(int[] vks) {
    Release();
    foreach (int v in vks) { keybd_event((byte)v, 0, 0, UIntPtr.Zero); Thread.Sleep(15); }
    for (int i = vks.Length - 1; i >= 0; i--) { keybd_event((byte)vks[i], 0, 2, UIntPtr.Zero); Thread.Sleep(10); }
  }

  // ---------- windows: "move it to the left", "make it smaller", "bottom left", "maximise", "close it" ----------
  // Sizes are what you see: Windows 10/11 windows have an invisible border of a few pixels, which is added back here.
  static void Place(IntPtr h, int x, int y, int w, int hh) {
    RECT r, f; GetWindowRect(h, out r);
    int dl = 0, dt = 0, dr = 0, db = 0;
    if (DwmGetWindowAttribute(h, 9, out f, Marshal.SizeOf(typeof(RECT))) == 0) { dl = f.L - r.L; dt = f.T - r.T; dr = r.R - f.R; db = r.B - f.B; }
    SetWindowPos(h, IntPtr.Zero, x - dl, y - dt, w + dl + dr, hh + dt + db, 0x0004 | 0x0010 | 0x0040);   // no z-order change, no activate, show
  }
  public static string Win(long hw, string op) {
    IntPtr h = new IntPtr(hw);
    if (hw == 0 || !IsWindow(h)) return "nowindow";
    switch (op) {
      case "max": ShowWindow(h, 3); return "ok";
      case "min": ShowWindow(h, 6); return "ok";
      case "restore": ShowWindow(h, 9); return "ok";
      case "close": PostMessage(h, 0x0010, IntPtr.Zero, IntPtr.Zero); return "ok";   // like its X: the app can still ask to save
      case "front": return Focus(hw) ? "ok" : "nofocus";
    }
    var mi = new MONITORINFO(); mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
    if (!GetMonitorInfo(MonitorFromWindow(h, 2), ref mi)) return "fail";
    RECT a = mi.rcWork; int W = a.R - a.L, H = a.B - a.T;
    bool zoomed = IsZoomed(h);
    if (zoomed || IsIconic(h)) { ShowWindow(h, 9); Thread.Sleep(60); }
    RECT v, f; GetWindowRect(h, out v);
    if (DwmGetWindowAttribute(h, 9, out f, Marshal.SizeOf(typeof(RECT))) == 0) v = f;
    int vw = v.R - v.L, vh = v.B - v.T;
    if (zoomed) { vw = W; vh = H; v.L = a.L; v.T = a.T; }
    int hw2 = W / 2, hh2 = H / 2;
    switch (op) {
      case "left": Place(h, a.L, a.T, hw2, H); break;
      case "right": Place(h, a.L + hw2, a.T, W - hw2, H); break;
      case "top": Place(h, a.L, a.T, W, hh2); break;
      case "bottom": Place(h, a.L, a.T + hh2, W, H - hh2); break;
      case "tl": Place(h, a.L, a.T, hw2, hh2); break;
      case "tr": Place(h, a.L + hw2, a.T, W - hw2, hh2); break;
      case "bl": Place(h, a.L, a.T + hh2, hw2, H - hh2); break;
      case "br": Place(h, a.L + hw2, a.T + hh2, W - hw2, H - hh2); break;
      case "center": { int w = Math.Min(vw, W), hh = Math.Min(vh, H); Place(h, a.L + (W - w) / 2, a.T + (H - hh) / 2, w, hh); break; }
      case "smaller": case "bigger": {
        double k = op == "smaller" ? 0.8 : 1.25;
        int w = (int)Math.Max(Math.Min(W, 480), Math.Min(W, vw * k)), hh = (int)Math.Max(Math.Min(H, 320), Math.Min(H, vh * k));
        if (op == "bigger" && w >= W && hh >= H) { ShowWindow(h, 3); break; }
        int cx = v.L + vw / 2, cy = v.T + vh / 2;
        int x = Math.Max(a.L, Math.Min(a.R - w, cx - w / 2)), y = Math.Max(a.T, Math.Min(a.B - hh, cy - hh / 2));
        Place(h, x, y, w, hh); break;
      }
      default: return "unknown";
    }
    return "ok";
  }
  // the windows you could switch to (what Alt+Tab shows): visible, with a title, not a tool window, not hidden by Windows
  public static string List() {
    var b = new StringBuilder("{\"list\":["); int n = 0;
    EnumWindows((h, p) => {
      if (n >= 80 || !IsWindowVisible(h) || GetWindowTextLength(h) == 0 || GetWindow(h, 4) != IntPtr.Zero) return true;
      if ((GetWindowLong(h, -20) & 0x80) != 0) return true;
      int cloaked; if (DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return true;
      var t = new StringBuilder(512); GetWindowText(h, t, 512);
      uint pid; GetWindowThreadProcessId(h, out pid); string proc = "";
      try { proc = Process.GetProcessById((int)pid).ProcessName; } catch { }
      if (n > 0) b.Append(',');
      b.Append("{\"hwnd\":" + h.ToInt64() + ",\"title\":\"" + Esc(t.ToString()) + "\",\"proc\":\"" + Esc(proc) + "\",\"min\":" + (IsIconic(h) ? "true" : "false") + "}");
      n++; return true;
    }, IntPtr.Zero);
    return b.Append("]}").ToString();
  }

  static IAudioEndpointVolume Audio() {
    var e = (IMMDeviceEnumerator)(new MMDeviceEnumeratorCom());
    IMMDevice d; e.GetDefaultAudioEndpoint(0, 1, out d);
    Guid g = typeof(IAudioEndpointVolume).GUID; object o; d.Activate(ref g, 23, IntPtr.Zero, out o);
    return (IAudioEndpointVolume)o;
  }
  public static string Volume(string op, int v) {
    try {
      var a = Audio(); float cur; a.GetMasterVolumeLevelScalar(out cur); bool m; a.GetMute(out m);
      float want = -1;
      if (op == "set") want = v / 100f; else if (op == "delta") want = cur + v / 100f;
      if (want >= 0) { a.SetMasterVolumeLevelScalar(Math.Max(0f, Math.Min(1f, want)), Guid.Empty); if (m && want > 0) a.SetMute(false, Guid.Empty); }
      else if (op == "mute") a.SetMute(true, Guid.Empty); else if (op == "unmute") a.SetMute(false, Guid.Empty);
      a.GetMasterVolumeLevelScalar(out cur); a.GetMute(out m);
      return "{\"vol\":" + (int)Math.Round(cur * 100) + ",\"mute\":" + (m ? "true" : "false") + "}";
    } catch { return "{\"vol\":-1}"; }
  }

  public static void Key(byte vk, int n) {
    for (int i = 0; i < Math.Max(1, Math.Min(n, 25)); i++) { keybd_event(vk, 0, 1, UIntPtr.Zero); keybd_event(vk, 0, 3, UIntPtr.Zero); }
  }
}
'@
# With UI Automation (to know whether the cursor is in a text box); if that can't load, without it.
$ok = $false
try {
  Add-Type -AssemblyName WindowsBase, UIAutomationClient, UIAutomationTypes -ErrorAction Stop
  $refs = @([System.Windows.Automation.AutomationElement].Assembly.Location, [System.Windows.Automation.ControlType].Assembly.Location, [System.Windows.Threading.Dispatcher].Assembly.Location)
  Add-Type -ReferencedAssemblies $refs -TypeDefinition $src -ErrorAction Stop
  $ok = $true
} catch { }
if (-not $ok) {
  $plain = [regex]::Replace($src, '(?s)//UIA\{.*?//\}UIA', '').Replace('using System.Windows.Automation;', '')
  Add-Type -TypeDefinition $plain -ErrorAction Stop
}

[P2W]::Dpi()
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::Out.WriteLine('{"ready":true}')
[Console]::Out.Flush()
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq $null) { break }
  $out = '{}'
  $id = 0
  try {
    $c = $line | ConvertFrom-Json
    $id = [int]$c.id
    switch ($c.op) {
      'ctx'   { $out = [P2W]::Ctx() }
      'focus' { $out = '{"ok":' + ([P2W]::Focus([long]$c.hwnd)).ToString().ToLower() + '}' }
      'paste' { $out = '{"r":"' + [P2W]::Paste([long]$c.hwnd) + '"}' }
      'key'   { [P2W]::Key([byte]$c.vk, [int]$c.n); $out = '{"ok":true}' }
      'click' { [P2W]::Click([int]$c.x, [int]$c.y, [string]$c.b, [int]$c.n); $out = '{"ok":true}' }
      'scroll' { [P2W]::Scroll([int]$c.x, [int]$c.y, [int]$c.n); $out = '{"ok":true}' }
      'type'  { [P2W]::Type([string]$c.text); $out = '{"ok":true}' }
      'combo' { [P2W]::Combo([int[]]$c.vks); $out = '{"ok":true}' }
      'win'   { $out = '{"r":"' + [P2W]::Win([long]$c.hwnd, [string]$c.act) + '"}' }
      'list'  { $out = [P2W]::List() }
      'vol'   { $out = [P2W]::Volume([string]$c.act, [int]$c.v) }
      'ping'  { $out = '{"ok":true}' }
    }
    $out = $out.TrimEnd('}')
    if ($out.Length -gt 1) { $out += ',' }
    $out += '"id":' + [int]$c.id + '}'
  } catch { $out = '{"error":true,"id":' + $id + '}' }
  [Console]::Out.WriteLine($out)
  [Console]::Out.Flush()
}
