# 진짜 윈도우에서: 설치 창을 넘기며 설치 → 첫 실행 → 프로그램 시험 → .ggf 두 번 눌러 열기 → 덮어 설치 → 제거 → 한글 폴더와 모든 사용자 설치
param([Parameter(Mandatory)][string]$Setup, [string]$Shots = 'shots', [string]$Playwright = '')
$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = [Text.Encoding]::UTF8; $OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -Namespace Win -Name Api -MemberDefinition @'
[DllImport("user32.dll")] public static extern System.IntPtr GetDlgItem(System.IntPtr h, int id);
[DllImport("user32.dll")] public static extern bool PostMessage(System.IntPtr h, uint m, System.IntPtr w, System.IntPtr l);
[DllImport("user32.dll")] public static extern bool IsWindowEnabled(System.IntPtr h);
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr h);
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
'@
[void][Win.Api]::SetProcessDPIAware(); New-Item -ItemType Directory -Force $Shots | Out-Null; $script:n = 0
try { Set-DisplayResolution -Width 1920 -Height 1080 -Force | Out-Null } catch { Write-Host "화면 크기는 그대로: $_" }

function Shot($name) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $m = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($m); $g.CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size); $m.Save((Join-Path $Shots ('창-{0:d2}-{1}.png' -f ++$script:n, $name))); $g.Dispose(); $m.Dispose() }
function Until($what, [scriptblock]$ok, $sec = 60) { for ($i = 0; $i -lt $sec * 5; $i++) { if (& $ok) { Write-Host "확인: $what"; return }; Start-Sleep -Milliseconds 200 }; Shot '실패'; throw "실패: $what" }
function Check($what, $ok) { if ($ok) { Write-Host "확인: $what" } else { Shot '실패'; throw "실패: $what" } }
function Window($title) { Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -like $title } | Select-Object -First 1 }
# 설치 창의 [다음] 단추는 번호가 늘 1 이다
function Next($h) { Until '단추를 누를 수 있다' { [Win.Api]::IsWindowEnabled([Win.Api]::GetDlgItem($h, 1)) } 120; [void][Win.Api]::PostMessage([Win.Api]::GetDlgItem($h, 1), 0xF5, 0, 0); Start-Sleep -Milliseconds 900 }
function Target($lnk) { (New-Object -ComObject Shell.Application).Namespace((Split-Path $lnk)).ParseName((Split-Path $lnk -Leaf)).GetLink.Path }
function Listed { Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -like 'GGF 스튜디오*' } }
function Program($exe, $label, [switch]$quick) {
  Write-Host "── 프로그램 시험: $label"; $env:GGF_EXE = $exe; $env:NODE_PATH = ''; $env:GGF_PLAYWRIGHT = $Playwright; $keep = $env:GGF_SHOTS; if ($quick) { Remove-Item Env:GGF_SHOTS -ErrorAction SilentlyContinue } else { $env:GGF_SHOTS = $Shots }
  node --test --test-reporter=spec test/desktop/desktop.test.mjs; $code = $LASTEXITCODE; $env:GGF_SHOTS = $keep; Check "프로그램 시험 통과 ($label)" ($code -eq 0)
}

$dir = "$env:LOCALAPPDATA\Programs\GGF Studio"; $exe = "$dir\GGF Studio.exe"; $desk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'GGF 스튜디오.lnk'; $menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'GGF 스튜디오.lnk'; $class = 'HKCU:\Software\Classes\GGF.Project'

# ── 화면을 넘기며 설치 ──
$t = Get-Date; $p = Start-Process $Setup -PassThru; Until '설치 창이 뜬다' { $null -ne (Window 'GGF Studio 설치*') } 90; $h = (Window 'GGF Studio 설치*').MainWindowHandle; Start-Sleep 1
Shot '환영'; Next $h; Shot '사용자'; Next $h; Shot '폴더'; Next $h; Start-Sleep 1; Shot '설치 중'
Until '파일이 놓인다' { (Test-Path $exe) -and (Test-Path $desk) } 180; Start-Sleep 2; Shot '마침'; Write-Host ("설치에 걸린 시간: {0:n0}초" -f ((Get-Date) - $t).TotalSeconds); Next $h
Until '마치면 프로그램이 켜진다' { $null -ne (Window '*GGF 스튜디오') } 60; Start-Sleep 5; Shot '첫 실행'
$w = Window '*GGF 스튜디오'; Check '설치한 프로그램이 켜졌다' ($w.Path -eq $exe); [void]$w.CloseMainWindow(); Until '창을 닫으면 끝난다' { $null -eq (Get-Process 'GGF Studio' -ErrorAction SilentlyContinue) } 20
Check '바탕화면 바로가기' ((Target $desk) -eq $exe); Check '시작 메뉴 바로가기' ((Target $menu) -eq $exe); Check '.ggf 연결' ((Get-Item "$class\shell\open\command").GetValue('') -eq "`"$exe`" `"%1`""); Check '연결 이름' ((Get-Item $class).GetValue('') -eq 'GGF 스튜디오 작업 파일')
$l = Listed; Check '앱 목록에 보인다' ($null -ne $l); Write-Host "앱 목록: $($l.DisplayName) $($l.DisplayVersion), $([math]::Round($l.EstimatedSize / 1024))MB"; Check '설치 파일 사본이 남지 않는다' (-not (Test-Path "$env:LOCALAPPDATA\ggf-studio-updater")); Check '라이선스 고지가 있다' (Test-Path "$dir\THIRD-PARTY-NOTICES.txt")

Program $exe '내 컴퓨터에 설치'

# ── 작업 파일을 두 번 눌러 열기 ──
$file = Join-Path $Shots '작업 예.ggf'; Start-Process $file; Until '작업 파일이 열린다' { $null -ne (Window '작업 예*GGF 스튜디오') } 60; Start-Sleep 4; Shot '작업 파일 열기'; [void](Window '작업 예*').CloseMainWindow(); Until '닫힌다' { $null -eq (Get-Process 'GGF Studio' -ErrorAction SilentlyContinue) } 20

# ── 덮어 설치와 제거 ──
$note = "$env:APPDATA\GGF Studio\남겨 둘 파일.txt"; Check '작업 자료 폴더가 있다' (Test-Path (Split-Path $note)); Set-Content $note '지우지 마세요'
Start-Process $Setup -ArgumentList '/S' -Wait; Check '덮어 설치가 된다' (Test-Path $exe); Check '덮어 설치해도 자료가 남는다' (Test-Path $note)
$un = "$dir\Uninstall GGF Studio.exe"; Start-Process $un; Until '지우는 창이 뜬다' { $null -ne (Window 'GGF Studio 제거*') } 40; Start-Sleep 1; $h = (Window 'GGF Studio 제거*').MainWindowHandle; Shot '지우기'; Next $h
Until '프로그램이 지워진다' { if (-not (Test-Path $exe)) { $true } else { $b = [Win.Api]::GetDlgItem($h, 1); if ([Win.Api]::IsWindowEnabled($b)) { [void][Win.Api]::PostMessage($b, 0xF5, 0, 0); Start-Sleep 1 }; $false } } 60; Start-Sleep 2; Shot '지우기 끝'; if (Window 'GGF Studio 제거*') { Next $h }
Until '설치 폴더와 바로가기가 사라진다' { -not (Test-Path $dir) -and -not (Test-Path $desk) -and -not (Test-Path $menu) } 20; Check '.ggf 연결이 사라진다' (-not (Test-Path $class)); Check '앱 목록에서 사라진다' ($null -eq (Listed)); Check '지워도 작업 자료는 남는다' (Test-Path $note)

# ── 한글과 빈칸이 있는 폴더 ──
$ko = "$env:SystemDrive\시험 폴더\홍 길동\GGF Studio"; Start-Process $Setup -ArgumentList "/S /D=$ko" -Wait; Check '한글 폴더에 설치된다' (Test-Path "$ko\GGF Studio.exe"); Program "$ko\GGF Studio.exe" '한글 폴더' -quick
Start-Process "$ko\Uninstall GGF Studio.exe" -ArgumentList '/S' -Wait; Until '한글 폴더에서 지워진다' { -not (Test-Path "$ko\GGF Studio.exe") } 40

# ── 모든 사용자용 ──
Start-Process $Setup -ArgumentList '/S', '/allusers' -Wait; $all = "$env:ProgramFiles\GGF Studio"; Check '모든 사용자용으로 설치된다' (Test-Path "$all\GGF Studio.exe"); Check '모두의 바탕화면 바로가기' (Test-Path (Join-Path ([Environment]::GetFolderPath('CommonDesktopDirectory')) 'GGF 스튜디오.lnk')); Check '여기도 사본이 남지 않는다' (-not (Test-Path "$env:LOCALAPPDATA\ggf-studio-updater"))
Start-Process "$all\Uninstall GGF Studio.exe" -ArgumentList '/S', '/allusers' -Wait; Until '모든 사용자용이 지워진다' { -not (Test-Path "$all\GGF Studio.exe") } 40
Write-Host '설치, 실행, 제거를 모두 확인했어요'
