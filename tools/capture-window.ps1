# 截取指定标题的桌面窗口，用于验证真实 Tauri 窗口的渲染效果
# 用法（注意用 pwsh 运行，Windows PowerShell 5.1 会把无 BOM 的 UTF-8 脚本读成 ANSI）：
#   pwsh -File tools\capture-window.ps1 -Title "轻待办" -Out shots\real-main.png -Topmost
param(
    [string]$Title = '轻待办',
    [string]$Out = 'shots/real-main.png',
    [switch]$Topmost
)

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -Path (Join-Path $PSScriptRoot 'WinHelper.cs')

$root = [System.Windows.Automation.AutomationElement]::RootElement
$condition = New-Object System.Windows.Automation.PropertyCondition(
    [System.Windows.Automation.AutomationElement]::NameProperty, $Title)
$window = $root.FindFirst([System.Windows.Automation.TreeScope]::Children, $condition)

if ($null -eq $window) {
    Write-Error "未找到窗口: $Title"
    exit 1
}

$hwnd = [IntPtr]$window.Current.NativeWindowHandle
$wasTopmost = $false

if ($Topmost -and $hwnd -ne [IntPtr]::Zero) {
    [WinHelper]::SetWindowPos($hwnd, [WinHelper]::HWND_TOPMOST, 0, 0, 0, 0,
        ([WinHelper]::SWP_NOMOVE -bor [WinHelper]::SWP_NOSIZE -bor [WinHelper]::SWP_SHOWWINDOW)) | Out-Null
    [WinHelper]::SetForegroundWindow($hwnd) | Out-Null
    $wasTopmost = $true
} else {
    try { $window.SetFocus() } catch { }
}

Start-Sleep -Milliseconds 900

$rect = $window.Current.BoundingRectangle
$width = [int]$rect.Width
$height = [int]$rect.Height
if ($width -le 0 -or $height -le 0) {
    Write-Error "窗口尺寸异常: ${width}x${height}"
    exit 1
}

$dir = Split-Path -Parent $Out
if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
$full = Join-Path (Resolve-Path -LiteralPath $dir).Path (Split-Path -Leaf $Out)

$bmp = New-Object System.Drawing.Bitmap $width, $height
$gfx = [System.Drawing.Graphics]::FromImage($bmp)
$gfx.CopyFromScreen([int]$rect.X, [int]$rect.Y, 0, 0, $bmp.Size)
$bmp.Save($full, [System.Drawing.Imaging.ImageFormat]::Png)
$gfx.Dispose()
$bmp.Dispose()

if ($wasTopmost -and $hwnd -ne [IntPtr]::Zero) {
    [WinHelper]::SetWindowPos($hwnd, [WinHelper]::HWND_NOTOPMOST, 0, 0, 0, 0,
        ([WinHelper]::SWP_NOMOVE -bor [WinHelper]::SWP_NOSIZE)) | Out-Null
}

Write-Host "saved $full (${width}x${height} at $([int]$rect.X),$([int]$rect.Y))"
