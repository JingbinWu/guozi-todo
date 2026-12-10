# 设置构建环境。
# 优先使用仓库自带的 .toolchain；没有时回退到用户目录的 Rust 工具链（rustup 默认安装位置）。
# 用法： . .\scripts\env.ps1
$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$toolchain = Join-Path $repoRoot '.toolchain'

if ((Test-Path (Join-Path $toolchain 'cargo\bin\cargo.exe')) -or (Test-Path (Join-Path $toolchain 'rustup\toolchains'))) {
    $env:RUSTUP_HOME = Join-Path $toolchain 'rustup'
    $env:CARGO_HOME = Join-Path $toolchain 'cargo'
} else {
    # 仓库没有附带工具链（.toolchain 被 .gitignore 忽略），用本机 rustup 安装位置
    $env:RUSTUP_HOME = Join-Path $env:USERPROFILE '.rustup'
    $env:CARGO_HOME = Join-Path $env:USERPROFILE '.cargo'
}

if ($env:PATH -notlike "*$env:CARGO_HOME\bin*") {
    $env:PATH = "$env:CARGO_HOME\bin;$env:PATH"
}

# 没有全局 pnpm 时用 corepack 垫片，这样 tauri 的 beforeDevCommand（pnpm dev）也能正常工作
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
    if (Get-Command corepack -ErrorAction SilentlyContinue) {
        $shimDir = Join-Path $repoRoot '.tmp\bin'
        New-Item -ItemType Directory -Force -Path $shimDir | Out-Null
        Set-Content -Path (Join-Path $shimDir 'pnpm.cmd') -Value "@echo off`r`ncorepack pnpm %*" -Encoding ASCII
        $env:PATH = "$shimDir;$env:PATH"
        Write-Host "pnpm        = $shimDir\pnpm.cmd (via corepack)"
    }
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
try { cargo --version } catch { Write-Warning '未找到 cargo：请安装 Rust，或把 .toolchain 放回仓库' }
