// 修正 release 附件名：Windows 控制台会把中文参数变成 ?，这里改用纯 ASCII 名重新上传
// 用法: node tools/fix-release-asset.mjs <owner> <repo> <tag> <assetPath>
import { readFileSync } from 'node:fs';

const [owner, repo, tag, assetPath] = process.argv.slice(2);
const token = process.env.GH_TOKEN_TMP;
if (!token) throw new Error('missing token');

const headers = {
  Authorization: `token ${token}`,
  'User-Agent': 'guozi-upload',
  Accept: 'application/vnd.github+json',
};
const api = 'https://api.github.com';

const relRes = await fetch(`${api}/repos/${owner}/${repo}/releases/tags/${tag}`, { headers });
const rel = await relRes.json();
console.log('release', relRes.status, rel.id, rel.tag_name);

for (const asset of rel.assets ?? []) {
  const del = await fetch(`${api}/repos/${owner}/${repo}/releases/assets/${asset.id}`, {
    method: 'DELETE',
    headers,
  });
  console.log('deleted asset', asset.name, '->', del.status);
}

const file = readFileSync(assetPath);
const version = tag.replace(/^v/, '');
const name = `guozi-todo_${version}_x64-setup.exe`;

const up = await fetch(
  `https://uploads.github.com/repos/${owner}/${repo}/releases/${rel.id}/assets?name=${encodeURIComponent(name)}`,
  {
    method: 'POST',
    headers: {
      Authorization: `token ${token}`,
      'User-Agent': 'guozi-upload',
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(file.length),
    },
    body: file,
    signal: AbortSignal.timeout(180000),
  },
);
const upJson = await up.json().catch(() => null);
console.log('upload ->', up.status, upJson?.name, upJson?.size);
console.log('download:', upJson?.browser_download_url);

const noteBody = `首个可运行版本：轻量 Windows 桌面待办清单（Tauri 2 + React 19 + SQLite）。

### 亮点

- 全局 \`Alt+Space\` 快速记录，回车即存
- **桌面磁贴**：今日任务贴在桌面上，可切「总在最前」；单击完成、双击打开、拖动记住位置
- 多清单 + 标签、拖拽排序、搜索、撤销删除
- 到期提醒、托盘常驻、开机自启、每日备份、导出 JSON
- 6 种强调色、3 档界面密度、深色模式

### 安装

下载 \`${name}\`（约 1.95 MB，按用户安装、无需管理员权限）。安装后开始菜单里叫「果子待办」。

未做代码签名，首次运行 SmartScreen 会提示「更多信息 → 仍要运行」。

### 说明

- 依赖系统 WebView2（Windows 10 1803+ 一般已自带）
- 数据位置：\`%APPDATA%\\com.guozi.todo\\guozi.db\`，每日自动备份保留 7 份
`;

const patch = await fetch(`${api}/repos/${owner}/${repo}/releases/${rel.id}`, {
  method: 'PATCH',
  headers: { ...headers, 'Content-Type': 'application/json' },
  body: JSON.stringify({ body: noteBody }),
});
console.log('notes updated ->', patch.status);
