# 시험하는 컴퓨터의 해상도와 화면 배율을 바꾼다. 깃허브 액션의 일회용 윈도우에서만 쓴다.
param([int]$Width = 1920, [int]$Height = 1080, [int]$Percent = 150)
$ErrorActionPreference = 'Stop'
if (!$env:CI) { throw '일회용 시험 컴퓨터에서만 돌리세요' }
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class Disp {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct DEVMODE {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string name; public short specVersion, driverVersion, size, driverExtra; public int fields, x, y, orientation, fixedOutput;
    public short color, duplex, yRes, ttOption, collate; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string form; public short logPixels; public int bits, width, height, flags, freq, icm1, icm2, icm3, icm4, icm5, icm6, icm7, icm8; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettingsW(string dev, int n, ref DEVMODE m);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettingsW(ref DEVMODE m, int flags);
  [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint f, out uint p, out uint m);
  [DllImport("user32.dll")] static extern int QueryDisplayConfig(uint f, ref uint p, byte[] paths, ref uint m, byte[] modes, IntPtr t);
  [DllImport("user32.dll")] static extern int DisplayConfigGetDeviceInfo(byte[] b);
  [DllImport("user32.dll")] static extern int DisplayConfigSetDeviceInfo(byte[] b);
  public static string Size(int w, int h) {
    var m = new DEVMODE(); m.size = (short)Marshal.SizeOf(typeof(DEVMODE)); var all = "";
    for (int i = 0; EnumDisplaySettingsW(null, i, ref m); i++) { all += m.width + "x" + m.height + " "; if (m.width == w && m.height == h && m.bits == 32) return "크기 결과 " + ChangeDisplaySettingsW(ref m, 0); }
    return "그 크기가 없어요: " + all;
  }
  static byte[] Head(int type, int size, byte[] paths) { var b = new byte[size]; BitConverter.GetBytes(type).CopyTo(b, 0); BitConverter.GetBytes(size).CopyTo(b, 4); Array.Copy(paths, 0, b, 8, 12); return b; }
  public static string Scale(int percent) {
    int[] steps = { 100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500 };
    uint p, m; GetDisplayConfigBufferSizes(2, out p, out m); var paths = new byte[p * 72]; var modes = new byte[m * 64];
    int q = QueryDisplayConfig(2, ref p, paths, ref m, modes, IntPtr.Zero); if (q != 0) return "화면 정보 실패 " + q;
    var g = Head(-3, 32, paths); int r = DisplayConfigGetDeviceInfo(g); if (r != 0) return "배율 읽기 실패 " + r;
    int min = BitConverter.ToInt32(g, 20), cur = BitConverter.ToInt32(g, 24), max = BitConverter.ToInt32(g, 28), rec = -min;
    var s = Head(-4, 24, paths); BitConverter.GetBytes(Array.IndexOf(steps, percent) - rec).CopyTo(s, 20);
    return "배율 " + steps[rec + cur] + "% → " + percent + "% (최대 " + steps[rec + max] + "%), 결과 " + DisplayConfigSetDeviceInfo(s);
  }
}
'@
[Disp]::Size($Width, $Height)
Start-Sleep 2
[Disp]::Scale($Percent)
Start-Sleep 2
