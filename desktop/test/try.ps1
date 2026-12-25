# 진짜 윈도우에서 해 보는 시험: 설치 창을 넘기며 깔고, 켜 보고, 지운다
param([string]$Setup = (Get-ChildItem setup/*.exe | Select-Object -First 1).FullName, [switch]$Show)
$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = [Text.Encoding]::UTF8
$shots = Join-Path $PWD 'shots'; New-Item -ItemType Directory -Force $shots | Out-Null; $script:bad = 0
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type @'
using System; using System.Collections.Generic; using System.Text; using System.Runtime.InteropServices;
public static class W {
  public delegate bool EP(IntPtr h, IntPtr l); public struct R { public int L, T, X, B; }
  [DllImport("user32.dll")] static extern bool EnumWindows(EP p, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h, EP p, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr h, int id);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
  static string T(IntPtr h) { var s = new StringBuilder(400); GetWindowText(h, s, 400); return s.ToString(); }
  static string C(IntPtr h) { var s = new StringBuilder(200); GetClassName(h, s, 200); return s.ToString(); }
  public static IntPtr Find(string cls, string title) { IntPtr r = IntPtr.Zero; EnumWindows((h, l) => { if (IsWindowVisible(h) && C(h) == cls && T(h).Contains(title)) { r = h; return false; } return true; }, IntPtr.Zero); return r; }
  public static string Texts(IntPtr w) { var o = new List<string>(); EnumChildWindows(w, (h, l) => { var t = T(h); if (IsWindowVisible(h) && t.Length > 0) o.Add(t.Replace("\r", " ").Replace("\n", " ")); return true; }, IntPtr.Zero); return string.Join(" | ", o); }
}
'@
function Check($name, $ok, $more = '') { if ($ok) { "  통과  $name  $more" } else { "  실패  $name  $more"; $script:bad++ } }
function Shot($n, $h = [IntPtr]::Zero) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $x = 0; $y = 0; $w = $b.Width; $t = $b.Height; if ($h -ne [IntPtr]::Zero) { $r = New-Object W+R; [void][W]::GetWindowRect($h, [ref]$r); $x = $r.L; $y = $r.T; $w = $r.X - $r.L; $t = $r.B - $r.T }; $i = New-Object Drawing.Bitmap $w, $t; $g = [Drawing.Graphics]::FromImage($i); $g.CopyFromScreen($x, $y, 0, 0, $i.Size); $i.Save("$shots\$n.png"); $g.Dispose(); $i.Dispose() }
function WaitFor($sec, $f) { $e = (Get-Date).AddSeconds($sec); while ((Get-Date) -lt $e) { $v = & $f; if ($v) { return $v }; Start-Sleep -Milliseconds 200 }; return $null }
function Win($title, $sec = 30) { WaitFor $sec { $h = [W]::Find('#32770', $title); if ($h -ne [IntPtr]::Zero) { $h } } }
function Next($h) { [void][W]::PostMessage($h, 0x111, [IntPtr]1, [W]::GetDlgItem($h, 1)) }
function Game { Get-Process Gwiseon -ErrorAction SilentlyContinue }
function CloseGame($sec = 20) { Game | Where-Object MainWindowHandle -ne 0 | ForEach-Object { [void]$_.CloseMainWindow() }; [bool](WaitFor $sec { if (-not (Game)) { $true } }) }

$dir = "$env:LOCALAPPDATA\Programs\Gwiseon"; $desk = [Environment]::GetFolderPath('Desktop') + '\귀선.lnk'; $menu = [Environment]::GetFolderPath('Programs') + '\귀선.lnk'; $key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Gwiseon'; $data = "$env:APPDATA\Gwiseon"
$os = Get-CimInstance Win32_OperatingSystem; "$($os.Caption) $($os.Version), 화면 $([Windows.Forms.Screen]::PrimaryScreen.Bounds.Size)"; "sha256 $((Get-FileHash $Setup).Hash.ToLower())  $([Math]::Round((Get-Item $Setup).Length / 1e6, 1)) MB"

'== 설치 창을 넘기며 깔기'
$t = Get-Date; Start-Process $Setup; $h = Win '귀선'; Check '설치 창이 열린다' $h; Start-Sleep 1; [void][W]::SetForegroundWindow($h); Start-Sleep -Milliseconds 500; Shot '1-처음' $h; "        $([W]::Texts($h))"
# 폴더 고르는 쪽이 다 그려질 때까지 걸리는 시간을 잰다. 오른쪽 아래 '설치' 단추 자리에 단추 빛깔이 보이면 다 그려진 것이다
Next $h; $t1 = Get-Date; $drawn = WaitFor 15 { $o = [W]::GetDlgItem($h, 1); $r = New-Object W+R; [void][W]::GetWindowRect($o, [ref]$r); $b = New-Object Drawing.Bitmap 1, 1; $g = [Drawing.Graphics]::FromImage($b); $g.CopyFromScreen($r.L + 12, [int](($r.T + $r.B) / 2), 0, 0, $b.Size); $c = $b.GetPixel(0, 0); $g.Dispose(); $b.Dispose(); if ([W]::Texts($h) -match '설치할 폴더' -and $c.B -gt 235) { $true } }; Check '폴더 쪽이 다 그려진다' $drawn "$([int]((Get-Date) - $t1).TotalMilliseconds)ms"; Start-Sleep -Milliseconds 300; Shot '2-폴더' $h; "        $([W]::Texts($h))"
Next $h; Start-Sleep 2; Shot '3-까는중' $h
$done = WaitFor 240 { if ([W]::Texts($h) -match '출항한다') { $true } }; Check '설치가 끝난다' $done "$([int]((Get-Date) - $t).TotalSeconds)초"; Start-Sleep 1; Shot '4-끝' $h; "        $([W]::Texts($h))"
Next $h; $p = WaitFor 30 { Game | Where-Object MainWindowHandle -ne 0 }; Check '마침을 누르면 게임이 켜진다' $p
Check '바탕 화면 바로가기' (Test-Path $desk); Check '시작 메뉴 바로가기' (Test-Path $menu); $sh = New-Object -ComObject Shell.Application; foreach ($l in $menu, $desk) { $t2 = $sh.NameSpace((Split-Path $l)).ParseName((Split-Path $l -Leaf)).GetLink.Path; Check '바로가기가 게임을 가리킨다' ($t2 -eq "$dir\Gwiseon.exe") $t2 }
$r = Get-ItemProperty $key; Check '앱 목록에 오른다' ($r.DisplayName -eq '귀선') "$($r.DisplayName) $($r.DisplayVersion), $([int]($r.EstimatedSize / 1024)) MB"; $v = (Get-Item "$dir\Gwiseon.exe").VersionInfo; Check '실행 파일 정보' ($v.ProductName -eq '귀선') "$($v.FileDescription) $($v.ProductVersion)"
Start-Sleep 25; Shot '5-켠뒤'; Check '켜 둔 채 버틴다' (Game) "프로세스 $(@(Game).Count)개"
$q = Start-Process $Setup '/S' -PassThru -Wait; Check '켜 둔 채로는 덮어쓰지 않는다' ($q.ExitCode -eq 3) "나온 값 $($q.ExitCode)"
Check '창을 닫으면 다 꺼진다' (CloseGame)

'== 게임 안쪽'
function Round($n, $at) { $env:GWISEON_QUERY = '?dev'; [void](Start-Process "$at\Gwiseon.exe" '--remote-debugging-port=9333' -PassThru); Remove-Item Env:GWISEON_QUERY; node desktop/test/try.mjs $n $shots; Check "게임 시험 $n" ($LASTEXITCODE -eq 0) }
Round 1 $dir; Check '끝내기 단추로 꺼진다' ([bool](WaitFor 20 { if (-not (Game)) { $true } }))
Round 2 $dir; Check '싸우다 창을 닫아도 다 꺼진다' (CloseGame); Game | Stop-Process -Force -ErrorAction SilentlyContinue
$q = Start-Process $Setup '/S' -PassThru -Wait; Check '깔린 위에 덮어 깔린다' ($q.ExitCode -eq 0 -and (Test-Path "$dir\Gwiseon.exe")) "나온 값 $($q.ExitCode)"

'== 지우기'
Set-Content "$dir\남의파일.txt" 'x'; Start-Process "$dir\Uninstall.exe" '/S' -Wait; [void](WaitFor 40 { if (-not (Test-Path "$dir\Gwiseon.exe")) { $true } }); Start-Sleep 2
Check '깐 파일이 다 사라진다' ((Get-ChildItem $dir -Recurse -Force | Measure-Object).Count -eq 1) ((Get-ChildItem $dir -Recurse -Force).Name -join ', '); Check '내가 둔 파일은 남는다' (Test-Path "$dir\남의파일.txt"); Check '바로가기도 사라진다' (-not (Test-Path $desk) -and -not (Test-Path $menu)); Check '앱 목록에서 빠진다' (-not (Test-Path $key)); Check '기록은 남는다' (Test-Path "$data\Local Storage"); Remove-Item "$dir\남의파일.txt"

'== 조용히 다시 깔고, 기록까지 지우기'
$dir = "$env:LOCALAPPDATA\Programs\내 게임\귀선"; $q = Start-Process $Setup "/S /D=$dir" -PassThru -Wait; Check '한글 폴더에도 조용히 깔린다' ($q.ExitCode -eq 0 -and (Test-Path "$dir\Gwiseon.exe") -and (Test-Path $desk)) $dir
Round 3 $dir; Check '끝내기 단추로 꺼진다' ([bool](WaitFor 20 { if (-not (Game)) { $true } })); Game | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Process "$dir\Uninstall.exe"; $h = Win '귀선'; Check '지우기 창이 열린다' $h; Start-Sleep 1; Shot '6-지우기' $h; "        $([W]::Texts($h))"; Next $h
$m = WaitFor 60 { $x = [W]::Find('#32770', '귀선'); if ($x -ne [IntPtr]::Zero -and [W]::Texts($x) -match '기록') { $x } }; Check '기록을 지울지 묻는다' $m; if ($m) { Start-Sleep -Milliseconds 600; Shot '7-기록' $m; "        $([W]::Texts($m))"; [void][W]::PostMessage($m, 0x111, [IntPtr]6, [IntPtr]::Zero) }
[void](WaitFor 30 { if (-not (Test-Path $dir) -and -not (Test-Path $data)) { $true } }); Check '폴더째 깨끗이 사라진다' (-not (Test-Path $dir)); Check '기록도 지워진다' (-not (Test-Path $data))
# 찍은 화면을 작게 줄여 기록에 남긴다. 그림 파일을 따로 받지 않아도 눈으로 볼 수 있게
if ($Show) { $jpg = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'; $q = New-Object Drawing.Imaging.EncoderParameters 1; $q.Param[0] = New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality), 78L
  foreach ($f in Get-ChildItem $shots/*.png) { $i = [Drawing.Image]::FromFile($f.FullName); $k = [Math]::Min(1, 1000 / $i.Width); $b = New-Object Drawing.Bitmap $i, ([int]($i.Width * $k)), ([int]($i.Height * $k)); $m = New-Object IO.MemoryStream; $b.Save($m, $jpg, $q); $t = [Convert]::ToBase64String($m.ToArray()); "@@그림 $($f.BaseName)"; for ($o = 0; $o -lt $t.Length; $o += 6000) { '@@' + $t.Substring($o, [Math]::Min(6000, $t.Length - $o)) }; '@@끝'; $i.Dispose(); $b.Dispose() } }
if ($script:bad) { "실패 $($script:bad)개"; exit 1 } else { '모두 통과'; exit 0 }
