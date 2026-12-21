# Thaleon's small Windows helper. main.js starts it once and talks to it one JSON line at a time:
#   {"id":1,"op":"ctx"}                 -> the window in front and the box that has the cursor
#   {"id":2,"op":"paste","hwnd":123}    -> bring that window back to the front and press Ctrl+V
#   {"id":3,"op":"key","vk":179,"n":1}  -> press a media key (play/pause, next, volume...)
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
      'ping'  { $out = '{"ok":true}' }
    }
    $out = $out.TrimEnd('}')
    if ($out.Length -gt 1) { $out += ',' }
    $out += '"id":' + [int]$c.id + '}'
  } catch { $out = '{"error":true,"id":' + $id + '}' }
  [Console]::Out.WriteLine($out)
  [Console]::Out.Flush()
}
