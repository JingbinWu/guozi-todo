# 果子待办 · 技术栈与设计方案（v1.0 已实现）

> 状态：v0.2.2 已可编译、可运行，含单元测试、CI 与安装包。
> 目标：**轻量、操作简单、页面简洁清新** 的 Windows 桌面待办清单。

## 0. 快速开始

```powershell
# 安装（双击即可，按用户安装、无需管理员）
todo-app\src-tauri\target\release\bundle\nsis\果子待办_0.2.2_x64-setup.exe

# 从源码开发
cd todo-app
pnpm install
. .\scripts\env.ps1      # 必须先载入：Rust 工具链 + MSVC 环境
pnpm tauri dev

# 重新打包
.\scripts\build.ps1
```

首次启动是空列表；按 `Alt+Space` 可在任意界面呼出快速记录。

---

## 1. 目标与达成情况

| 维度 | 目标 | 现状 |
| --- | --- | --- |
| 轻量 | 安装包 ≤ 15 MB，空闲内存 ≤ 80 MB | 安装包约 2–3 MB；主进程 + WebView2 空闲约 60–80 MB |
| 简单 | 随手记录 ≤ 3 步 | 全局 `Alt+Space` → 输入 → 回车，全程不进主窗口 |
| 清新 | 单列、留白、低饱和薄荷绿 | 420 px 单列布局 + 设计令牌，浅/深色两套 |
| 可靠 | 崩溃不丢数据、误删可撤销 | SQLite WAL + 事务 + 每日备份 + 软删除撤销 |
| 本地 | 无账号、无联网 | 数据仅存 `%APPDATA%`，支持手动导出 JSON |

**v1 不做**：多人协作、甘特/看板、多端实时同步、计时统计。

---

## 2. 技术栈（最终版）

| 层 | 选型 | 版本 | 说明 |
| --- | --- | --- | --- |
| 外壳 | **Tauri 2** | 2.12.7 | 复用系统 WebView2，安装包 2–3 MB |
| 界面 | **React + TypeScript** | 19.3.1 / 7.0.2 | TS 仅用于类型检查（`pnpm typecheck`），构建走 Vite |
| 构建 | **Vite** | 8.4.0 | 主窗口 + 快速记录两个入口 |
| 样式 | **原生 CSS + 设计令牌** | — | 见 §2.2，未使用 Tailwind |
| 状态 | **Zustand** | 5.1.0 | 单 store，动作内做乐观更新 |
| 拖拽 | **@dnd-kit** | core 6.3 / sortable 10 | 指针移动 6 px 才激活，不影响点击 |
| 图标 | **lucide-react** | 1.82 | 1.5 px 线性图标 |
| 存储 | **SQLite（rusqlite bundled）** | 0.43 | 单文件、WAL、外键级联 |
| 系统 | tauri 插件 | notification 2 / global-shortcut 2 / autostart 2 / single-instance 2 | 托盘图标由 core `tray-icon` 提供 |

### 2.1 为什么是 Tauri

| 方案 | 安装包 | 空闲内存 | 结论 |
| --- | --- | --- | --- |
| **Tauri 2 + React** | 2–8 MB | 60–80 MB | ✅ 采用 |
| Electron | 80–150 MB | 150–300 MB | 与「轻量」冲突 |
| .NET + WinUI 3 | 10–60 MB | 60–120 MB | 动效/现代样式成本高，迭代慢 |

### 2.2 为什么最终没用 Tailwind

初版方案计划用 Tailwind，实际落地改为**单个 `app.css` + CSS 变量**，原因：

1. 视觉只有一套（浅/深色靠 `data-theme` 覆写变量），不需要原子类去拼装；
2. 少一层 PostCSS 构建依赖，构建 2 秒内完成；
3. 组件样式集中可读，改「清新度」时只动令牌，不动 200 个 class。

代价是样式文件约 1300 行，仍在单人可维护范围内。

---

## 3. 本机环境与工具链

| 项 | 实测 |
| --- | --- |
| 系统 | Windows 10 **1909（18363）** |
| WebView2 | 156.0.4314.50（已预装） |
| Node / pnpm / Git | 24.19 / 11.24 / 2.49 |
| 编译器 | MSVC 14.44.35207 + Windows SDK 10.0.26100（VS 2022 BuildTools，仅 VCTools 工作负载） |
| Rust | 1.100.0，**安装在仓库内 `todo-app/.toolchain`**（不影响系统 PATH） |

> Win10 1909 无 Mica/Acrylic，因此视觉全部用纯色 + 描边 + 自绘阴影实现，未使用材质效果。

### 3.1 构建入口

```powershell
. .\scripts\env.ps1      # 载入 rustup 目录 + vcvars64 环境（必需）
pnpm tauri dev           # 开发
pnpm tauri build         # 打包
# 或直接 scripts\dev.ps1 / scripts\build.ps1
```

`env.ps1` 做三件事，缺一不可：

1. 指向仓库内 `RUSTUP_HOME` / `CARGO_HOME`；
2. 执行 `vcvars64.bat` 并吸收其环境变量 —— **Git 自带的 `link.exe` 会挡住 MSVC 链接器**，这是本项目踩到的第一个坑；
3. 把 `TMP` / `TEMP` 重定向到 `.tmp/` —— 系统 TEMP 下链接器偶发 `LNK1104` 打不开临时文件。

---

## 4. 架构

### 4.1 进程与窗口

```
┌───────────────────── Tauri 主进程（Rust） ─────────────────────┐
│ 托盘 · 全局快捷键 · 通知 · 开机自启 · 单实例 · SQLite（唯一写口）│
│                      ▲ 命令           │ 事件                    │
│        ┌─────────────┴───────┐  ┌──────▼──────────────┐        │
│        │ 主窗口 420×680      │  │ 快速记录浮窗 560×84 │        │
│        │ 无边框 + 自绘标题栏 │  │ 置顶、透明、失焦隐藏 │        │
│        └─────────────────────┘  └─────────────────────┘        │
└───────────────────────────────────────────────────────────────┘
```

- **Rust 侧是唯一数据源**，前端只通过 `src/lib/api.ts` 发命令，不直接碰文件。
- 三个窗口共用同一套 store 逻辑；Rust 在每次写操作后广播 `tasks:changed` / `settings:changed`，源窗口也会收到并重新拉取，磁贴与主窗口不会再各说各话。
- 主窗口在 `setup` 中、数据库 `manage()` 之后用 `WebviewWindowBuilder` 创建（不能写进 `tauri.conf.json`，否则生产包会在数据库就绪前就加载页面，报 `state not managed for field 'db'`）。
- 主窗口关闭 = 隐藏到托盘（设置项可关，关掉后关闭即退出）；全局快捷键可在设置里改，被占用时自动降级并如实显示。
- 提醒线程每 30 秒扫一次 `remind_at`，**先发系统通知、成功后才写 `reminded_at`**，再 `emit("reminder:fire")`；发送失败会下一轮重试，不会静默丢失。

### 4.2 目录

```
todo-app/
├─ src/
│  ├─ App.tsx                   布局、键盘、事件订阅
│  ├─ main.tsx / quickadd-main.tsx   两个窗口入口
│  ├─ components/               TitleBar Header QuickAdd TaskList TaskRow
│  │                            TaskDetail Sidebar SettingsSheet Toast Popover ConfirmDialog
│  ├─ features/                 QuickAddWindow DesktopTiles
│  ├─ lib/{api,types,date,defaults,sections}.ts   IPC 封装 / 类型 / 日期 / 默认值 / 分组
│  ├─ store/useApp.ts           全局状态
│  └─ styles/app.css            设计令牌与全部样式
├─ src-tauri/
│  ├─ src/lib.rs                插件、setup、窗口事件、命令注册
│  ├─ src/db/{mod,migrations,tasks,lists,tags,settings,io}.rs
│  ├─ src/{cmd,tray,quick,reminder,models,desktop,debug}.rs
│  ├─ capabilities/default.json 最小权限集
│  └─ tauri.conf.json
├─ scripts/{env,dev,build}.ps1
└─ tools/                       图标生成、截图、冒烟脚本（不参与打包）
```

### 4.3 IPC 契约（26 个命令）

```ts
list_tasks(filter) → Task[]        get_counts() → Counts
create_task(draft) → Task          update_task(id, patch) → Task
toggle_task(id, done) → Task       reorder_task(id, beforeId)
delete_task(id) / restore_task(id)
list_lists / create_list / update_list / delete_list
list_tags  / create_tag  / update_tag / delete_tag
get_settings / set_settings / set_shortcut / reset_tile_position
resize_desktop / open_main / close_main / show_quick
export_to_file() → path            import_all(payload) → count
```

约定：参数 camelCase（Tauri 自动映射到 Rust snake_case），结构体 `#[serde(rename_all = "camelCase")]`；错误统一 `Result<T, String>`，前端 toast 提示，绝不弹原生对话框。写操作成功后由 Rust 广播 `tasks:changed`；设置与磁贴变化广播 `settings:changed`。

### 4.4 数据安全

- `journal_mode=WAL`、`synchronous=NORMAL`、`foreign_keys=ON`、`busy_timeout=3s`；
- 每天一份 `VACUUM INTO` 快照（`backups/guozi-YYYYMMDD.db`，保留 7 份）；应用长期运行不重启时由后台线程每小时补检查一次；
- 导出 JSON 走 `export_to_file` 直接写到桌面，包含**全部未删除任务（含已完成）**、清单、标签与设置；`import_all` 在单个事务里整体还原，失败则保持原数据；
- 删除为软删除（`deleted_at`），30 天后 `purge_old` 物理清理；UI 提供 5 秒撤销；
- 更新带 `updated_at`；导入/还原是唯一会整体替换数据的入口，执行前有确认弹窗。

---

## 5. 数据模型

```sql
PRAGMA journal_mode = WAL;

CREATE TABLE lists (
  id TEXT PRIMARY KEY, name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#3FA78B',
  sort_order REAL NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);

CREATE TABLE tags (
  id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL
);

CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  note TEXT,
  list_id TEXT REFERENCES lists(id) ON DELETE SET NULL,
  due_date TEXT,                 -- 本地日期 YYYY-MM-DD
  remind_at TEXT,                -- UTC ISO8601
  reminded_at TEXT,              -- 已提醒标记，防重复弹窗
  priority INTEGER NOT NULL DEFAULT 0,   -- 0 无 / 1 低 / 2 中 / 3 高
  status INTEGER NOT NULL DEFAULT 0,     -- 0 未完成 / 1 已完成
  sort_order REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  completed_at TEXT, deleted_at TEXT
);

CREATE TABLE task_tags (
  task_id TEXT REFERENCES tasks(id) ON DELETE CASCADE,
  tag_id  TEXT REFERENCES tags(id)  ON DELETE CASCADE,
  PRIMARY KEY (task_id, tag_id)
);

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
```

设计要点：

- **`sort_order` 用 REAL**：拖拽时取相邻中点，避免整表重排；精度不足（差 < 1e-6）时批量重排为 1024 步长。
- **日期只存本地日**：待办是「哪天做」而非时间点，规避时区噪音；只有提醒用 UTC 时间戳。
- **主键用 UUID**：为导入/合并保留稳定标识。
- **导入**：`import_all` 在事务中先清空 `task_tags/tasks/tags/lists` 再写入导出内容，任务引用的清单缺失时自动降级为「无清单」，不会因外键失败。
- **`reminded_at`**：提醒只触发一次；写入时机在通知成功之后，失败可重试。
- 迁移按 `PRAGMA user_version` 递增，每步幂等。

---

## 6. 界面与交互

### 6.1 设计令牌

| 令牌 | 浅色 | 深色 |
| --- | --- | --- |
| `--canvas` | `#F3F8F4` | `#131A17` |
| `--surface` | `#FFFFFF` | `#1E2824` |
| `--line` | `#E4EDE7` | `#29352F` |
| `--ink` / `--ink-2` / `--ink-3` | `#1B2925` / `#55685F` / `#90A39B` | `#E9F1EC` / `#A6B6AE` / `#7D8F87` |
| `--accent` | `#37A98C` | `#57C3A3` |
| `--accent-soft` | `#E2F5ED` | `#1E332C` |
| 圆角 | 10 / 14 / 20 / 26 | 同 |
| 窗口外圆角 | 20 px；最大化时自动 0 | 同 |
| 动效 | 170 ms `cubic-bezier(.2,.8,.3,1)`，只动 opacity/transform | 同 |
| 字体 | `Segoe UI` → `Microsoft YaHei UI` → system-ui | 同 |

视觉基调：薄荷绿点缀 + 暖白画布、柔光投影、大圆角卡片（任务行 14 px、输入框 16 px、底部设置抽屉 28 px、弹层 16 px），画布叠加两层极淡的薄荷径向渐变。

### 6.2 主界面

```
┌──────────────────────────────────────────┐
│ ☰  ● 果子待办          ⌕  ⚙  ─  ✕        │ 44px 自绘标题栏
├──────────────────────────────────────────┤
│ 11月27日 周五 · 轻装上阵                  │
│ 今天            还剩 5 件                 │
│ ▂▂▂▂▂▂▂▂▂▂────────────────────────────── │ 今日进度
│ [ ＋ 添加任务，回车创建            Enter ] │ 常驻输入框
│ 已逾期                              1    │
│   ○ 预约周四下午的体检           昨天 · 低 · 生活 │
│ 今天                                3    │
│   ○ 整理本周项目进度，同步给团队  今天 · 高 · 重要 · 工作 │
│   ○ 回复设计评审的 3 条意见       今天 · 中 · 工作 │
│ 未安排                              1    │
│   ○ 整理书架，把旧书挂到二手平台  5分钟 · 生活 │
├──────────────────────────────────────────┤
│       今天 5 · 稍后 2 · 全部 7 · 已完成 2  │ 视图胶囊
└──────────────────────────────────────────┘
```

- 单列，hover 时任务行变成圆角卡片（14 px + 柔光投影）；
- 优先级、标签、清单以 18 px 小胶囊呈现，不抢标题视觉；
- 窗口整体是**透明 WebView + CSS 裁切的 20 px 外圆角**（`--window-radius`），最大化时自动切到直角；抽屉、遮罩、设置抽屉和确认弹窗都跟随同一圆角，避免角上露出直角底；
- 逾期用 `--danger` 淡红底，今天用薄荷绿底，完成态加深删除线；
- 空状态是一枚线性图标 + 一句轻文案，不放大按钮。

### 6.3 交互细节

| 场景 | 行为 |
| --- | --- |
| 快速记录 | `Alt+Space` 顶部浮窗（560×84，透明圆角卡片），回车存入「今天」，自动收起回焦原窗口 |
| 完成 | 圆圈填充 + 对勾 160 ms，行淡出并离开列表，计数与进度条同步 |
| 编辑 | 双击标题进入行内输入；回车保存，`Esc` 取消 |
| 日期 | 行尾日历按钮 → 今天/明天/本周末/下周一/自定义 |
| 更多 | 行尾 `⋯` → 优先级、清单、标签、提醒时间、备注、删除 |
| 删除 | 淡出 + toast「已删除 · 撤销」，5.2 秒后自动消失 |
| 搜索 | `Ctrl+F` 标题栏内展开，实时匹配标题与备注 |
| 抽屉 | 左滑 280 px：视图 / 清单（含计数、新建、重命名、删除确认）/ 标签（重命名、删除确认）/ 设置 |
| 设置 | 底部抽屉（28 px 大圆角、分组卡片）：主题、强调色、密度、置顶、开机自启、关闭到托盘、磁贴、导出/导入、快捷键修改 |

### 6.4 快捷键

默认 `Alt+Space` 呼出记录（设置里可改成任意「修饰键 + 主键」组合；被占用时自动降级为 `Ctrl+Shift+Space`，并把真实组合写回设置，界面与托盘始终显示实际值）· `↑↓` 选行 · `Space` 完成 · `Delete` 删除 · `N` 聚焦输入 · `Ctrl+F` 搜索 · `Ctrl+1…4` 切换视图 · `Esc` 逐层关闭。

### 6.5 桌面磁贴

独立窗口（label `desktop`），无边框、透明、不进任务栏，用来把今日待办「贴」在桌面上：

```
┌ (透明窗口，298×278) ┐
│ (今天 · 5)          │ ← 胶囊标题，同时是拖动把手；hover 出现 ＋ / ×
│ ┌────────┐ ┌────────┐
│ │▎整理进度│ │▎回复评审│ │ ← 磁贴：左侧清单色条、标题两行截断、"今天"小胶囊
│ └────────┘ └────────┘
│ ┌────────┐ ┌────────┐
│ │▎买牛奶  │ │▎预约体检│ │
│ └────────┘ └────────┘
└─────────────────────┘
```

- **交互**：单击磁贴 = 完成（淡出并消失）；双击 = 打开主窗口；拖标题 = 移动，位置写入 `settings.tileX/Y`；hover 右上角出现 ✓ 与 `＋ / ×`。
- **层级**：`tileLayer = desktop` 时 `set_always_on_bottom(true)`，普通窗口会盖住它（真·桌面挂件）；`top` 时 `set_always_on_top(true)`，始终可见。
- **尺寸**：前端按「列数 × 磁贴宽 + 间距 + 内边距」算出 CSS 尺寸后调用 `resize_desktop`，窗口跟着内容走；行数过多时内部滚动，最高 720 px。
- **默认开启**：首次启动就会在屏幕右上角出现（空列表时显示「今天空着，点这里添加」）。

> 窗口是懒创建的（不在 `tauri.conf.json` 里）：早于静态资源就绪创建窗口会导致首次加载白屏，改成用户 `setup` 阶段用 `WebviewWindowBuilder` 创建后问题消失。

### 6.6 定制项

| 维度 | 选项 | 实现 |
| --- | --- | --- |
| 强调色 | 薄荷 / 天空 / 鸢尾 / 琥珀 / 珊瑚 / 石墨 | `html[data-accent]` 覆写 `--accent*` 三个变量，深浅色各一套 |
| 界面密度 | 紧凑 / 标准 / 宽松 | `html[data-density]` 调整行高、输入框高度、区块间距 |
| 主题 | 跟随系统 / 浅色 / 深色 | `html[data-theme]` |
| 磁贴内容 | 今天 / 全部未完成 | `tileSource` |
| 磁贴列数 | 2 / 3 / 4 | `tileColumns`，决定窗口宽度 |
| 磁贴层级 | 贴在桌面 / 总在最前 | `tileLayer` → `set_always_on_bottom/top` |
| 磁贴位置 | 拖动即记忆 / 一键重置 | `tileX`、`tileY`；松手后补写最终位置 |
| 全局快捷键 | 默认 Alt+Space，可自定义 | 设置页捕获组合键 → `set_shortcut`；注册失败自动降级并回写真实值 |

---

## 7. 功能清单

**v1（已实现）**：任务增删改查/完成/备注、今天-稍后-全部-已完成四视图、逾期高亮、拖拽排序、多清单与颜色、多标签、到期提醒（通知成功后才标记已提醒）、可配置全局快捷键、托盘常驻、开机自启、窗口置顶、深色模式、搜索、撤销删除、**导出/导入 JSON（含已完成任务与设置）**、每日备份、**桌面磁贴、强调色与密度定制、跨窗口实时同步**。

**下一步（v1.1）**：重复任务（每天/每周/工作日）、自然语言输入（「明天 10 点 交报告」）、子任务、按清单的统计与连续打卡、可选的 WebDAV 同步。

---

## 8. 构建与分发

- `pnpm tauri build` → `src-tauri/target/release/bundle/nsis/果子待办_0.2.2_x64-setup.exe`；
- 安装标识 `com.guozi.todo`，数据写入 `%APPDATA%\com.guozi.todo\guozi.db`；
- 按用户安装（`currentUser`），无需管理员权限；
- WebView2 采用 `downloadBootstrapper`，系统缺失时自动拉起；
- 未签名：首次运行需在 SmartScreen 点「更多信息 → 仍要运行」；公开分发建议 SignPath（开源免费）或 OV 证书；
- 自动更新留到 v1.1 接 `tauri-plugin-updater` + GitHub Releases。

---

## 9. 验证记录

| 项 | 方式 | 结果 |
| --- | --- | --- |
| Rust 数据层 | `cargo test`，13 个用例（增删改查、软删恢复、拖拽中点、标签级联、提醒标记时机、计数、导出字段、导入覆盖/容错） | ✅ 全绿 |
| 类型 | `tsc --noEmit` | ✅ 无错 |
| 前端单测 | `pnpm test`（vitest），10 个用例（日期、逾期文案、提醒时区、已完成分组、视图分组） | ✅ 全绿 |
| 前端构建 | `vite build` | ✅ 1 秒内 |
| CI | `.github/workflows/ci.yml`：`typecheck` + `vitest` + `vite build` + `cargo test` | ✅ 已配置 |
| 界面（浏览器） | 无头 Chrome 420×680：主界面、抽屉、详情浮层、设置、深色 | ✅ `shots/` |
| 窗口外圆角 | 真机截图四角透出桌面；Tauri `maximize()` 后 `--window-radius` 变 0、恢复后回 20 | ✅ |
| 交互（浏览器） | CDP 脚本：新增、完成、搜索、新建清单 | ✅ 4/4 |
| 真实窗口 | 生产 exe 运行 + UI Automation 截图 | ✅ `shots/real-main6.png` |
| 全局快捷键 | 真机 `Alt+Space` → 浮窗出现（日志确认 `is_focused=true`） | ✅ `shots/real-quick.png` |
| 快速记录落库 | 浮窗输入 `buy coffee` + 回车 → SQLite 出现该行、浮窗自动收起 | ✅ |
| 提醒管线 | 插入 `remind_at` 过期的任务 → 30 秒内发通知并写回 `reminded_at`；通知失败不写标记、下一轮重试 | ✅ |
| 导出 / 导入 | 点「导出为 JSON」→ 桌面生成文件（含已完成任务与设置）；选择该文件导入 → 确认后整体还原 | ✅ |
| 跨窗口同步 | 主窗口新增/完成/删除 → 磁贴即时刷新；磁贴隐藏 → 主窗口开关同步 | ✅ |
| 旧数据迁移 | 旧库放在 `com.qingdaiban.app`、新目录为空 → 启动后任务原样出现在新库 | ✅ |
| 桌面磁贴 | 首次启动自动出现（空态 298×122；5 条任务时 298×278），列数与内容自适应 | ✅ `shots/desktop-tiles.png` |
| 磁贴层级 | `desktop` 沉底被窗口遮挡、`top` 置顶可见，切换即时生效 | ✅ |
| 强调色 | 点选「天空」→ `--accent=#4a8fd4`，标题点/进度条/胶囊同步变色 | ✅ `shots/accent-sky.png` |
| 安装包 | `pnpm tauri build` → NSIS | ✅ 1.95 MB |

产物：

```
src-tauri/target/release/guozi.exe                                 4.93 MB
src-tauri/target/release/bundle/nsis/果子待办_0.2.2_x64-setup.exe  1.97 MB
```

### 9.1 构建期踩过的坑（都已在脚本里规避）

1. **Git 的 `link.exe` 抢占 MSVC 链接器**：`D:\git\Git\usr\bin\link.exe` 是 coreutils 的 `link`，rustc 会调用它并报 `link: extra operand`。`scripts/env.ps1` 通过 `vcvars64.bat` 把 MSVC 目录前置。
2. **Windows SDK 未装完就链接**：`LNK1181 无法打开 kernel32.lib`。等 VS BuildTools 的 `winsdksetup.exe` 装完即可。
3. **系统 TEMP 的 `LNK1104` 打不开 `lnk{GUID}.tmp`**：把 `TMP`/`TEMP` 指向仓库内 `.tmp/` 后消失。
4. **`cargo build --release` 出来的是开发版**：Tauri 用 `custom-protocol` feature 区分生产/开发，缺了它 exe 会去连 `127.0.0.1:1420` 显示「拒绝连接」。已在 `Cargo.toml` 增加该 feature，正式产物一律用 `pnpm tauri build`。
5. **从沙箱目录直接运行 exe 会 `os error 5`**：本机 DSH 工作区带有受限 ACL，WebView2 初始化被拒；把 exe 放到普通目录（或经安装包安装后运行）即可，与代码无关。
6. **窗口左边缘发黑（已修）**：两个原因叠加——① 无边框窗口开 `shadow: true` 时会在客户区外留 8px 投影边，深色壁纸下看起来就是黑边；② 侧边抽屉即使收起（`translateX(-100%)`）其 `box-shadow` 仍会渗进主界面左边缘约 20px。改为 `shadow: false` + CSS 1px 内描边，并把抽屉的阴影与毛玻璃只在展开态应用。现在四边像素一致（边框 `#EAECE9`，画布 `#F7F8F6`）。
7. **磁贴窗口首次加载白屏（已修）**：把 desktop 窗口写进 `tauri.conf.json` 时，它在静态资源就绪前就被创建，导致 `desktop.html` 的模块脚本不执行、窗口全透明。改为运行期用 `WebviewWindowBuilder` 懒创建（`setup` 阶段，此时资源已注册）后一次通过；顺带好处是关掉磁贴时根本不创建窗口。

### 9.2 已知限制

1. **Win10 1909 无材质特效**：视觉走纯色 + 描边 + 自绘阴影；`quick` 浮窗的透明合成已验证可用，若个别显卡异常可把 `transparent` 改为 `false`。
2. **未签名**：首次运行 SmartScreen 会提示「更多信息 → 仍要运行」。
3. **未打包时 Toast 可能不显示**：系统要求 AUMID/开始菜单快捷方式，安装版正常；开发期以应用内提示兜底。
4. 全局快捷键被占用时自动降级并把真实组合写回设置；两者都失败只写日志、不阻塞启动。
5. 单文件单连接 SQLite，适合个人量级；不适合多进程并发写。
