// 用 Chrome DevTools Protocol 在指定视口下截图，用于验证界面。
// 用法: node tools/shot.mjs <spec.json>
// spec: { "url": "...", "width": 420, "height": 680, "shots": [ { "out": "a.png", "js": "...", "wait": 400 } ] }
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const spec = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const width = spec.width ?? 420;
const height = spec.height ?? 680;

const targets = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const page = targets.find((t) => t.type === 'page');
if (!page) throw new Error('no page target');

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});

let seq = 0;
const pending = new Map();
const events = new Map();
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method && events.has(msg.method)) {
    events.get(msg.method).forEach((fn) => fn(msg.params));
    events.delete(msg.method);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
const once = (method) => new Promise((resolve) => {
  const arr = events.get(method) ?? [];
  arr.push(resolve);
  events.set(method, arr);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width,
  height,
  deviceScaleFactor: 1,
  mobile: false,
});

if (spec.media) {
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: spec.media }],
  });
}

const loaded = once('Page.loadEventFired');
await send('Page.navigate', { url: spec.url });
await Promise.race([loaded, sleep(6000)]);
await sleep(spec.loadWait ?? 1200);

for (const shot of spec.shots) {
  if (shot.js) {
    const result = await send('Runtime.evaluate', {
      expression: shot.js,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.result?.exceptionDetails) {
      const detail = result.result.exceptionDetails;
      console.error('JS ERROR in', shot.out, detail.exception?.description ?? detail.text);
    } else if (result.result?.result?.value !== undefined) {
      console.log('   →', shot.out, String(result.result.result.value));
    }
  }
  await sleep(shot.wait ?? 350);
  const capture = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const data = capture.result?.data;
  if (!data) throw new Error(`capture failed for ${shot.out}`);
  mkdirSync(dirname(shot.out), { recursive: true });
  writeFileSync(shot.out, Buffer.from(data, 'base64'));
  console.log('saved', shot.out);
}

ws.close();
process.exit(0);
