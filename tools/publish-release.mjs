// 把仓库设为公开、加 topics、创建 release 并上传安装包
// 用法: node tools/publish-release.mjs <owner> <repo> <version> <assetPath>
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

const [owner, repo, version, assetPath] = process.argv.slice(2);
const token = process.env.GH_TOKEN_TMP;
if (!token) throw new Error('missing token');

const api = 'https://api.github.com';
const headers = {
  Authorization: `token ${token}`,
  'User-Agent': 'guozi-upload',
  Accept: 'application/vnd.github+json',
};

async function call(method, url, body, extraHeaders = {}) {
  const res = await fetch(url, {
    method,
    headers: { ...headers, 'Content-Type': 'application/json', ...extraHeaders },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* 非 JSON 响应 */
  }
  return { status: res.status, json, text };
}

// 1. 公开
const pub = await call('PATCH', `${api}/repos/${owner}/${repo}`, {
  private: false,
  description: '果子待办 · 轻量 Windows 桌面待办清单（Tauri 2 + React + SQLite）',
});
console.log('visibility ->', pub.status, 'private =', pub.json?.private);

// 2. topics
const topics = await call(
  'PUT',
  `${api}/repos/${owner}/${repo}/topics`,
  { names: ['tauri', 'react', 'typescript', 'sqlite', 'todo-app', 'windows', 'desktop-app', 'rust'] },
);
console.log('topics ->', topics.status, (topics.json?.names || []).join(','));

// 3. release
const notes = `首个可运行版本：轻量 Windows 桌面待办清单（Tauri 2 + React 19 + SQLite）。

### 亮点

- 全局 \`Alt+Space\` 快速记录，回车即存
- **桌面磁贴**：今日任务贴在桌面上，可切「总在最前」；单击完成、双击打开、拖动记住位置
- 多清单 + 标签、拖拽排序、搜索、撤销删除
- 到期提醒、托盘常驻、开机自启、每日备份、导出 JSON
- 6 种强调色、3 档界面密度、深色模式

### 安装

下载 \`果子待办_${version}_x64-setup.exe\`（约 1.95 MB，按用户安装、无需管理员权限）。

未做代码签名，首次运行 SmartScreen 会提示「更多信息 → 仍要运行」。

### 说明

- 依赖系统 WebView2（Windows 10 1803+ 一般已自带）
- 数据位置：\`%APPDATA%\\com.guozi.todo\\guozi.db\`，每日自动备份保留 7 份
`;

const rel = await call('POST', `${api}/repos/${owner}/${repo}/releases`, {
  tag_name: `v${version}`,
  target_commitish: 'main',
  name: `果子待办 v${version}`,
  body: notes,
  draft: false,
  prerelease: false,
});
console.log('release ->', rel.status, rel.json?.html_url);
if (rel.status !== 201) {
  console.log(rel.text.slice(0, 300));
  process.exit(1);
}

// 4. 上传安装包
const file = readFileSync(assetPath);
const name = basename(assetPath);
const uploadUrl = `https://uploads.github.com/repos/${owner}/${repo}/releases/${rel.json.id}/assets?name=${encodeURIComponent(name)}`;
const up = await fetch(uploadUrl, {
  method: 'POST',
  headers: {
    Authorization: `token ${token}`,
    'User-Agent': 'guozi-upload',
    'Content-Type': 'application/octet-stream',
    'Content-Length': String(file.length),
  },
  body: file,
  signal: AbortSignal.timeout(180000),
});
const upText = await up.text();
let upJson = null;
try {
  upJson = JSON.parse(upText);
} catch {
  /* ignore */
}
if (up.ok) {
  console.log('asset ->', up.status, upJson?.name, upJson?.size, 'bytes');
  console.log('download:', upJson?.browser_download_url);
} else {
  console.log('asset failed ->', up.status, upText.slice(0, 300));
}
