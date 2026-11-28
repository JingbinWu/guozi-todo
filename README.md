# 果子待办 · Guozi

轻量、简洁的 Windows 桌面待办清单。本地优先，数据只存在你自己的电脑上。

- **外壳**：Tauri 2（Rust）+ 系统 WebView2
- **界面**：React 19 + TypeScript + Vite + 原生 CSS 设计令牌
- **数据**：SQLite（单文件、WAL、每日自动备份）
- **体积**：安装包约 1.9 MB，空闲内存约 60 MB

## 下载

[**最新安装包（Releases）**](https://github.com/JingbinWu/guozi-todo/releases/latest) —— `guozi-todo_0.1.0_x64-setup.exe`，约 1.95 MB，按用户安装、无需管理员权限。

> 未做代码签名，首次运行 SmartScreen 会提示「更多信息 → 仍要运行」。

## 截图

| 主界面 | 桌面磁贴 |
| --- | --- |
| ![主界面](shots/main.png) | ![桌面磁贴](shots/desktop-tiles.png) |

| 任务详情 | 设置与定制 |
| --- | --- |
| ![任务详情](shots/detail.png) | ![设置](shots/settings.png) |

> 另一套强调色与深色模式见 `shots/accent-sky.png`、`shots/dark.png`。

## 功能

| 能力 | 说明 |
| --- | --- |
| 快速记录 | 任意界面按 `Alt+Space` 呼出顶部输入条，回车即存为「今天」 |
| 多清单 | 工作 / 生活 / 学习…自定义清单与颜色，抽屉里切换 |
| 标签 | 给任务打多个标签，按标签筛选 |
| 视图 | 今天（含逾期、未安排）、稍后、全部、已完成 |
| 提醒 | 为任务设置时间点，到点弹系统通知 |
| 操作 | 拖拽排序、双击改名、搜索、撤销删除、快捷键全流程 |
| 桌面磁贴 | 今日任务以磁贴贴在桌面上（可切「总在最前」），单击完成、双击打开主窗口、拖动记住位置 |
| 定制 | 6 种强调色、3 档界面密度、深浅色、磁贴内容/列数/层级 |
| 外观 | 浅色 / 深色 / 跟随系统，窗口置顶，关闭到托盘 |
| 数据 | 开机自启、导出 JSON 到桌面、每日自动备份（保留 7 份） |

## 开发

```powershell
# 依赖（Node 20+、pnpm、Rust 1.77+、MSVC Build Tools）
pnpm install

# 重要：必须先载入环境（仓库内 Rust 工具链 + MSVC vcvars）
. .\scripts\env.ps1

# 只跑界面（浏览器预览，使用内存态假数据）
pnpm dev

# 桌面端热更新
pnpm tauri dev

# 打包安装程序 -> src-tauri/target/release/bundle/nsis/
pnpm tauri build        # 或 .\scripts\build.ps1
```

> 不要用 `cargo build --release` 直接出包：Tauri 依赖 `custom-protocol` feature 区分生产/开发，
> 缺了它 exe 会去连 `127.0.0.1:1420`，界面上会看到「拒绝连接」。请始终走 `pnpm tauri build`。

首次运行 `pnpm tauri dev` 会编译 Rust 依赖，约 3–8 分钟；之后增量编译在 10 秒内。

### 目录

```
src/                 React 界面（main.tsx 主窗口 / quickadd-main.tsx 快速记录窗口）
src/lib/api.ts       IPC 封装 + 浏览器预览用的内存后端
src/store/useApp.ts  全局状态（zustand）
src-tauri/src/db/    SQLite 仓储与迁移（含单元测试）
src-tauri/src/cmd.rs 暴露给前端的命令
src-tauri/src/      托盘、全局快捷键、提醒、窗口事件
```

## 数据位置

```
%APPDATA%\com.guozi.todo\guozi.db     主数据库
%APPDATA%\com.guozi.todo\backups\     每日备份（保留 7 份）
%APPDATA%\com.guozi.todo\debug.log    快捷键/窗口诊断日志
```

导出文件写到桌面：`果子待办-导出-yyyyMMdd-HHmm.json`。

> 从旧版「轻待办」升级：首次运行且新库不存在时，会自动把 `com.qingdaiban.app\qingdaiban.db` 复制过来。

## 快捷键

| 按键 | 动作 |
| --- | --- |
| `Alt+Space` | 全局呼出快速记录（被占用时自动降级为 `Ctrl+Shift+Space`） |
| `↑` `↓` | 选择任务 |
| `Space` | 完成 / 取消完成 |
| `Delete` | 删除（可撤销） |
| `N` | 聚焦添加框 |
| `Ctrl+F` | 搜索 |
| `Ctrl+1…4` | 今天 / 稍后 / 全部 / 已完成 |
| `Esc` | 关闭浮层、退出搜索、取消选择 |

## 冒烟清单

1. 添加任务 → 回车 → 出现在「今天」，重启应用后仍在
2. 勾选完成 → 从列表消失 → 「已完成」可见
3. 抽屉新建清单 → 在清单下加任务 → 顶部标题变为清单名
4. 给任务加标签 → 抽屉点标签 → 只剩该标签任务
5. 双击任务改名、拖拽排序、删除后点「撤销」
6. `Alt+Space` 输入回车 → 主窗口出现该任务
7. 设提醒为 1 分钟后 → 到点弹系统通知
8. 关闭窗口 → 托盘仍在 → 左键恢复
9. 切换深色主题、设置置顶、导出 JSON 到桌面
