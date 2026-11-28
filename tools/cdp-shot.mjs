// 对指定 WebView 页面截图（不受窗口遮挡影响）
// 用法: node tools/cdp-shot.mjs <port> <url 片段> <输出路径>
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const port = process.argv[2] ?? '9223';
const match = process.argv[3] ?? 'desktop.html';
const out = process.argv[4] ?? 'shots/desktop-tiles.png';

const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = targets.find((t) => t.url.includes(match));
if (!target) {
  console.log('target not found');
  process.exit(1);
}

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let seq = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
};
const send = (method, params = {}) =>
  new Promise((res) => {
    const id = ++seq;
    pending.set(id, res);
    ws.send(JSON.stringify({ id, method, params }));
  });

await send('Page.enable');
const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
const data = shot.result?.data;
if (!data) {
  console.log('capture failed');
  process.exit(1);
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.from(data, 'base64'));
console.log('saved', out);
process.exit(0);
