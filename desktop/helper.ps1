# Thaleon's small Windows helper. main.js starts it once and talks to it one JSON line at a time:
#   {"id":1,"op":"ctx"}                 -> the window in front and the box that has the cursor
#   {"id":2,"op":"paste","hwnd":123}    -> bring that window back to the front and press Ctrl+V
#   {"id":3,"op":"key","vk":179,"n":1}  -> press a media key (play/pause, next, volume...)
#   {"id":4,"op":"click","x":10,"y":20,"b":"left","n":1} / "scroll" / "type" / "combo"
#                                       -> screen control: Thaleon clicks, scrolls, types and presses shortcuts
# Nothing is logged or sent anywhere: it only answers main.js on this computer.
$ErrorActionPreference = 'SilentlyContinue'
$src = @'
using System;
using System.Text;
using System.Threading;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Automation;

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
    for (int i = 0; i < 15 && GetForegroundWindow() != h; i++) { Thread.Sleep(20); SetForegroundWindow(h); }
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
      'ping'  { $out = '{"ok":true}' }
    }
    $out = $out.TrimEnd('}')
    if ($out.Length -gt 1) { $out += ',' }
    $out += '"id":' + [int]$c.id + '}'
  } catch { $out = '{"error":true,"id":' + $id + '}' }
  [Console]::Out.WriteLine($out)
  [Console]::Out.Flush()
}
