# 打包发布版（NSIS 安装包）
# 产物：src-tauri\target\release\bundle\nsis\*.exe
. (Join-Path $PSScriptRoot 'env.ps1')
Set-Location (Join-Path $PSScriptRoot '..')
pnpm tauri build
