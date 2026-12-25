# 설치 프로그램을 사람이 하듯 화면을 넘기며 설치하고, 남긴 것과 지운 것을 확인한다.
param([Parameter(Mandatory)][string]$Setup, [string]$Shots = 'shots')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
New-Item -ItemType Directory -Force $Shots | Out-Null
$shell = New-Object -ComObject WScript.Shell
$exe = "$env:LOCALAPPDATA\Programs\ttukttak\Ttukttak.exe"
$menu = 'HKCU:\Software\Classes\*\shell\Ttukttak'
$dirMenu = 'HKCU:\Software\Classes\Directory\shell\Ttukttak'
$desktop = Join-Path ([Environment]::GetFolderPath('Desktop')) '뚝딱.lnk'
$start = Join-Path ([Environment]::GetFolderPath('Programs')) '뚝딱.lnk'
$script:n = 0

function Shot($name) {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  $bmp.Save((Join-Path $Shots ('install-{0:d2}-{1}.png' -f ++$script:n, $name)))
  $g.Dispose(); $bmp.Dispose()
}
function Until($what, [scriptblock]$ok, $sec = 60) {
  for ($i = 0; $i -lt $sec * 5; $i++) { if (& $ok) { Write-Host "확인: $what"; return }; Start-Sleep -Milliseconds 200 }
  Shot '실패'
  throw "실패: $what"
}
function Check($what, $ok) { if ($ok) { Write-Host "확인: $what" } else { Shot '실패'; throw "실패: $what" } }
function Next($proc, $keys = '{ENTER}') { [void]$shell.AppActivate($proc.Id); Start-Sleep -Milliseconds 300; [System.Windows.Forms.SendKeys]::SendWait($keys); Start-Sleep -Milliseconds 900 }
# WScript.Shell은 한글 이름의 바로가기를 못 여는 컴퓨터가 있어 탐색기 기능으로 읽는다
function LnkTarget($p) { (New-Object -ComObject Shell.Application).Namespace((Split-Path $p)).ParseName((Split-Path $p -Leaf)).GetLink.Path }

# ── 설치 ──
$p = Start-Process $Setup -PassThru
Until '설치 창이 뜬다' { $p.Refresh(); $p.MainWindowHandle -ne 0 }
Start-Sleep 1
Shot '환영'; Next $p
Shot '위치'; Next $p
Shot '옵션'; Next $p
Shot '설치 중'
Until '파일이 놓인다' { (Test-Path $exe) -and (Test-Path $menu.Replace('*', '`*')) } 180
Start-Sleep 2
Shot '마침'; Next $p
Until '설치 프로그램이 끝난다' { $p.Refresh(); $p.HasExited } 30
Until '뚝딱이 켜진다' { Get-Process Ttukttak -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0 } 40
Start-Sleep 4
Shot '첫 실행'
Next (Get-Process Ttukttak | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1)
Start-Sleep 1
Shot '처음 화면'
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
Check '시작하기를 누르면 자동 시작이 켜진다' ((Get-Item $run).GetValue('뚝딱') -match '--hidden')

Check '바탕화면 바로가기' (Test-Path $desktop)
Check '시작 메뉴 바로가기' (Test-Path $start)
Write-Host "바로가기 대상: $(LnkTarget $start)"
Check '바로가기가 뚝딱을 가리킨다' ((LnkTarget $start) -eq $exe)
$cmd = (Get-Item -LiteralPath "$menu\command").GetValue('')
Check '파일 오른쪽 클릭 메뉴' ($cmd -eq "`"$exe`" `"%1`"")
Check '폴더 오른쪽 클릭 메뉴' (Test-Path -LiteralPath $dirMenu)
$app = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object DisplayName -eq '뚝딱'
Check '앱 목록에 보인다' ($null -ne $app)
Write-Host "앱 목록: $($app.DisplayName) $($app.DisplayVersion), $([math]::Round($app.EstimatedSize / 1024)) MB, 지우기: $($app.UninstallString)"
Check '사용자 폴더에 설정이 생긴다' (Test-Path "$env:APPDATA\Ttukttak")

# ── 켜 둔 채로 다시 설치 ──
$note = "$env:APPDATA\Ttukttak\남겨 둘 파일.txt"
Set-Content $note '지우지 마세요'
Remove-Item $desktop
$q = Start-Process $Setup -ArgumentList '/S' -PassThru -Wait
Check '덮어 설치가 된다' ($q.ExitCode -eq 0 -and (Test-Path $exe))
Check '지운 바로가기를 되살리지 않는다' (-not (Test-Path $desktop))
Check '설정은 그대로 둔다' (Test-Path $note)
Check '오른쪽 클릭 메뉴가 남아 있다' (Test-Path -LiteralPath $menu)

# ── 자동 시작을 켜 둔 채로 지우기 ──
New-ItemProperty $run -Name '뚝딱' -Value "`"$exe`" --hidden" -Force | Out-Null
$un = $app.UninstallString -replace '^"([^"]+)".*', '$1'
Start-Process $un -ArgumentList '/currentuser'
# 지우는 프로그램은 자기 자신을 임시 폴더에 복사해 다시 켜진다
function Remover { Get-Process | Where-Object { $_.ProcessName -match '^(Un_|Uninstall)' -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1 }
Until '지우는 창이 뜬다' { $null -ne (Remover) } 30
Start-Sleep 2
Shot '지우기'; Next (Remover)
Start-Sleep 3
Shot '지우기 물음'; Next (Remover) # 기본은 [아니요]
Until '프로그램 파일이 사라진다' { -not (Test-Path $exe) } 60
Until '설치 폴더가 남지 않는다' { -not (Test-Path (Split-Path $exe)) } 20
Until '시작 메뉴에서 사라진다' { -not (Test-Path $start) } 20
Check '오른쪽 클릭 메뉴가 사라진다' (-not (Test-Path -LiteralPath $menu) -and -not (Test-Path -LiteralPath $dirMenu))
Check '자동 시작이 사라진다' ($null -eq (Get-Item $run).GetValue('뚝딱'))
Check '[아니요]를 고르면 메모와 설정이 남는다' (Test-Path $note)
Start-Sleep 2
Shot '지우기 끝'; Next (Remover)

# ── 묻지 않는 설치와 제거 ──
Start-Process $Setup -ArgumentList '/S' -Wait
Check '조용히 다시 설치된다' ((Test-Path $exe) -and (Test-Path $desktop) -and (Test-Path -LiteralPath $menu))
Start-Process $un -ArgumentList '/S', '/currentuser' -Wait
Until '조용히 지워진다' { -not (Test-Path $exe) -and -not (Test-Path $desktop) } 60
Check '조용히 지울 때는 메모와 설정을 남긴다' (Test-Path $note)
Write-Host '설치와 제거를 모두 확인했어요'
