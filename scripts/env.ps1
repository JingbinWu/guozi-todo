# 设置构建环境：仓库内自带的 Rust 工具链 + MSVC/Windows SDK 编译环境
# 用法： . .\scripts\env.ps1
$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$toolchain = Join-Path $repoRoot '.toolchain'

$env:RUSTUP_HOME = Join-Path $toolchain 'rustup'
$env:CARGO_HOME = Join-Path $toolchain 'cargo'

if ($env:PATH -notlike "*$env:CARGO_HOME\bin*") {
    $env:PATH = "$env:CARGO_HOME\bin;$env:PATH"
}

# 链接器的临时目录固定到仓库内，避免系统 TEMP 的偶发锁冲突
$buildTemp = Join-Path $repoRoot '.tmp'
New-Item -ItemType Directory -Force -Path $buildTemp | Out-Null
$env:TMP = $buildTemp
$env:TEMP = $buildTemp

# Git 自带的 link.exe 会遮挡 MSVC 链接器，必须先载入 vcvars 环境
$vsPath = $null
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
if (Test-Path $vswhere) {
    $vsPath = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
}
if (-not $vsPath) {
    $candidate = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\2022\BuildTools'
    if (Test-Path $candidate) { $vsPath = $candidate }
}
if ($vsPath) {
    $vcvars = Join-Path $vsPath 'VC\Auxiliary\Build\vcvars64.bat'
    if (Test-Path $vcvars) {
        cmd /c "`"$vcvars`" >nul && set" | ForEach-Object {
            if ($_ -match '^([^=]+)=(.*)$') {
                $name = $matches[1]
                if ($name -notmatch '^(=C:|=ExitCode|PROMPT)') {
                    Set-Item -Path "env:$name" -Value $matches[2] -ErrorAction SilentlyContinue
                }
            }
        }
    }
}

Write-Host "RUSTUP_HOME = $env:RUSTUP_HOME"
Write-Host "CARGO_HOME  = $env:CARGO_HOME"
$linkCmd = (Get-Command link.exe -ErrorAction SilentlyContinue).Source
Write-Host "link.exe    = $linkCmd"
try { cargo --version } catch { Write-Warning '未找到 cargo' }
