# 桌面端开发（热更新）
. (Join-Path $PSScriptRoot 'env.ps1')
Set-Location (Join-Path $PSScriptRoot '..')
pnpm tauri dev
