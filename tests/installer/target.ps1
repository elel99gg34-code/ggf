# 창 다루기, 자동 클릭, 붙여넣기를 시험할 상대 창. 상태를 파일에 계속 적는다.
param([string]$State)
Add-Type -Name Dpi -Namespace T -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);'
[void][T.Dpi]::SetProcessDpiAwarenessContext([IntPtr]-4) # 배율과 상관없이 실제 픽셀 좌표를 쓴다
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$f = New-Object System.Windows.Forms.Form
$f.Text = '뚝딱 시험 상대'; $f.StartPosition = 'Manual'; $f.Location = '120,140'; $f.ClientSize = '420,260'
$t = New-Object System.Windows.Forms.TextBox; $t.Multiline = $true; $t.Location = '10,10'; $t.Size = '400,110'
$b = New-Object System.Windows.Forms.Button; $b.Text = '눌러요'; $b.Location = '10,140'; $b.Size = '200,90'
$script:clicks = 0
$b.Add_Click({ $script:clicks++ })
$f.Controls.AddRange(@($t, $b))
$timer = New-Object System.Windows.Forms.Timer; $timer.Interval = 80
$timer.Add_Tick({
  $c = $b.PointToScreen((New-Object System.Drawing.Point 100, 45)); $x = $t.PointToScreen((New-Object System.Drawing.Point 60, 40))
  $o = @{ clicks = $script:clicks; text = $t.Text; button = @($c.X, $c.Y); box = @($x.X, $x.Y); focused = [bool]$t.Focused } | ConvertTo-Json -Compress
  try { [IO.File]::WriteAllText($State, $o) } catch { }
})
$timer.Start()
[void]$f.ShowDialog()
